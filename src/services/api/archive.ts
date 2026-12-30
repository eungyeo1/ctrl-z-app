// 아카이브 API (S-28 목록, S-29 상세 메모 타임라인, S-50 내보내기)
// ⚠️ 서버 API 는 백엔드 feat/report-sanction 브랜치(mypage 도메인)에 있어요. 배포 전이면 404 가 납니다.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform, Share } from "react-native";

import type { ApiResponse, ArchiveEntry, ExportFormat, Memo } from "@/types/models";

import { API_BASE_URL, fail, getAccessToken, ok, passError, request } from "./client";
import { toArchiveEntry, toMemo, type ServerArchiveRoom, type ServerTimelineMemo } from "./mappers";

// S-28-1 완독 / 쉬는 중 / 종료된 방 목록
export async function getArchive(): Promise<ApiResponse<ArchiveEntry[]>> {
  const res = await request<{ rooms: ServerArchiveRoom[] }>("/users/me/archive");
  if (!res.success || !res.data) return passError(res);
  return ok(res.data.rooms.map(toArchiveEntry));
}

// S-29-1 본인이 남긴 메모를 시간순으로
// 타임라인 API 에는 방 정보가 없어서, 목록 API 에서 같은 방을 찾아 함께 돌려줍니다.
export async function getArchiveDetail(roomId: string): Promise<ApiResponse<{ entry: ArchiveEntry; memos: Memo[] }>> {
  const [list, timeline] = await Promise.all([
    getArchive(),
    request<{ memos: ServerTimelineMemo[] }>(`/archive/${roomId}/timeline`),
  ]);
  if (!timeline.success || !timeline.data) return passError(timeline);
  if (!list.success || !list.data) return passError(list);
  const entry = list.data.find((item) => item.roomId === roomId);
  if (!entry) return fail("ARCHIVE_NOT_FOUND", "기록을 찾을 수 없어요.");
  const memos = timeline.data.memos.map(toMemo).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return ok({ entry, memos });
}

const FILE_INFO: Record<ExportFormat, { extension: string; mimeType: string }> = {
  pdf: { extension: "pdf", mimeType: "application/pdf" },
  image: { extension: "svg", mimeType: "image/svg+xml" }, // 서버가 SVG 이미지로 만들어 줌
  text: { extension: "txt", mimeType: "text/plain" },
};

// S-50-1 서버에서 파일 생성 → S-50-2 공유 시트
// 1) POST /archive/{roomId}/export → export_id
// 2) GET /archive/exports/{id} 로 준비 확인 (토큰도 이때 갱신됨)
// 3) GET /archive/exports/{id}/file 을 로그인 토큰과 함께 받아서
//    텍스트는 내용 그대로 공유, PDF·이미지는 파일로 저장해 공유
export async function exportAndShareArchive(
  roomId: string,
  format: ExportFormat,
  title: string,
): Promise<ApiResponse<null>> {
  const created = await request<{ export_id: number }>(`/archive/${roomId}/export`, {
    method: "POST",
    body: JSON.stringify({ format }),
  });
  if (!created.success || !created.data) return passError(created);
  const exportId = created.data.export_id;

  const ready = await request<{ download_url: string }>(`/archive/exports/${exportId}`);
  if (!ready.success) return passError(ready);

  const fileUrl = `${API_BASE_URL}/archive/exports/${exportId}/file`;
  const headers: Record<string, string> = { Authorization: `Bearer ${getAccessToken() ?? ""}` };
  const { extension, mimeType } = FILE_INFO[format];

  try {
    if (format === "text" || Platform.OS === "web") {
      const res = await fetch(fileUrl, { headers });
      if (!res.ok) return fail(`HTTP_${res.status}`, "파일을 받지 못했어요.");
      await Share.share({ title, message: await res.text() });
      return ok(null);
    }

    const destination = new File(Paths.cache, `odumak-archive-${exportId}.${extension}`);
    if (destination.exists) destination.delete();
    const file = await File.downloadFileAsync(fileUrl, destination, { headers });
    if (!(await Sharing.isAvailableAsync())) return fail("SHARE_UNAVAILABLE", "이 기기에서는 공유할 수 없어요.");
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: title });
    return ok(null);
  } catch {
    return fail("EXPORT_FAILED", "파일을 받거나 공유하지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
}
