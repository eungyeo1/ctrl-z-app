type ReportResponse<T> = {
  success: boolean;
  data: T | null;
  error: { code: string; message: string } | null;
};

export type RoomReportRequest = <T>(path: string, init?: RequestInit) => Promise<ReportResponse<T>>;

export type RoomReportServer = {
  roomId: number;
  request: RoomReportRequest;
};

export type ReportResolution = { action_type: "REJECT" | "WARN" | "DELETE" | "KICK" };

const reasons = {
  ABUSE: "비방 · 혐오 표현",
  SPAM: "스팸 또는 광고",
  SPOILER: "스포일러 미표기",
  OTHER: "기타",
} as const;

export type ServerReport = {
  report_id: number;
  bookroom_id: number;
  target_type: "memo" | "comment";
  reason: keyof typeof reasons;
  status: "PENDING" | "ESCALATED" | "RESOLVED";
  created_at: string;
};

export type ServerReportDetail = ServerReport & {
  target_member: { member_id: number; name: string } | null;
  target_content: string | null;
};

type ReportPage = {
  items: ServerReport[];
  total_count: number;
  page: number;
  size: number;
};

export class RoomReportApiError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

export function reportReasonLabel(reason: ServerReport["reason"]) {
  return reasons[reason] ?? reasons.OTHER;
}

export function createRoomReportsApi({ roomId, request }: RoomReportServer) {
  async function call<T>(path: string, init?: RequestInit): Promise<T | null> {
    if (!Number.isSafeInteger(roomId) || roomId < 1) {
      throw new Error("독서방 정보를 확인할 수 없어요.");
    }

    const result = await request<T>(path, init);
    if (!result.success) {
      const code = result.error?.code ?? "UNKNOWN";
      throw new RoomReportApiError(
        code,
        code === "UNAUTHORIZED"
          ? "로그인이 만료됐어요. 다시 로그인해 주세요."
          : result.error?.message ?? "신고함 요청을 처리하지 못했어요.",
      );
    }
    return result.data;
  }

  const belongsToRoom = (report: ServerReport) =>
    report.bookroom_id === roomId && report.target_type === "memo";

  return {
    async list(page: number, signal: AbortSignal) {
      const query = new URLSearchParams({
        bookroom_id: String(roomId),
        target_type: "memo",
        page: String(page),
        size: "20",
      });
      const data = await call<ReportPage>(`/reports?${query}`, { signal });
      if (!data || !Array.isArray(data.items)) throw new Error("신고 목록을 불러오지 못했어요.");

      return {
        reports: data.items.filter((report) =>
          belongsToRoom(report) && (report.status === "PENDING" || report.status === "ESCALATED"),
        ),
        nextPage: data.page * data.size < data.total_count ? data.page + 1 : null,
      };
    },
    async detail(id: number, signal: AbortSignal) {
      const data = await call<ServerReportDetail>(`/reports/${id}`, { signal });
      if (!data || data.report_id !== id || !belongsToRoom(data)) {
        throw new Error("이 독서방의 신고 상세를 불러오지 못했어요.");
      }
      return data;
    },
    review(id: number, resolution: ReportResolution) {
      return call<null>(`/reports/${id}/room-review`, {
        method: "PATCH",
        body: JSON.stringify(resolution),
      });
    },
  };
}
