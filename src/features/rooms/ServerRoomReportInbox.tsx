import { Button } from "@/components/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ReportInboxCard,
  ReportInboxModal,
  ReportNotice,
  ReportSanctionOptions,
  reportResolutionMessage,
  type RoomReport,
  type SanctionAction,
} from "./RoomReportInbox";
import {
  createRoomReportsApi,
  reportReasonLabel,
  RoomReportApiError,
  type ReportResolution,
  type RoomReportServer,
  type ServerReport,
  type ServerReportDetail,
} from "./roomReportsApi";

const reportDate = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" });

function toCard(report: ServerReport): RoomReport {
  const timestamp = Date.parse(report.created_at);
  return {
    id: String(report.report_id),
    reason: reportReasonLabel(report.reason),
    status: report.status,
    time: Number.isNaN(timestamp) ? "" : reportDate.format(timestamp),
  };
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

type Props = RoomReportServer & { onClose: () => void };

export function ServerRoomReportInbox({ roomId, request, onClose }: Props) {
  const api = useMemo(() => createRoomReportsApi({ roomId, request }), [roomId, request]);
  const [pageQuery, setPageQuery] = useState({ page: 1 });
  const [reports, setReports] = useState<ServerReport[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [detailQuery, setDetailQuery] = useState<{ id: number }>();
  const [detail, setDetail] = useState<ServerReportDetail>();
  const [detailError, setDetailError] = useState("");
  const [sanction, setSanction] = useState<SanctionAction>("WARN");
  const [reviewError, setReviewError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const { page } = pageQuery;

    api.list(page, signal).then(({ reports: items, nextPage }) => {
      if (signal.aborted) return;
      setReports((current) => page === 1
        ? items
        : [...current, ...items.filter((item) => !current.some((report) => report.report_id === item.report_id))],
      );
      setNextPage(nextPage);
    }).catch((error: unknown) => {
      if (!signal.aborted) setListError(errorMessage(error, "신고 목록을 불러오지 못했어요."));
    }).finally(() => {
      if (!signal.aborted) setListLoading(false);
    });

    return () => controller.abort();
  }, [api, pageQuery]);

  useEffect(() => {
    if (!detailQuery) return;
    const controller = new AbortController();
    const { signal } = controller;

    api.detail(detailQuery.id, signal).then((report) => {
      if (signal.aborted) return;
      setDetail(report);
      setReports((current) => report.status === "RESOLVED"
        ? current.filter((item) => item.report_id !== report.report_id)
        : current.map((item) => item.report_id === report.report_id
          ? { ...item, status: report.status }
          : item),
      );
    }).catch((error: unknown) => {
      if (!signal.aborted) setDetailError(errorMessage(error, "신고 상세를 불러오지 못했어요."));
    });

    return () => controller.abort();
  }, [api, detailQuery]);

  function loadPage(page: number) {
    setListLoading(true);
    setListError("");
    setPageQuery({ page });
  }

  function openDetail(id: number) {
    setDetail(undefined);
    setDetailError("");
    setReviewError("");
    setSanction("WARN");
    setDetailQuery({ id });
  }

  function goBack() {
    if (submitting.current) return;
    if (detailQuery) setDetailQuery(undefined);
    else onClose();
  }

  function refreshAfterReview(message: string) {
    setDetailQuery(undefined);
    setReports([]);
    setNextPage(null);
    setFeedback(message);
    loadPage(1);
  }

  async function review(resolution: ReportResolution) {
    if (submitting.current || detail?.status !== "PENDING") return;

    submitting.current = true;
    setSaving(true);
    setReviewError("");
    try {
      await api.review(detail.report_id, resolution);
      refreshAfterReview(reportResolutionMessage(resolution));
    } catch (error: unknown) {
      const code = error instanceof RoomReportApiError ? error.code : null;
      if (code === "ADMIN_REVIEW_REQUIRED") {
        refreshAfterReview("이 신고는 운영자 검토 중이에요.");
      } else if (code === "REPORT_ALREADY_RESOLVED" || code === "REPORT_NOT_FOUND") {
        refreshAfterReview(errorMessage(error, "신고 상태가 바뀌었어요."));
      } else {
        setReviewError(errorMessage(error, "신고를 처리하지 못했어요."));
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  const canReview = detailQuery !== undefined && detail?.status === "PENDING";

  return (
    <ReportInboxModal
      title={detailQuery ? "신고 상세" : "신고함"}
      onBack={goBack}
      busy={saving}
      footer={canReview && (
        <Button size="large" loading={saving} onPress={() => void review({ action_type: sanction })}>
          제재 적용하기
        </Button>
      )}
    >
      {detailQuery ? (
        detail ? (
          <>
            <ReportInboxCard report={{
              ...toCard(detail),
              author: detail.target_member?.name ?? "작성자 정보 없음",
              excerpt: detail.target_content ?? "메모 원문을 확인할 수 없어요.",
            }} />
            {canReview && (
              <>
                <ReportSanctionOptions value={sanction} onChange={setSanction} disabled={saving} />
                <Button variant="tertiary" disabled={saving} onPress={() => void review({ action_type: "REJECT" })}>
                  신고 반려
                </Button>
                {!!reviewError && <ReportNotice>{reviewError}</ReportNotice>}
              </>
            )}
          </>
        ) : detailError ? (
          <>
            <ReportNotice>{detailError}</ReportNotice>
            <Button variant="secondary" onPress={() => openDetail(detailQuery.id)}>다시 시도</Button>
          </>
        ) : <ReportNotice>신고 상세를 불러오는 중이에요.</ReportNotice>
      ) : (
        <>
          {!!feedback && <ReportNotice>{feedback}</ReportNotice>}
          {reports.map((report) => (
            <ReportInboxCard key={report.report_id} report={toCard(report)}>
              <Button size="small" variant="secondary" onPress={() => openDetail(report.report_id)}>상세 보기</Button>
            </ReportInboxCard>
          ))}
          {listLoading && <ReportNotice>신고 목록을 불러오는 중이에요.</ReportNotice>}
          {!!listError && (
            <>
              <ReportNotice>{listError}</ReportNotice>
              <Button variant="secondary" onPress={() => loadPage(pageQuery.page)}>다시 시도</Button>
            </>
          )}
          {!listLoading && !listError && nextPage !== null && (
            <Button variant="secondary" onPress={() => loadPage(nextPage)}>더 보기</Button>
          )}
          {!listLoading && !listError && nextPage === null && reports.length === 0 && (
            <ReportNotice>처리할 신고가 없어요.</ReportNotice>
          )}
        </>
      )}
    </ReportInboxModal>
  );
}
