import { Screen } from "@/components/layout/Screen";
import { StateView } from "@/components/layout/StateView";
import { Card } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";
import { useApi } from "@/hooks/useApi";
import { getMemoReportResult } from "@/services/api/notifications";
import { colors, spacing, typography } from "@/theme";
import type { MemoReportResult } from "@/types/models";
import { clock, monthDay } from "@/utils/date";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

const resultCopy: Record<MemoReportResult["outcome"], { title: string; body: string }> = {
  completed: { title: "조치 완료", body: "신고하신 메모를 검토하고 필요한 조치를 완료했어요." },
  dismissed: { title: "신고 반려", body: "신고하신 메모를 검토한 결과, 제재 없이 신고가 종결됐어요." },
};

export default function ReportResultScreen() {
  const { notificationId } = useLocalSearchParams<{ notificationId?: string }>();
  const { data, error, loading, reload } = useApi(() => getMemoReportResult(notificationId), [notificationId]);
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
          <View>
            <View style={[styles.field, styles.divider]}>
              <Text style={styles.label}>신고 대상</Text>
              <Text style={styles.value}>메모</Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>처리 시각</Text>
              <Text style={styles.value}>{monthDay(data.processedAt)} {clock(data.processedAt)}</Text>
            </View>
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
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  label: { ...typography.uiBaseRegular, color: colors.textSecondary, minWidth: 70 },
  value: { ...typography.uiBaseSemiBold, color: colors.textPrimary, flex: 1 },
});
