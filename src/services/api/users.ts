// 내 정보 API (S-27 마이페이지, S-05 최근 검색어)
import type { ApiResponse, User, UserStats } from "@/types/models";

import { getArchive } from "./archive";
import { ok, passError, request } from "./client";
import { getMyRoomsWithName } from "./rooms";

interface ServerProfile {
  member_id: number;
  name: string;
  email: string;
}

const emailName = (email: string) => email.split("@")[0] ?? email;

// 내 프로필
// GET /users/me 는 백엔드 feat/report-sanction 브랜치에 있어서, 아직 배포 전이면
// 홈 API 의 member_name 으로 이름만 채웁니다.
export async function getMyProfile(fallback: { memberId: string; email?: string }): Promise<ApiResponse<User>> {
  const base: User = {
    id: fallback.memberId,
    email: fallback.email ?? "",
    nickname: fallback.email ? emailName(fallback.email) : "",
    favoriteGenres: [],
    readingPurposes: [],
  };

  const res = await request<{ profile: ServerProfile }>("/users/me");
  if (res.success && res.data) {
    const { profile } = res.data;
    return ok({
      ...base,
      id: String(profile.member_id),
      email: profile.email,
      nickname: profile.name || emailName(profile.email),
    });
  }
  if (res.error?.code === "SESSION_EXPIRED" || res.error?.code === "NETWORK_ERROR") return passError(res);

  const home = await getMyRoomsWithName();
  if (home.success && home.data) return ok({ ...base, nickname: home.data.memberName || base.nickname });
  return ok(base);
}

// 마이페이지 숫자 3개 — 통계 API 가 없어서 있는 API 로 셉니다.
// - 참여 중인 방: 홈의 진행 중인 방 수
// - 완독한 책: 아카이브 중 완독
// - 메모: 셀 수 있는 API 가 없음 → null 이면 화면에 "-"
// TODO(API): 백엔드에 GET /users/me/stats 가 생기면 교체
export async function getMyStats(): Promise<ApiResponse<UserStats>> {
  const [active, archive] = await Promise.all([getMyRoomsWithName(), getArchive()]);
  const archived = archive.success && archive.data ? archive.data : null;
  return ok({
    joinedRoomCount: active.success && active.data ? active.data.rooms.length : null,
    finishedBookCount: archived ? archived.filter((entry) => entry.status === "finished").length : null,
    memoCount: null,
  });
}

// 최근 검색어 — 서버 API 가 없어서 앱 안에서만 기억합니다 (앱을 끄면 초기화).
const recentSearches: string[] = [];

export function getRecentSearches(): Promise<ApiResponse<string[]>> {
  return Promise.resolve(ok([...recentSearches]));
}

export function addRecentSearch(keyword: string) {
  const index = recentSearches.indexOf(keyword);
  if (index >= 0) recentSearches.splice(index, 1);
  recentSearches.unshift(keyword);
  recentSearches.splice(5);
}
