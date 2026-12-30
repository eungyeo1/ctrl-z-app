// 책 관련 API (실서버) — S-05 책 검색, S-07 책 상세, S-04 추천, S-06 책 등록 요청
import type { ApiResponse, Book, BookRequestResult } from "@/types/models";

import { ok, passError, query, request } from "./client";
import { toBook, type ServerBook } from "./mappers";

// S-05-1 검색어 기반 조회: 제목 / 저자 / ISBN (승인된 책만)
export async function searchBooks(keyword: string): Promise<ApiResponse<Book[]>> {
  const trimmed = keyword.trim();
  if (!trimmed) return ok([]);
  const res = await request<{ books: ServerBook[] }>(`/books/search${query({ keyword: trimmed })}`);
  if (!res.success || !res.data) return passError(res);
  return ok(res.data.books.map(toBook));
}

// S-07-1 책 상세
export async function getBook(bookId: string): Promise<ApiResponse<Book>> {
  const res = await request<{ book: ServerBook }>(`/books/${bookId}`);
  if (!res.success || !res.data) return passError(res);
  return ok(toBook(res.data.book));
}

// S-04-2 추천 책 (서버가 내 취향 기준으로 골라 줌)
export async function getRecommendedBooks(): Promise<ApiResponse<Book[]>> {
  const res = await request<{ books: ServerBook[] }>("/home/recommendations");
  if (!res.success || !res.data) return passError(res);
  return ok(res.data.books.map((book) => toBook({ ...book, isbn: null })));
}

// S-07 목차 (책 상세에 "N장" 표시용)
export async function getBookChapterCount(bookId: string): Promise<ApiResponse<number | null>> {
  const res = await request<{ has_chapters: boolean; chapters: unknown[] }>(`/books/${bookId}/chapters`);
  if (!res.success || !res.data) return passError(res);
  return ok(res.data.has_chapters ? res.data.chapters.length : null);
}

// ───────── 책 등록 요청 (S-06) ─────────

export interface BookRequestInput {
  title: string;
  author: string;
  isbn?: string;
  coverUrl?: string; // 표지 이미지 주소 (사진 업로드 API 는 아직 없음)
}

// S-06-1 수동 등록 요청 / S-06-2 같은 책 요청이 있으면 서버가 기존 요청에 합침(merged)
// 이미 등록된 책이면 error.code "BOOK_ALREADY_EXISTS"
export async function requestBook(input: BookRequestInput): Promise<ApiResponse<BookRequestResult>> {
  const isbn = input.isbn?.replace(/[^0-9Xx]/g, "") || undefined;
  const res = await request<{ request_id: number; merged: boolean }>("/books/requests", {
    method: "POST",
    body: JSON.stringify({
      title: input.title.trim(),
      writer: input.author.trim(),
      isbn,
      cover_image_url: input.coverUrl || undefined,
    }),
  });
  if (!res.success || !res.data) return passError(res);
  return ok({ requestId: String(res.data.request_id), merged: res.data.merged });
}
