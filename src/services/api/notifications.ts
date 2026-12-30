// 알림센터 API (S-51)
//
// 서버: GET /notifications → { notifications: ServerNotification[] }  (백엔드 은비님 PR #21, feat/new1229)
//   서버가 만드는 알림: ROOM_SEAT_OFFERED(우선참여권), REPORT_RESULT·REPORT_SANCTION(신고) 등
// ⚠️ 읽음 처리 API 는 아직 없어서, 읽음 표시는 앱 안에서만 기억합니다(앱을 끄면 초기화).
//    서버에 생기면 READ_API_READY 를 true 로 (경로가 다르면 아래 두 함수만 수정)
//      PATCH /notifications/{id}/read
//      PATCH /notifications/read-all
import type { Href } from "expo-router";

import { roomHomeHref, roomPreviewHref } from "@/features/rooms/routes";
import type { ApiResponse, AppNotification, NotificationType } from "@/types/models";

import { ok, passError, request } from "./client";

export const READ_API_READY = false;

// 앱 안에서 읽음 처리한 알림 id (읽음 API 가 생기기 전까지)
const locallyRead = new Set<string>();

// 서버 notification 테이블 (app/domains/notification/models.py)
export interface ServerNotification {
  notification_id: number;
  type: string;
  message: string;
  deeplink: string | null;
  is_read: boolean;
  created_at: string;
}

// 서버 type → 앱 아이콘·제목
const typeMap: Record<string, { type: NotificationType; title: string }> = {
  ROOM_SEAT_OFFERED: { type: "waitlist", title: "자리가 났어요!" },
  ROOM_EXTENDED: { type: "roomSetting", title: "독서 기간 연장" },
  ROOM_EXPIRING_SOON: { type: "deadline", title: "종료 임박" },
  REPORT_RESULT: { type: "reportResult", title: "신고 처리 결과" },
  REPORT_SANCTION: { type: "reportSanction", title: "제재 안내" },
  MEMO: { type: "memo", title: "새 메모" },
  COMMENT: { type: "comment", title: "새 댓글" },
  REPLY: { type: "reply", title: "새 답글" },
  DEADLINE: { type: "deadline", title: "종료 임박" },
  ROOM_SETTING: { type: "roomSetting", title: "방 설정 변경" },
  BOOK_REQUEST: { type: "bookRequest", title: "책 등록 요청 결과" },
};

// 서버 deeplink → 앱 화면 주소
// - /rooms/{id}   : 우선참여권(ROOM_SEAT_OFFERED)은 아직 참여 전이라 미리보기, 나머지(기간 연장·종료 임박)는 독서방 홈
// - /reports/{id} : S-46 신고 처리 결과 / S-47 제재 안내 상세 (지현님 feature/memo-report-result 브랜치 화면)
//                   TODO: 지현님 화면 주소가 /reports/[reportId] 가 아니면 여기만 바꿔 주세요.
export function linkFromDeeplink(deeplink: string | null, type?: string): Href | undefined {
  if (!deeplink) return undefined;
  const room = deeplink.match(/^\/rooms\/(\d+)$/);
  if (room) return type === "ROOM_SEAT_OFFERED" ? roomPreviewHref(room[1]!) : roomHomeHref(room[1]!);
  const report = deeplink.match(/^\/reports\/(\d+)$/);
  if (report) return `/reports/${report[1]}` as Href;
  return deeplink as Href;
}

export const toNotification = (item: ServerNotification): AppNotification => {
  const mapped = typeMap[item.type] ?? { type: "general" as const, title: "알림" };
  return {
    id: String(item.notification_id),
    type: mapped.type,
    title: mapped.title,
    body: item.message,
    createdAt: item.created_at,
    read: item.is_read,
    link: linkFromDeeplink(item.deeplink, item.type),
  };
};

// S-51-3 생성 후 30일이 지난 알림은 정리
const KEEP_DAYS = 30;
const isFresh = (item: AppNotification) => Date.now() - Date.parse(item.createdAt) < KEEP_DAYS * 24 * 60 * 60 * 1000;

// S-51-1 / S-51-2 알림 목록 (최신순)
export async function getNotifications(): Promise<ApiResponse<AppNotification[]>> {
  const res = await request<{ notifications: ServerNotification[] }>("/notifications");
  if (!res.success || !res.data) {
    // 서버에 아직 배포되지 않았으면(404, 서버 형식이 아닌 응답) 빈 목록으로
    if (!res.error || res.error.code.startsWith("HTTP_")) return ok([]);
    return passError(res);
  }
  const list = res.data.notifications
    .map(toNotification)
    .map((item) => (locallyRead.has(item.id) ? { ...item, read: true } : item))
    .filter(isFresh);
  return ok(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

export async function getUnreadCount(): Promise<ApiResponse<number>> {
  const res = await getNotifications();
  if (!res.success || !res.data) return passError(res);
  return ok(res.data.filter((item) => !item.read).length);
}

export async function markNotificationRead(id: string): Promise<ApiResponse<null>> {
  locallyRead.add(id);
  if (!READ_API_READY) return ok(null);
  return request<null>(`/notifications/${id}/read`, { method: "PATCH" });
}

export async function markAllNotificationsRead(ids: string[] = []): Promise<ApiResponse<null>> {
  ids.forEach((id) => locallyRead.add(id));
  if (!READ_API_READY) return ok(null);
  return request<null>("/notifications/read-all", { method: "PATCH" });
}
