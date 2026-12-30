// 서버 통신 공통 설정
// - 모든 실제 요청은 request() 로 보냅니다. 응답 형식은 서버와 같은 { success, data, error }.
// - 로그인 토큰은 기기 보안 저장소(expo-secure-store)에 저장해서 앱을 다시 켜도 로그인이 유지돼요.
// - access token 이 만료돼 401 이 오면 refresh token 으로 한 번 갱신하고 같은 요청을 다시 보냅니다.
//   갱신도 실패하면 onSessionExpired 콜백으로 로그아웃 처리합니다.
//
// 아직 서버 API 가 없는 기능(알림 목록 등)은 mockResponse() 로 목업을 돌려줍니다.
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { ApiError, ApiResponse } from "@/types/models";

export const API_BASE_URL = "http://43.203.57.41:8000/api";

// 목업 응답에 넣는 가짜 지연 시간 (로딩 화면 확인용)
const MOCK_DELAY_MS = 300;

const STORAGE_KEYS = { access: "ctrlz.accessToken", refresh: "ctrlz.refreshToken" } as const;

let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSessionExpired: (() => void) | null = null;

// ───────── 토큰 저장 ─────────
// 웹에는 SecureStore 가 없어서 메모리에만 둡니다(새로고침하면 로그아웃).
const storage = {
  get: (key: string) => (Platform.OS === "web" ? Promise.resolve(null) : SecureStore.getItemAsync(key)),
  set: (key: string, value: string) =>
    Platform.OS === "web" ? Promise.resolve() : SecureStore.setItemAsync(key, value),
  remove: (key: string) => (Platform.OS === "web" ? Promise.resolve() : SecureStore.deleteItemAsync(key)),
};

export async function saveTokens(tokens: { accessToken: string; refreshToken?: string }) {
  accessToken = tokens.accessToken;
  if (tokens.refreshToken) refreshToken = tokens.refreshToken;
  try {
    await storage.set(STORAGE_KEYS.access, accessToken);
    if (refreshToken) await storage.set(STORAGE_KEYS.refresh, refreshToken);
  } catch {
    // 저장 실패해도 이번 실행 동안은 메모리 토큰으로 동작
  }
}

export async function clearTokens() {
  accessToken = null;
  refreshToken = null;
  try {
    await storage.remove(STORAGE_KEYS.access);
    await storage.remove(STORAGE_KEYS.refresh);
  } catch {
    // 무시
  }
}

// 앱 시작 시 저장된 토큰 불러오기 (자동 로그인)
export async function loadTokens(): Promise<boolean> {
  try {
    accessToken = await storage.get(STORAGE_KEYS.access);
    refreshToken = await storage.get(STORAGE_KEYS.refresh);
  } catch {
    accessToken = null;
    refreshToken = null;
  }
  return !!refreshToken;
}

export const hasAccessToken = () => !!accessToken;
export const getAccessToken = () => accessToken;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

// ───────── 응답 도우미 ─────────
export function ok<T>(data: T): ApiResponse<T> {
  return { success: true, data, error: null };
}

export function fail<T = never>(code: string, message: string): ApiResponse<T> {
  return { success: false, data: null, error: { code, message } };
}

// 실패 응답을 다른 데이터 타입으로 그대로 넘길 때
export function passError<T>(res: ApiResponse<unknown>): ApiResponse<T> {
  return { success: false, data: null, error: res.error ?? { code: "UNKNOWN", message: "요청에 실패했어요." } };
}

// 목업 응답을 실제 네트워크처럼 약간 늦게 돌려줍니다. (서버 API 가 없는 기능에만 사용)
export function mockResponse<T>(response: ApiResponse<T>): Promise<ApiResponse<T>> {
  return new Promise((resolve) => setTimeout(() => resolve(response), MOCK_DELAY_MS));
}

// { keyword: "a", filter: undefined } → "?keyword=a"
export function query(params: Record<string, string | number | undefined | null>) {
  const parts = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

// ───────── 요청 ─────────
async function rawRequest<T>(path: string, init: RequestInit): Promise<{ status: number; body: ApiResponse<T> }> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  });
  let body: ApiResponse<T>;
  try {
    body = (await res.json()) as ApiResponse<T>;
  } catch {
    body = fail(`HTTP_${res.status}`, "서버 응답을 읽지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
  return { status: res.status, body };
}

// refresh token 으로 새 토큰 받기 (동시에 여러 요청이 401 을 받아도 한 번만 갱신)
async function refreshTokens(): Promise<boolean> {
  if (!refreshToken) return false;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const { body } = await rawRequest<{ access_token: string; refresh_token: string }>("/auth/token/refresh", {
          method: "POST",
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!body.success || !body.data) return false;
        await saveTokens({ accessToken: body.data.access_token, refreshToken: body.data.refresh_token });
        return true;
      } catch {
        return false;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<ApiResponse<T>> {
  try {
    let { status, body } = await rawRequest<T>(path, init);
    // 로그인·회원가입 같은 /auth 요청의 401 은 "비밀번호 틀림" 등이라 갱신하지 않음
    if (status === 401 && !path.startsWith("/auth/")) {
      const refreshed = await refreshTokens();
      if (refreshed) {
        ({ status, body } = await rawRequest<T>(path, init));
      }
      if (status === 401) {
        await clearTokens();
        onSessionExpired?.();
        return fail("SESSION_EXPIRED", "로그인이 만료되었어요. 다시 로그인해 주세요.");
      }
    }
    return body;
  } catch {
    const error: ApiError = { code: "NETWORK_ERROR", message: "네트워크 연결을 확인해 주세요." };
    return { success: false, data: null, error };
  }
}

// 저장된 refresh token 으로 세션 복원 (앱 시작 시)
export async function restoreSession(): Promise<boolean> {
  const hasRefresh = await loadTokens();
  if (!hasRefresh) return false;
  return refreshTokens();
}
