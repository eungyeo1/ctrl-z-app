import { createQuoteForm, type QuoteRecognition } from "@/features/memos/quoteOcr";
import { createMemoPhotoForm, type PendingMemoPhoto } from "@/features/memos/memoPhotoUpload";
import type { ImagePickerAsset } from "expo-image-picker";
import type { MemoDraft } from "./MemoComposer";
import type { MemoReportDraft } from "./MemoReport";

type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  error: { code: string; message: string } | null;
};

export type MemoRequest = <T>(path: string, init?: RequestInit) => Promise<ApiResponse<T>>;
export type MemoSort = "latest" | "oldest";

export type ServerMemo = {
  memo_id: number;
  member_id: number;
  chapter: number;
  page: number | null;
  quote: string | null;
  content: string | null;
  is_spoiler: boolean;
  is_hidden: boolean;
  cluster_id: number | null;
};

export type ClusterMemo = ServerMemo & { blurred: boolean };
export type MemoAttachment = { attachment_id: number; url: string };

export type ClusterSummary =
  | { blurred: false; text: string }
  | { blurred: true };

export class MemoApiError extends Error {
  constructor(readonly code: string | undefined, message: string) {
    super(message);
  }
}

type MemoPage = {
  memos: ServerMemo[];
  next_cursor: number | null;
};

function clusterPath(clusterId: number) {
  if (!Number.isSafeInteger(clusterId) || clusterId < 1) {
    throw new Error("메모 묶음 정보를 확인할 수 없어요.");
  }
  return `/clusters/${clusterId}`;
}

function validId(id: number) {
  return Number.isSafeInteger(id) && id > 0;
}

function attachmentsPath(memoId: number) {
  if (!validId(memoId)) throw new Error("메모 정보를 확인할 수 없어요.");
  return `/memos/${memoId}/attachments`;
}

function validAttachment(item?: MemoAttachment | null): item is MemoAttachment {
  return !!item && validId(item.attachment_id) && typeof item.url === "string" && /^https?:\/\//i.test(item.url);
}

const reportReasons = { spam: "SPAM", abuse: "ABUSE", spoiler: "SPOILER", other: "OTHER" } as const;
const ocrErrors: Record<string, string> = {
  INVALID_INPUT: "사진을 읽을 수 없어요. 다른 사진을 선택해 주세요.",
  FILE_TOO_LARGE: "10MB 이하의 사진을 선택해 주세요.",
  INVALID_FILE_TYPE: "JPG, PNG, HEIC 사진을 선택해 주세요.",
  OCR_FAILED: "글자를 인식하지 못했어요. 잠시 후 다시 시도해 주세요.",
};
const attachmentErrors = {
  IMAGE_TOO_LARGE: "10MB 이하의 사진을 첨부해 주세요.",
  ATTACHMENT_LIMIT_EXCEEDED: "이 메모에는 사진을 더 첨부할 수 없어요.",
};

