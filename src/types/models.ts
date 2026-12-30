import type { Href } from "expo-router";

// 여러 화면에서 함께 쓰는 데이터 타입입니다.
// 필드 이름은 API 명세서 기준으로 맞추고, 서버 응답이 정해지면 여기만 고치면 됩니다.

// 서버 공통 응답 형식: { success, data, error: { code, message } }
export interface ApiError {
  code: string;
  message: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: ApiError | null;
}

export interface User {
  id: string; // member_id
  email: string;
  nickname: string; // 서버 profile.name (비어 있으면 이메일 앞부분)
  favoriteGenres: string[];
  readingPurposes: string[];
  joinedAt?: string; // YYYY-MM-DD (서버에 아직 없음)
}

export type SocialProvider = "kakao" | "google";

// 회원가입 진행 중 정보 (S-01 → S-31 → S-30 사이에 들고 다님)
// - email: 이메일 가입. email·password 를 들고 약관 → 이메일 인증
// - social: 소셜 첫 로그인. 서버가 is_new_user 를 주면 소셜 토큰을 들고 약관으로
//           hasEmail 이 false 면(카카오에서 이메일을 못 받음) 이메일 인증을 한 번 더 거칩니다.
export interface SignupDraft {
  method: "email" | "social";
  email: string;
  password: string;
  provider?: SocialProvider;
  socialToken?: string;
  hasEmail?: boolean;
  agreements: { terms: boolean; privacy: boolean; marketing: boolean };
}

// 마이페이지 상단 숫자 3개 (서버에 통계 API 가 없어서 다른 API 로 셀 수 있는 것만 채움, 없으면 null)
export interface UserStats {
  joinedRoomCount: number | null;
  finishedBookCount: number | null;
  memoCount: number | null;
}

// 서버 BookResponse: book_id, title, writer, isbn, cover_image_url
// 출판사·연도·장르·소개는 서버에 아직 없어서 선택값입니다.
export interface Book {
  id: string;
  title: string;
  author: string;
  isbn?: string | null;
  coverUrl?: string | null;
  // 표지 이미지가 없을 때 쓰는 임시 표지 색 (id 로 정해짐)
  coverTone: "brown" | "cream" | "gray";
  publisher?: string;
  publishedYear?: number;
  genre?: string;
  description?: string;
  totalChapters?: number;
}

export type RoomVisibility = "public" | "private";
export type ReadingStatus = "reading" | "paused" | "finished";

// 서버 RoomItem / RoomPreviewResponse
export interface Room {
  id: string;
  bookId?: string;
  name: string;
  intro: string;
  rules: string[]; // 서버 rule(문자열)을 줄 단위로 나눔
  rulesHidden?: boolean; // 비공개방은 참여(또는 대기) 전엔 서버가 규칙을 주지 않음
  visibility: RoomVisibility;
  capacity: number;
  memberCount: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  ownerNickname?: string; // 서버에 아직 없음
  waitingCount?: number; // 서버에 아직 없음
}

// 내가 참여 중인 방 (S-04-1, 서버 /home/active-rooms)
export interface MyRoom {
  roomId: string;
  roomName: string;
  bookTitle: string;
  bookAuthor: string;
  coverUrl?: string | null;
  status: ReadingStatus;
  progress: number; // 0~100
  currentChapter: string; // 예: 3장 «눈물처럼 흐르는 죽음»
  currentPage?: number | null;
  newMemoCount: number;
  memberCount: number;
}

// 방 상세 화면에서 참여 버튼 상태를 정하는 값 (서버 my_member_status 로 결정)
// waiting: 대기 중 (우선참여권 여부는 서버가 알려주지 않아서, 참여를 눌러 보면 서버가 판단)
// kicked: 강퇴된 방 → 재참여 불가 (S-47-2)
export type JoinState = "joinable" | "joined" | "full" | "private" | "waiting" | "kicked";

// 대기열 (S-34)
export interface WaitlistEntry {
  roomId: string;
  position?: number; // 대기 등록 직후에만 서버가 알려줌
}

// 책 등록 요청 (S-06) 결과 / 요청 결과 화면(S-33) 상태
export interface BookRequestResult {
  requestId: string;
  merged: boolean; // 같은 책 요청이 이미 있어 합쳐짐 (S-06-2)
}
export type BookRequestStatus = "pending" | "approved" | "rejected";

// 아카이브 (S-28, S-29) — 서버 ArchiveRoom / TimelineMemo
export type ArchiveStatus = "reading" | "finished" | "stopped";

export interface ArchiveEntry {
  roomId: string;
  roomName: string;
  bookTitle: string;
  bookAuthor: string;
  coverUrl?: string | null;
  status: ArchiveStatus;
  progress: number;
  endDate: string; // YYYY-MM-DD
}

export interface Memo {
  id: string;
  chapter: string; // "3장"
  page?: number | null;
  quote?: string | null;
  body: string;
  createdAt: string; // ISO
}

export type ExportFormat = "pdf" | "image" | "text";

// 알림센터 (S-51)
export type NotificationType =
  | "memo"
  | "comment"
  | "reply"
  | "report"
  | "reportResult" // 서버 REPORT_RESULT (S-46 신고 처리 결과)
  | "reportSanction" // 서버 REPORT_SANCTION (S-47 제재 안내)
  | "general" // 앱이 모르는 새 알림 종류
  | "deadline"
  | "roomSetting"
  | "bookRequest"
  | "waitlist";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  createdAt: string; // ISO
  read: boolean;
  // 누르면 이동할 화면 (S-51-2 딥링크)
  link?: Href;
}
