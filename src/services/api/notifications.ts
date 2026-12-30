// 알림센터 API (S-51)
//
// ⚠️ 백엔드에 알림 "목록 조회" API 가 아직 없어요. (알림은 서버 DB 에 쌓이고 있음)
//    서버가 이미 만드는 알림: ROOM_SEAT_OFFERED(우선참여권, main), REPORT_RESULT·REPORT_SANCTION(신고, feat/report-sanction)
//    아래 경로로 API 가 생기면 NOTIFICATION_API_READY 를 true 로 바꾸면 됩니다. (경로가 다르면 여기만 수정)
//      GET   /notifications                → { notifications: ServerNotification[] }
//      PATCH /notifications/{id}/read
//      PATCH /notifications/read-all
//    그 전까지는 화면 확인용 예시 알림을 보여줍니다.
import type { Href } from "expo-router";

import { roomPreviewHref } from "@/features/rooms/routes";
import type { ApiResponse, AppNotification, NotificationType } from "@/types/models";

import { mockResponse, ok, passError, request } from "./client";

export const NOTIFICATION_API_READY = false;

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
// - /rooms/{id}   : 우선참여권 알림 → 참여 전 화면(미리보기)에서 참여하기
// - /reports/{id} : S-46 신고 처리 결과 / S-47 제재 안내 상세 (지현님 feature/memo-report-result 브랜치 화면)
//                   TODO: 지현님 화면 주소가 /reports/[reportId] 가 아니면 여기만 바꿔 주세요.
export function linkFromDeeplink(deeplink: string | null): Href | undefined {
  if (!deeplink) return undefined;
  const room = deeplink.match(/^\/rooms\/(\d+)$/);
  if (room) return roomPreviewHref(room[1]!);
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
    link: linkFromDeeplink(item.deeplink),
  };
};

// S-51-3 생성 후 30일이 지난 알림은 정리
const KEEP_DAYS = 30;
const isFresh = (item: AppNotification) => Date.now() - Date.parse(item.createdAt) < KEEP_DAYS * 24 * 60 * 60 * 1000;

// ───────── 예시 알림 (API 준비 전) ─────────
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
const samples: AppNotification[] = [
  {
    id: "sample-1",
    type: "waitlist",
    title: "자리가 났어요! (예시)",
    body: "기다리던 독서방에 자리가 났어요. 24시간 안에 참여해주세요.",
    createdAt: hoursAgo(1),
    read: false,
  },
  {
    id: "sample-2",
    type: "reportResult",
    title: "신고 처리 결과 (예시)",
    body: "신고하신 메모가 검토 후 삭제되었어요.",
    createdAt: hoursAgo(5),
    read: false,
  },
  {
    id: "sample-3",
    type: "bookRequest",
    title: "책 등록 요청이 승인됐어요 (예시)",
    body: "요청하신 책이 검색 결과에 추가됐어요.",
    createdAt: hoursAgo(26),
    read: true,
    link: { pathname: "/books/request-result", params: { status: "approved", title: "요청하신 책" } },
  },
];

// S-51-1 / S-51-2 알림 목록 (최신순)
export async function getNotifications(): Promise<ApiResponse<AppNotification[]>> {
  if (!NOTIFICATION_API_READY) {
    return mockResponse(ok(samples.filter(isFresh).map((item) => ({ ...item }))));
  }
  const res = await request<{ notifications: ServerNotification[] }>("/notifications");
  if (!res.success || !res.data) return passError(res);
  const list = res.data.notifications.map(toNotification).filter(isFresh);
  return ok(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

export async function getUnreadCount(): Promise<ApiResponse<number>> {
  const res = await getNotifications();
  if (!res.success || !res.data) return passError(res);
  return ok(res.data.filter((item) => !item.read).length);
}

export async function markNotificationRead(id: string): Promise<ApiResponse<null>> {
  if (!NOTIFICATION_API_READY) {
    const found = samples.find((item) => item.id === id);
    if (found) found.read = true;
    return ok(null);
  }
  return request<null>(`/notifications/${id}/read`, { method: "PATCH" });
}

export async function markAllNotificationsRead(): Promise<ApiResponse<null>> {
  if (!NOTIFICATION_API_READY) {
    samples.forEach((item) => {
      item.read = true;
    });
    return ok(null);
  }
  return request<null>("/notifications/read-all", { method: "PATCH" });
}
