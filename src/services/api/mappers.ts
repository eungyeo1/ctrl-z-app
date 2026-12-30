// 서버 응답(snake_case) → 앱 타입(camelCase) 변환을 한곳에 모았습니다.
// 서버 스키마: ezhye0n/31th_2_CtrlZ_odumak_back app/domains/*/schemas.py
import type { ArchiveEntry, ArchiveStatus, Book, Memo, MyRoom, ReadingStatus, Room } from "@/types/models";

// ───────── 서버 응답 타입 ─────────
export interface ServerBook {
  book_id: number;
  title: string;
  writer: string;
  isbn?: string | null;
  cover_image_url: string | null;
}

export interface ServerRoomItem {
  room_id: number;
  title: string;
  description: string | null;
  max_capacity: number;
  member_count: number;
  is_public: boolean;
  start_date: string;
  end_date: string;
}

export interface ServerRoomPreview extends ServerRoomItem {
  rule: string | null;
  book_id: number;
  book_title: string;
  book_writer: string;
  cover_image_url: string | null;
  my_member_status: "active" | "waiting" | "left" | "kicked" | null;
}

export interface ServerActiveRoom {
  room_id: number;
  title: string;
  book_title: string;
  book_writer: string;
  cover_image_url: string | null;
  current_chapter: number;
  current_chapter_title: string | null;
  page: number | null;
  progress_rate: number;
  member_count: number;
  reading_status: string; // reading / paused / completed
  new_memo_count: number;
}

export interface ServerArchiveRoom {
  room_id: number;
  title: string;
  book_title: string;
  book_writer: string;
  cover_image_url: string | null;
  reading_status: string;
  progress_rate: number;
  room_status: string; // OPEN / CLOSED
  end_date: string;
}

export interface ServerTimelineMemo {
  memo_id: number;
  chapter: number;
  page: number | null;
  quote: string | null;
  content: string;
  created_at: string;
}

// ───────── 변환 ─────────
const tones: Book["coverTone"][] = ["brown", "cream", "gray"];
// 표지 이미지가 없을 때 책마다 같은 색이 나오도록 id 로 고릅니다.
export const coverToneFor = (id: number | string) => tones[Number(id) % tones.length] ?? "brown";

// "2026-12-30T00:00:00Z" → "2026-12-30"
export const ymd = (iso: string) => iso.slice(0, 10);

// 서버 progress_rate 는 % 단위(0~100)
export const percent = (rate: number | null | undefined) => Math.round(Math.min(100, Math.max(0, rate ?? 0)));

export const toReadingStatus = (status: string): ReadingStatus =>
  status === "completed" ? "finished" : status === "paused" ? "paused" : "reading";

export const chapterLabel = (chapter: number, title?: string | null) =>
  title ? `${chapter}장 «${title}»` : `${chapter}장`;

// 서버 rule 은 문자열 하나라 줄바꿈 기준으로 나눠 목록처럼 보여줍니다.
export const splitRules = (rule: string | null | undefined) =>
  (rule ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(\d+[.)]|[-•])\s*/, "").trim())
    .filter(Boolean);

export const toBook = (book: ServerBook): Book => ({
  id: String(book.book_id),
  title: book.title,
  author: book.writer,
  isbn: book.isbn ?? null,
  coverUrl: book.cover_image_url,
  coverTone: coverToneFor(book.book_id),
});

export const toRoom = (room: ServerRoomItem, bookId?: string): Room => ({
  id: String(room.room_id),
  bookId,
  name: room.title,
  intro: room.description ?? "",
  rules: [],
  visibility: room.is_public ? "public" : "private",
  capacity: room.max_capacity,
  memberCount: room.member_count,
  startDate: ymd(room.start_date),
  endDate: ymd(room.end_date),
});

export const toRoomFromPreview = (preview: ServerRoomPreview): { room: Room; book: Book } => ({
  room: {
    ...toRoom(preview, String(preview.book_id)),
    rules: splitRules(preview.rule),
    // 서버는 비공개방을 참여·대기 전이면 rule 을 null 로 줌 (규칙이 없는 방은 "")
    rulesHidden: !preview.is_public && preview.rule === null,
  },
  book: {
    id: String(preview.book_id),
    title: preview.book_title,
    author: preview.book_writer,
    coverUrl: preview.cover_image_url,
    coverTone: coverToneFor(preview.book_id),
  },
});

export const toMyRoom = (room: ServerActiveRoom): MyRoom => ({
  roomId: String(room.room_id),
  roomName: room.title,
  bookTitle: room.book_title,
  bookAuthor: room.book_writer,
  coverUrl: room.cover_image_url,
  status: toReadingStatus(room.reading_status),
  progress: percent(room.progress_rate),
  currentChapter: chapterLabel(room.current_chapter, room.current_chapter_title),
  currentPage: room.page,
  newMemoCount: room.new_memo_count,
  memberCount: room.member_count,
});

// 서버 아카이브: 완독(completed) / 쉬는 중(paused) / 종료된 방(CLOSED) 이 섞여 옵니다.
const toArchiveStatus = (room: ServerArchiveRoom): ArchiveStatus => {
  if (room.reading_status === "completed") return "finished";
  if (room.room_status === "CLOSED") return "stopped";
  return "reading";
};

export const toArchiveEntry = (room: ServerArchiveRoom): ArchiveEntry => ({
  roomId: String(room.room_id),
  roomName: room.title,
  bookTitle: room.book_title,
  bookAuthor: room.book_writer,
  coverUrl: room.cover_image_url,
  status: toArchiveStatus(room),
  progress: percent(room.progress_rate),
  endDate: ymd(room.end_date),
});

export const toMemo = (memo: ServerTimelineMemo): Memo => ({
  id: String(memo.memo_id),
  chapter: chapterLabel(memo.chapter),
  page: memo.page,
  quote: memo.quote,
  body: memo.content,
  createdAt: memo.created_at,
});