export function createMemoApi(request: MemoRequest, roomId: number) {
  const roomPath = `/rooms/${roomId}/memos`;

  async function call<T>(path: string, init?: RequestInit, messages?: Record<string, string>): Promise<T | null> {
    const result = await request<T>(path, init);
    if (!result.success) {
      const code = result.error?.code;
      throw new MemoApiError(code, code === "UNAUTHORIZED"
        ? "로그인이 만료됐어요. 다시 로그인해 주세요."
        : (code && messages?.[code]) || result.error?.message || "요청을 처리하지 못했어요.");
    }
    return result.data;
  }

  async function checkReveal(memoId: number, signal?: AbortSignal) {
    const data = await call<{ blurred: boolean }>(`/memos/${memoId}/reveal-check`, { signal });
    return data?.blurred !== false;
  }

  return {
    async recognizeQuote(photo: ImagePickerAsset, signal: AbortSignal) {
      const data = await call<QuoteRecognition>("/ocr/quote", {
        method: "POST",
        body: createQuoteForm(photo),
        signal,
      }, ocrErrors);
      if (!data || !Array.isArray(data.lines) || typeof data.text !== "string" ||
          !Number.isFinite(data.image_width) || data.image_width <= 0 ||
          !Number.isFinite(data.image_height) || data.image_height <= 0) {
        throw new Error("문장 인식 결과를 불러오지 못했어요.");
      }
      return data;
    },
    async list(sort: MemoSort, cursor?: number, signal?: AbortSignal) {
      const query = new URLSearchParams({ sort });
      if (cursor !== undefined) query.set("cursor", String(cursor));
      const data = await call<MemoPage>(`${roomPath}?${query}`, { signal });
      if (!data || !Array.isArray(data.memos)) throw new Error("메모 목록 응답을 확인해 주세요.");
      return data;
    },
    async cluster(clusterId: number, memberId: number, signal: AbortSignal) {
      const data = await call<{ cluster_id: number; memos: ServerMemo[] }>(clusterPath(clusterId), { signal });
      if (!data || data.cluster_id !== clusterId || !Array.isArray(data.memos) ||
          data.memos.some((memo) => !Number.isSafeInteger(memo?.memo_id) || memo.memo_id < 1)) {
        throw new Error("묶음에 담긴 메모를 확인할 수 없어요.");
      }
      const visible = data.memos.filter((memo) => !memo.is_hidden);
      const memos = await Promise.all(visible.map(async (memo): Promise<ClusterMemo> => ({
        ...memo,
        blurred: memo.member_id !== memberId && await checkReveal(memo.memo_id, signal).catch(() => true),
      })));
      return { memos, hasHiddenMemos: visible.length !== data.memos.length };
    },
    async clusterSummary(clusterId: number, signal: AbortSignal): Promise<ClusterSummary> {
      const data = await call<{ cluster_id: number; summary: string; blurred?: boolean }>(
        `${clusterPath(clusterId)}/summary`, { signal },
      );
      if (data?.cluster_id === clusterId) {
        if (data.blurred === true) return { blurred: true };
        if (typeof data.summary === "string" && data.summary.trim()) {
          return { blurred: false, text: data.summary };
        }
      }
      throw new Error("의견 요약을 불러오지 못했어요.");
    },
    async retryClusterSummary(clusterId: number, signal: AbortSignal) {
      const data = await call<{ cluster_id: number; retry_count: number }>(
        `${clusterPath(clusterId)}/summary/retry`, { method: "POST", signal },
      );
      if (!data || data.cluster_id !== clusterId || !Number.isSafeInteger(data.retry_count) || data.retry_count < 0) {
        throw new Error("요약 재시도 응답을 확인할 수 없어요.");
      }
      return data.retry_count;
    },
    async create(draft: MemoDraft) {
      const data = await call<{ memo_id: number }>(roomPath, {
        method: "POST",
        body: JSON.stringify({
          chapter: draft.chapter,
          quote: draft.quote || undefined,
          content: draft.body,
          is_spoiler: draft.spoiler,
        }),
      });
      if (!data || !validId(data.memo_id)) throw new Error("저장한 메모의 정보를 확인할 수 없어요.");
      return data;
    },
    async listAttachments(memoId: number, signal: AbortSignal) {
      const data = await call<{ attachments: MemoAttachment[] }>(attachmentsPath(memoId), { signal });
      if (!data || !Array.isArray(data.attachments) || data.attachments.some((item) => !validAttachment(item))) {
        throw new Error("첨부 사진 목록을 확인할 수 없어요.");
      }
      return data.attachments;
    },
    async uploadAttachments(memoId: number, photos: PendingMemoPhoto[]) {
      const path = attachmentsPath(memoId);
      const uploaded: MemoAttachment[] = [];
      for (const { file } of photos) {
        try {
          const data = await call<MemoAttachment>(path, {
            method: "POST",
            body: createMemoPhotoForm(file, "attachment"),
          }, attachmentErrors);
          if (!validAttachment(data)) throw new Error("첨부된 사진 정보를 확인할 수 없어요.");
          uploaded.push(data);
        } catch (error: unknown) {
          return {
            uploaded,
            pending: photos.slice(uploaded.length),
            error: error instanceof Error ? error.message : "사진을 첨부하지 못했어요.",
          };
        }
      }
      return { uploaded, pending: [] };
    },
    async deleteAttachment(attachmentId: number) {
      if (!validId(attachmentId)) throw new Error("삭제할 사진 정보를 확인할 수 없어요.");
      await call<null>(`/attachments/${attachmentId}`, { method: "DELETE" });
    },
    update(memoId: number, fields: { content?: string; is_spoiler?: boolean }) {
      return call<unknown>(`/memos/${memoId}`, { method: "PATCH", body: JSON.stringify(fields) });
    },
    remove(memoId: number) {
      return call<null>(`/memos/${memoId}`, { method: "DELETE" });
    },
    checkReveal,
    reveal(memoId: number) {
      return call<null>(`/memos/${memoId}/reveal`, { method: "POST" });
    },
    report(memoId: number, draft: MemoReportDraft) {
      return call<{ report_id: number }>("/reports", {
        method: "POST",
        body: JSON.stringify({
          target_type: "memo",
          target_id: memoId,
          reason: reportReasons[draft.reason],
          detail: draft.description || undefined,
        }),
      });
    },
  };
}
