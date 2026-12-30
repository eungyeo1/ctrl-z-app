import { Screen } from "@/components/layout/Screen";
import { StateView } from "@/components/layout/StateView";
import { Button, Card } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/features/auth/AuthContext";
import { useApi } from "@/hooks/useApi";
import { getSanctionNotice, submitSanctionAppeal } from "@/services/api/notifications";
import { getReportSanction, submitReportAppeal, type AppealStatus, type SanctionDetails } from "@/services/api/reportNotices";
import { colors, radius, spacing, typography } from "@/theme";
import type { ApiResponse, ReportReasonCode } from "@/types/models";
import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

const actionLabels: Record<SanctionDetails["action"], string> = {
  warning: "경고",
  removed: "콘텐츠 삭제",
  expulsion: "강퇴",
};

const reasonLabels: Record<ReportReasonCode, string> = {
  SPOILER: "스포일러 미표기",
  ABUSE: "비방·혐오 표현",
  SPAM: "스팸 또는 광고",
  OTHER: "기타",
};

const appealLabels: Record<AppealStatus, string> = {
  PENDING: "이의제기가 접수됐어요. 운영자가 검토 중이에요.",
  APPROVED: "이의제기가 받아들여졌어요.",
  REJECTED: "이의제기가 기각됐어요.",
};

type NoticeParams = { notificationId?: string; reportId?: string };

export default function SanctionScreen() {
  const { reportId, notificationId } = useLocalSearchParams<NoticeParams>();
  const { user } = useAuth();
  return (
    <Sanction
      key={`${user?.id ?? ""}:${reportId ?? ""}:${notificationId ?? ""}`}
      reportId={reportId}
      notificationId={notificationId}
      memberId={user?.id}
    />
  );
}

function Sanction({ reportId, notificationId, memberId }: NoticeParams & { memberId?: string }) {
  const { data, error, loading, reload } = useApi<SanctionDetails>(async () => {
    if (reportId !== undefined) return getReportSanction(reportId, memberId);

    const response = await getSanctionNotice(notificationId);
    const notice = response.data;
    return {
      ...response,
      data: notice ? {
        ...notice,
        canAppeal: notice.action !== "expulsion" && !notice.appealSubmitted,
        appealStatus: notice.appealSubmitted ? "PENDING" : undefined,
      } : null,
    };
  }, [reportId, notificationId, memberId]);

  async function submitAppeal(notice: SanctionDetails, reason: string): Promise<ApiResponse<AppealStatus>> {
    if (reportId !== undefined) return submitReportAppeal(notice.reportId, memberId, reason);

    const response = await submitSanctionAppeal(notice.reportId, reason);
    if (response.success || response.error?.code === "APPEAL_EXISTS") {
      return { success: true, data: "PENDING", error: null };
    }
    return { ...response, data: null };
  }

  return (
    <Screen edges={["bottom"]}>
      <Text accessibilityRole="header" style={styles.title}>제재 안내</Text>
      {loading ? (
        <StateView loading />
      ) : error || !data ? (
        <StateView errorMessage={error?.message ?? "제재 안내를 찾을 수 없어요."} onRetry={reload} />
      ) : (
        <>
          <Card style={styles.noticeCard} contentStyle={styles.noticeContent}>
            <Icon name="warning-outline" color={colors.primary} size={26} />
            <View style={styles.noticeCopy}>
              <Text style={styles.noticeTitle}>{actionLabels[data.action]}</Text>
              <Text style={styles.body}>신고 사유 · {data.reason ? reasonLabels[data.reason] : "사유 정보 없음"}</Text>
            </View>
          </Card>
          {data.roomName && (
            <View style={styles.field}>
              <Text style={styles.label}>독서방</Text>
              <Text style={styles.value}>{data.roomName}</Text>
            </View>
          )}
          {data.rejoinRestricted && (
            <Card variant="tinted" style={styles.restrictionCard} contentStyle={styles.noticeCopy}>
              <Text style={styles.noticeTitle}>재참여 제한</Text>
              <Text style={styles.body}>현재 이 독서방에 다시 참여할 수 없어요.</Text>
            </Card>
          )}
          {data.action !== "expulsion" && (data.canAppeal || data.appealStatus) && (
            <AppealForm key={data.reportId} status={data.appealStatus} onSubmit={(reason) => submitAppeal(data, reason)} />
          )}
        </>
      )}
    </Screen>
  );
}

function AppealForm({ status, onSubmit }: {
  status?: AppealStatus;
  onSubmit: (reason: string) => Promise<ApiResponse<AppealStatus>>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmedStatus, setConfirmedStatus] = useState<AppealStatus>();
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const appealStatus = confirmedStatus ?? status;

  async function submit() {
    if (inFlight.current || appealStatus || !reason.trim()) return;
    inFlight.current = true;
    setSubmitting(true);
    setError("");
    try {
      const response = await onSubmit(reason);
      if (response.success && response.data) setConfirmedStatus(response.data);
      else setError(response.error?.message ?? "잠시 후 다시 시도해 주세요.");
    } catch {
      setError("이의제기를 접수하지 못했어요. 다시 시도해 주세요.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  if (appealStatus) {
    return (
      <Card variant="tinted" style={styles.restrictionCard}>
        <Text accessibilityLiveRegion="polite" style={styles.body}>{appealLabels[appealStatus]}</Text>
      </Card>
    );
  }

  if (!expanded) {
    return <Button variant="secondary" onPress={() => setExpanded(true)}>이의제기</Button>;
  }

  return (
    <View style={styles.appeal}>
      <Text accessibilityRole="header" style={styles.noticeTitle}>이의제기 사유</Text>
      <TextInput
        accessibilityLabel="이의제기 사유"
        editable={!submitting}
        multiline
        value={reason}
        onChangeText={setReason}
        placeholder="재검토가 필요한 이유를 적어주세요."
        placeholderTextColor={colors.textSecondary}
        style={styles.input}
      />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Button loading={submitting} disabled={!reason.trim()} onPress={() => void submit()}>이의제기 제출</Button>
      <Button variant="tertiary" disabled={submitting} onPress={() => {
        setError("");
        setExpanded(false);
      }}>취소</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.uiTitleBold, color: colors.textPrimary },
  noticeCard: { backgroundColor: colors.reportResultBackground },
  noticeContent: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  noticeCopy: { flex: 1, gap: spacing.xs },
  noticeTitle: { ...typography.uiHeadlineBold, color: colors.textPrimary },
  body: { ...typography.uiBaseRegular, color: colors.textPrimary },
  field: { flexDirection: "row", alignItems: "baseline", gap: spacing.lg, paddingVertical: spacing.md },
  label: { ...typography.uiBaseRegular, color: colors.textSecondary, minWidth: 70 },
  value: { ...typography.uiBaseSemiBold, color: colors.textPrimary, flex: 1 },
  restrictionCard: { backgroundColor: colors.textBackground },
  appeal: { gap: spacing.sm },
  input: {
    ...typography.uiBaseRegular, minHeight: 104, padding: spacing.md,
    borderRadius: radius.lg, color: colors.textPrimary,
    backgroundColor: colors.textBackground, textAlignVertical: "top",
  },
  error: { ...typography.uiSmallRegular, color: colors.error },
});
