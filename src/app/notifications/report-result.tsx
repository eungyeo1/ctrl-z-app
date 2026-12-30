import { Screen } from "@/components/layout/Screen";
import { StateView } from "@/components/layout/StateView";
import { Card } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";
import { useApi } from "@/hooks/useApi";
import { getMemoReportResult } from "@/services/api/notifications";
import { getReportResult, type ReportResultDetails } from "@/services/api/reportNotices";
import { colors, spacing, typography } from "@/theme";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

const resultCopy: Record<ReportResultDetails["outcome"], { title: string; body: string }> = {
  completed: { title: "조치 완료", body: "신고하신 내용을 검토하고 필요한 조치를 완료했어요." },
  dismissed: { title: "신고 반려", body: "신고하신 내용을 검토한 결과, 제재 없이 신고가 종결됐어요." },
  pending: { title: "검토 대기 중", body: "신고가 접수됐어요. 검토가 끝나면 처리 결과를 알려드려요." },
  escalated: { title: "운영자 검토 중", body: "운영자가 신고 내용을 확인하고 있어요." },
};

type NoticeParams = { notificationId?: string; reportId?: string };

export default function ReportResultScreen() {
  const { reportId, notificationId } = useLocalSearchParams<NoticeParams>();
  return <ReportResult key={`${reportId ?? ""}:${notificationId ?? ""}`} reportId={reportId} notificationId={notificationId} />;
}

function ReportResult({ reportId, notificationId }: NoticeParams) {
  const { data, error, loading, reload } = useApi<ReportResultDetails>(
    () => reportId === undefined ? getMemoReportResult(notificationId) : getReportResult(reportId),
    [reportId, notificationId],
  );
  const result = data && resultCopy[data.outcome];

  return (
    <Screen edges={["bottom"]}>
      <Text accessibilityRole="header" style={styles.title}>신고 처리 결과</Text>
      {loading ? (
        <StateView loading />
      ) : error || !data || !result ? (
        <StateView errorMessage={error?.message ?? "신고 처리 결과를 찾을 수 없어요."} onRetry={reload} />
      ) : (
        <>
          <Card style={styles.resultCard} contentStyle={styles.resultContent}>
            <Icon name="shield-checkmark-outline" color={colors.primary} size={26} />
            <View style={styles.resultCopy}>
              <Text style={styles.resultTitle}>{result.title}</Text>
              <Text style={styles.description}>{result.body}</Text>
            </View>
          </Card>
          <View style={styles.field}>
            <Text style={styles.label}>신고 대상</Text>
            <Text style={styles.value}>{data.targetType === "comment" ? "댓글" : "메모"}</Text>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.uiTitleBold, color: colors.textPrimary },
  resultCard: { backgroundColor: colors.reportResultBackground },
  resultContent: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  resultCopy: { flex: 1, gap: spacing.xs },
  resultTitle: { ...typography.uiHeadlineBold, color: colors.textPrimary },
  description: { ...typography.uiBaseRegular, color: colors.textPrimary },
  field: { flexDirection: "row", alignItems: "baseline", gap: spacing.lg, paddingVertical: spacing.md },
  label: { ...typography.uiBaseRegular, color: colors.textSecondary, minWidth: 70 },
  value: { ...typography.uiBaseSemiBold, color: colors.textPrimary, flex: 1 },
});
