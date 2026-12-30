// 인증 API (실서버) — S-01 로그인, S-31 회원가입, S-30 이메일 인증, S-02·S-32 비밀번호 재설정, S-03 취향
// 서버 코드: ezhye0n/31th_2_CtrlZ_odumak_back app/domains/auth
//
// 로그인에 성공하면 토큰만 돌려주고, 사용자 정보는 AuthContext.signIn 이 프로필 API 로 불러옵니다.
import type { ApiResponse, SignupDraft, SocialProvider } from "@/types/models";

import { fail, ok, passError, request } from "./client";

const REQUIRED_AGREEMENTS = ["TERMS_OF_SERVICE", "PRIVACY_POLICY"];
const MARKETING_AGREEMENT = "MARKETING";

interface ServerTokens {
  member_id: number;
  access_token: string;
  refresh_token: string;
}

export interface LoginResult {
  memberId: string;
  accessToken: string;
  refreshToken: string;
  email?: string; // 로그인·가입 때 입력한 이메일 (프로필 API 가 없을 때 이름 대신 사용)
}

const toLoginResult = (tokens: ServerTokens, email?: string): LoginResult => ({
  memberId: String(tokens.member_id),
  accessToken: tokens.access_token,
  refreshToken: tokens.refresh_token,
  email,
});

const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });

// 회원가입 공통 body (약관 코드)
const agreementBody = (draft: SignupDraft) => ({
  required_agreements: REQUIRED_AGREEMENTS,
  optional_agreements: draft.agreements.marketing ? [MARKETING_AGREEMENT] : [],
});

// ───────── 로그인 ─────────

// S-01-1 이메일 로그인
// 가입 안 된 이메일이면 error.code === "USER_NOT_FOUND" → 화면에서 회원가입(S-31)으로 보냅니다.
// 비밀번호가 틀리면 "INVALID_CREDENTIALS", 소셜로 가입한 계정이면 "SOCIAL_ACCOUNT".
export async function login(email: string, password: string): Promise<ApiResponse<LoginResult>> {
  const normalized = email.trim().toLowerCase();
  const res = await post<ServerTokens>("/auth/login", { email: normalized, password });
  if (!res.success || !res.data) return passError(res);
  return ok(toLoginResult(res.data, normalized));
}

interface ServerSocialLogin {
  is_new_user: boolean;
  has_email?: boolean;
  member_id?: number;
  access_token?: string;
  refresh_token?: string;
}

export type SocialLoginResult = { isNewUser: false; login: LoginResult } | { isNewUser: true; hasEmail: boolean };

// S-01-2 소셜 로그인: 기존 회원이면 토큰, 처음이면 is_new_user
export async function socialLogin(
  provider: SocialProvider,
  socialToken: string,
): Promise<ApiResponse<SocialLoginResult>> {
  const res = await post<ServerSocialLogin>(`/auth/social/${provider}`, { social_token: socialToken });
  if (!res.success || !res.data) return passError(res);
  const data = res.data;
  if (data.is_new_user) return ok({ isNewUser: true, hasEmail: !!data.has_email });
  if (!data.member_id || !data.access_token || !data.refresh_token) {
    return fail("INVALID_RESPONSE", "로그인 응답이 올바르지 않아요. 잠시 후 다시 시도해 주세요.");
  }
  return ok({
    isNewUser: false,
    login: toLoginResult({
      member_id: data.member_id,
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    }),
  });
}

// 로그아웃 (서버가 refresh token 을 무효화). 서버에 아직 없으면 실패해도 앱에서는 로그아웃 진행
export function logout(): Promise<ApiResponse<null>> {
  return post<null>("/auth/logout", {});
}

// ───────── 이메일 인증 (S-30) ─────────

// S-30-1 인증코드 발송
export async function sendVerificationCode(email: string): Promise<ApiResponse<{ expiresInSec: number }>> {
  const res = await post<{ expires_in: number }>("/auth/email/verification-code", { email });
  if (!res.success || !res.data) return passError(res);
  return ok({ expiresInSec: res.data.expires_in });
}

// S-30-3 인증코드 재발송
export function resendVerificationCode(email: string): Promise<ApiResponse<null>> {
  return post<null>("/auth/email/verification-code/resend", { email });
}

// S-30-2 인증코드 확인 → 가입에 쓸 verification_token
export async function confirmVerificationCode(
  email: string,
  code: string,
): Promise<ApiResponse<{ verificationToken: string }>> {
  const res = await post<{ verification_token: string }>("/auth/email/verification-code/confirm", { email, code });
  if (!res.success || !res.data) return passError(res);
  return ok({ verificationToken: res.data.verification_token });
}

// ───────── 회원가입 (S-31) ─────────

// 이메일 가입: 약관 → 이메일 인증 → verification_token 으로 가입
export async function signupEmail(draft: SignupDraft, verificationToken: string): Promise<ApiResponse<LoginResult>> {
  const res = await post<ServerTokens>("/auth/signup", {
    signup_type: "email",
    email: draft.email,
    password: draft.password,
    verification_token: verificationToken,
    ...agreementBody(draft),
  });
  if (!res.success || !res.data) return passError(res);
  return ok(toLoginResult(res.data, draft.email));
}

// 소셜 가입: 카카오에서 이메일을 못 받았으면(hasEmail=false) 이메일 인증 토큰을 함께 보냅니다.
export async function signupSocial(
  draft: SignupDraft,
  verified?: { email: string; verificationToken: string },
): Promise<ApiResponse<LoginResult>> {
  const res = await post<ServerTokens>("/auth/signup", {
    signup_type: "social",
    provider: draft.provider,
    social_token: draft.socialToken,
    email: verified?.email,
    verification_token: verified?.verificationToken,
    ...agreementBody(draft),
  });
  if (!res.success || !res.data) return passError(res);
  return ok(toLoginResult(res.data, verified?.email));
}

// S-03-1 독서 취향 저장 (장르 1개 이상 + 독서 목적 1개)
export function savePreferences(genres: string[], purpose: string): Promise<ApiResponse<null>> {
  return post<null>("/users/me/preferences", { genres, purpose });
}

// ───────── 비밀번호 재설정 (S-02 → 메일 링크 → S-32) ─────────

// S-02-1 재설정 메일 발송 (가입 여부와 상관없이 서버는 같은 응답을 줍니다)
export function requestPasswordReset(email: string): Promise<ApiResponse<null>> {
  return post<null>("/auth/password/reset-request", { email: email.trim().toLowerCase() });
}

// S-32-1 새 비밀번호 저장 → S-32-2 서버가 바로 토큰을 줘서 자동 로그인
export async function resetPassword(
  token: string,
  newPassword: string,
  newPasswordConfirm: string,
): Promise<ApiResponse<LoginResult>> {
  const res = await post<ServerTokens>("/auth/password/reset", {
    token,
    new_password: newPassword,
    new_password_confirm: newPasswordConfirm,
  });
  if (!res.success || !res.data) return passError(res);
  return ok(toLoginResult(res.data));
}
