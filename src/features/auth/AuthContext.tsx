// 로그인 상태를 앱 전체에서 공유합니다.
// - ready: 앱 시작 시 저장된 토큰으로 자동 로그인을 시도하는 중이면 false
// - user: 로그인한 사용자 (없으면 인증 화면만 열림)
// - needsOnboarding: 방금 가입해서 취향 설정(S-03)을 아직 안 거친 상태
// - signupDraft: 회원가입 중 이메일·비밀번호·약관 동의를 화면 사이에 들고 다니는 값
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { logout, type LoginResult } from "@/services/api/auth";
import { clearTokens, getAccessToken, restoreSession, saveTokens, setSessionExpiredHandler } from "@/services/api/client";
import { getMyProfile } from "@/services/api/users";
import type { ApiResponse, SignupDraft, User } from "@/types/models";

interface AuthContextValue {
  ready: boolean;
  user: User | null;
  needsOnboarding: boolean;
  signupDraft: SignupDraft | null;
  // 로그인/가입 API 결과로 로그인 처리 (토큰 저장 + 프로필 불러오기)
  signIn: (result: LoginResult, options?: { needsOnboarding?: boolean }) => Promise<ApiResponse<User>>;
  signOut: () => Promise<void>;
  completeOnboarding: (patch?: Partial<User>) => void;
  setSignupDraft: (draft: SignupDraft | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// access token(JWT) 의 sub 에서 member_id 꺼내기 (자동 로그인 때 사용)
function memberIdFromToken(token: string | null): string {
  try {
    const payload = token?.split(".")[1];
    if (!payload) return "";
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(globalThis.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    return String(json.sub ?? json.member_id ?? "");
  } catch {
    return "";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [signupDraft, setSignupDraft] = useState<SignupDraft | null>(null);

  // 토큰 갱신까지 실패하면(로그인 만료) 로그아웃 상태로
  const resetSession = useCallback(() => {
    setNeedsOnboarding(false);
    setUser(null);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(resetSession);
    let cancelled = false;
    (async () => {
      // 앱 시작: 저장된 refresh token 으로 새 토큰을 받고 프로필을 불러옴
      if (await restoreSession()) {
        const profile = await getMyProfile({ memberId: memberIdFromToken(getAccessToken()) });
        if (!cancelled && profile.success && profile.data) setUser(profile.data);
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
      setSessionExpiredHandler(null);
    };
  }, [resetSession]);

  const signIn: AuthContextValue["signIn"] = async (result, options) => {
    await saveTokens(result);
    const profile = await getMyProfile({ memberId: result.memberId, email: result.email });
    if (profile.success && profile.data) {
      setSignupDraft(null);
      setNeedsOnboarding(!!options?.needsOnboarding);
      setUser(profile.data);
    } else {
      await clearTokens();
    }
    return profile;
  };

  const signOut = async () => {
    await logout(); // 서버에 아직 없거나 실패해도 앱에서는 로그아웃
    await clearTokens();
    resetSession();
  };

  const completeOnboarding = (patch?: Partial<User>) => {
    if (patch) setUser((prev) => (prev ? { ...prev, ...patch } : prev));
    setNeedsOnboarding(false);
  };

  return (
    <AuthContext.Provider
      value={{ ready, user, needsOnboarding, signupDraft, signIn, signOut, completeOnboarding, setSignupDraft }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth 는 AuthProvider 안에서만 사용할 수 있어요.");
  return value;
}
