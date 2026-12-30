// 독서방 관련 API (실서버)
// S-04 홈, S-08 독서방 목록, S-11 독서방 상세/참여, S-12 비공개방 비밀번호, S-34 대기열
// 서버 코드: ezhye0n/31th_2_CtrlZ_odumak_back app/domains/room, book, home
import type { ApiResponse, Book, JoinState, MyRoom, Room, WaitlistEntry } from "@/types/models";

import { ok, passError, query, request } from "./client";
import {
  toMyRoom,
  toRoom,
  toRoomFromPreview,
  type ServerActiveRoom,
  type ServerRoomItem,
  type ServerRoomPreview,
} from "./mappers";

export interface RoomDetail {
  room: Room;
  book: Book;
  joinState: JoinState;
}

export type RoomSort = "latest" | "deadline";
export type RoomFilter = "public" | "available";

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

// S-08-1 해당 책의 독서방 리스트 (종료된 방은 서버가 빼고 줌)
// sort: latest 최신순 / deadline 마감 임박순, filter: public 공개방만 / available 자리 남은 방만
export async function getRoomsByBook(
  bookId: string,
  options: { sort?: RoomSort; filter?: RoomFilter } = {},
): Promise<ApiResponse<Room[]>> {
  const res = await request<{ rooms: ServerRoomItem[] }>(
    `/books/${bookId}/rooms${query({ sort: options.sort, filter: options.filter })}`,
  );
  if (!res.success || !res.data) return passError(res);
  return ok(res.data.rooms.map((room) => toRoom(room, bookId)));
}

// S-04-1 진행 중인 내 독서방 + 인사말에 쓰는 내 이름
export async function getMyRoomsWithName(): Promise<ApiResponse<{ memberName: string; rooms: MyRoom[] }>> {
  const res = await request<{ member_name: string; rooms: ServerActiveRoom[] }>("/home/active-rooms");
  if (!res.success || !res.data) return passError(res);
  return ok({ memberName: res.data.member_name, rooms: res.data.rooms.map(toMyRoom) });
}

export async function getMyRooms(): Promise<ApiResponse<MyRoom[]>> {
  const res = await getMyRoomsWithName();
  if (!res.success || !res.data) return passError(res);
  return ok(res.data.rooms);
}

// 서버 my_member_status + 방 정보 → 참여 버튼 상태
const toJoinState = (preview: ServerRoomPreview): JoinState => {
  switch (preview.my_member_status) {
    case "active":
      return "joined";
    case "waiting":
      return "waiting";
    case "kicked":
      return "kicked";
    default:
      if (preview.member_count >= preview.max_capacity) return "full";
      if (!preview.is_public) return "private";
      return "joinable";
  }
};

// S-11-1 방 정보 미리보기
export async function getRoomDetail(roomId: string): Promise<ApiResponse<RoomDetail>> {
  const res = await request<ServerRoomPreview>(`/rooms/${roomId}`);
  if (!res.success || !res.data) return passError(res);
  return ok({ ...toRoomFromPreview(res.data), joinState: toJoinState(res.data) });
}

// S-12-1 비공개방 비밀번호 검증
// 틀리면 error.code "WRONG_PASSWORD"(메시지에 남은 횟수), 5회 연속이면 "PASSWORD_LOCKED"(1분 잠금, S-12-2)
export function verifyRoomPassword(roomId: string, password: string): Promise<ApiResponse<{ verified: boolean }>> {
  return post<{ verified: boolean }>(`/rooms/${roomId}/verify-password`, { password });
}

// S-11-1 참여 (비공개방은 비밀번호를 같이 보냄)
// 대기 중인데 자리가 나서 우선참여권(S-34-2)을 받았으면 서버가 정원 확인 없이 들어가게 해 줍니다.
// 실패 코드: ROOM_FULL(정원), ALREADY_JOINED, KICKED_FROM_ROOM, ROOM_CLOSED, WRONG_PASSWORD, PASSWORD_LOCKED
export async function joinRoom(
  roomId: string,
  options: { password?: string; inviteCode?: string } = {},
): Promise<ApiResponse<{ roomId: string }>> {
  const res = await post<{ room_id: number; member_status: string }>(`/rooms/${roomId}/join`, {
    password: options.password,
    invite_code: options.inviteCode,
  });
  if (!res.success || !res.data) {
    if (res.error?.code === "ALREADY_JOINED") return ok({ roomId });
    return passError(res);
  }
  return ok({ roomId: String(res.data.room_id) });
}

// S-34-1 정원 초과 시 대기 등록 → 내 순번
export async function joinWaitlist(roomId: string): Promise<ApiResponse<WaitlistEntry>> {
  const res = await post<{ waiting_position: number }>(`/rooms/${roomId}/waitlist`);
  if (!res.success || !res.data) return passError(res);
  return ok({ roomId, position: res.data.waiting_position });
}

// 대기 취소 (우선참여권을 포기해도 같은 동작 → S-34-3 다음 순번으로 이월)
export function leaveWaitlist(roomId: string): Promise<ApiResponse<null>> {
  return request<null>(`/rooms/${roomId}/waitlist`, { method: "DELETE" });
}
