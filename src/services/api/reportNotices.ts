import type { ApiResponse, MemoReportResult, ReportReasonCode, SanctionNotice } from "@/types/models";
import type { Href } from "expo-router";

import { fail, ok, request } from "./client";

export type AppealStatus = "PENDING" | "APPROVED" | "REJECTED";

export type ReportResultDetails = {
  outcome: MemoReportResult["outcome"] | "pending" | "escalated";
  targetType?: "memo" | "comment";
};

export type SanctionDetails = Pick<SanctionNotice, "reportId" | "action" | "rejoinRestricted"> & {
  reason?: ReportReasonCode;
  roomName?: string;
  canAppeal: boolean;
  appealStatus?: AppealStatus;
};

type ReportDetail = {
  report_id: number;
  bookroom_id: number;
  status: "PENDING" | "ESCALATED" | "RESOLVED";
  action_type: "REJECT" | "WARN" | "DELETE" | "KICK" | null;
  target_type: "memo" | "comment";
  target_member: { member_id: number } | null;
  reason: ReportReasonCode;
  appeal: { status: AppealStatus } | null;
};

const sanctionActions = {
  WARN: "warning",
  DELETE: "removed",
  KICK: "expulsion",
} as const;
const reasonCodes: ReadonlySet<string> = new Set(["SPOILER", "ABUSE", "SPAM", "OTHER"]);

function positiveId(value: unknown) {
  if (typeof value === "string" && /^[1-9][0-9]*$/.test(value)) value = Number(value);
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

export function reportNoticeHref(type: string, deeplink?: string | null): Href | undefined {
  if (type !== "REPORT_RESULT" && type !== "REPORT_SANCTION") return;
  const reportId = positiveId(typeof deeplink === "string" ? /^\/reports\/([1-9][0-9]*)$/.exec(deeplink)?.[1] : undefined);
  if (reportId === undefined) return;

  return {
    pathname: type === "REPORT_RESULT" ? "/notifications/report-result" : "/notifications/sanction",
    params: { reportId: String(reportId) },
  };
}

function responseError<T>(response: ApiResponse<unknown>, fallback: string) {
  return fail<T>(
    response.error?.code ?? "REPORT_NOTICE_ERROR",
    response.error?.message || fallback,
  );
}

async function getReport(reportId: unknown): Promise<ApiResponse<ReportDetail>> {
  const id = positiveId(reportId);
  if (id === undefined) return fail("INVALID_REPORT_ID", "신고 내역을 확인할 수 없어요.");

  const response = await request<ReportDetail>(`/reports/${id}`);
  if (!response.success) return responseError(response, "신고 내역을 불러오지 못했어요.");
  if (response.data?.report_id !== id) return fail("INVALID_REPORT_RESPONSE", "신고 내역을 확인할 수 없어요.");
  return ok(response.data);
}

export async function getReportResult(reportId: unknown): Promise<ApiResponse<ReportResultDetails>> {
  const response = await getReport(reportId);
  if (!response.data) return responseError(response, "신고 처리 결과를 불러오지 못했어요.");

  const { status, target_type: targetType, action_type: action } = response.data;
  if (targetType !== "memo" && targetType !== "comment") {
    return fail("INVALID_REPORT_TARGET", "신고 대상을 확인할 수 없어요.");
  }
  if (status === "PENDING") return ok({ outcome: "pending", targetType });
  if (status === "ESCALATED") return ok({ outcome: "escalated", targetType });
  if (status === "RESOLVED" && action === "REJECT") return ok({ outcome: "dismissed", targetType });
  if (status === "RESOLVED" && action && Object.hasOwn(sanctionActions, action)) {
    return ok({ outcome: "completed", targetType });
  }
  return fail("INVALID_REPORT_RESULT", "신고 처리 결과를 확인할 수 없어요.");
}

export async function getReportSanction(reportId: unknown, currentMemberId: unknown): Promise<ApiResponse<SanctionDetails>> {
  const response = await getReport(reportId);
  const report = response.data;
  if (!report) return responseError(response, "제재 안내를 불러오지 못했어요.");

  const action = report.action_type;
  if (report.status !== "RESOLVED" || !action || action === "REJECT" || !Object.hasOwn(sanctionActions, action)) {
    return fail("SANCTION_NOT_AVAILABLE", "확인할 수 있는 제재 결과가 없어요.");
  }

  const memberId = positiveId(currentMemberId);
  const isRecipient = memberId !== undefined && report.target_member?.member_id === memberId;
  const appeal = isRecipient && action !== "KICK" ? report.appeal : null;
  const roomId = positiveId(report.bookroom_id);
  const room = roomId === undefined ? undefined : await request<{ room_id: number; title: string }>(`/rooms/${roomId}`);
  const roomName = room?.success && room.data?.room_id === roomId && typeof room.data?.title === "string"
    ? room.data.title.trim() || undefined
    : undefined;

  return ok({
    reportId: String(report.report_id),
    action: sanctionActions[action],
    reason: reasonCodes.has(report.reason) ? report.reason : undefined,
    roomName,
    canAppeal: isRecipient && action !== "KICK" && !appeal,
    appealStatus: appeal?.status,
  });
}

export async function submitReportAppeal(reportId: unknown, memberId: unknown, reason: string): Promise<ApiResponse<AppealStatus>> {
  const id = positiveId(reportId);
  const currentMemberId = positiveId(memberId);
  if (id === undefined) return fail("INVALID_REPORT_ID", "신고 내역을 확인할 수 없어요.");
  if (currentMemberId === undefined) return fail("UNAUTHORIZED", "로그인 정보를 확인해 주세요.");
  if (!reason.trim()) return fail("APPEAL_REASON_REQUIRED", "이의제기 사유를 입력해 주세요.");

  const response = await request<{ appeal_id: number }>(`/reports/${id}/appeal`, {
    method: "POST",
    body: JSON.stringify({ reason: reason.trim() }),
  });
  if (response.success && positiveId(response.data?.appeal_id) !== undefined) return ok("PENDING");

  const code = response.error?.code;
  if (code !== "UNAUTHORIZED" && code !== "FORBIDDEN" && code !== "REPORT_NOT_FOUND" && code !== "INVALID_INPUT") {
    const latest = await getReport(id);
    const status = latest.data?.appeal?.status;
    if (latest.data?.target_member?.member_id === currentMemberId &&
        (status === "PENDING" || status === "APPROVED" || status === "REJECTED")) return ok(status);
  }

  return responseError(response, "이의제기를 접수하지 못했어요. 다시 시도해 주세요.");
}
