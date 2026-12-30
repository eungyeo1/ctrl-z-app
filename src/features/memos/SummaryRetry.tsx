import { Button } from "@/components/ui";
import { colors, typography } from "@/theme";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

export const summaryRetryLimit = 3;
export const summaryCooldownMs = 30_000;

function remainingSeconds(retryAt?: number) {
  return retryAt ? Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)) : 0;
}

export function SummaryRetry({ attempts, retryAt, message, loading, onRetry }: {
  attempts: number;
  retryAt?: number;
  message?: string;
  loading?: boolean;
  onRetry: () => void;
}) {
  const [seconds, setSeconds] = useState(() => remainingSeconds(retryAt));

  useEffect(() => {
    if (!retryAt || remainingSeconds(retryAt) === 0) return;

    const timer = setInterval(() => {
      const remaining = remainingSeconds(retryAt);
      setSeconds(remaining);
      if (remaining === 0) clearInterval(timer);
    }, 250);

    return () => clearInterval(timer);
  }, [retryAt]);

  return (
    <View style={styles.content}>
      <Text accessibilityLiveRegion="polite" style={styles.title}>{message ?? "의견 요약을 불러오지 못했어요."}</Text>
      <Text style={styles.meta}>
        {retryAt && !seconds ? "다시 시도할 수 있어요." : `재시도 ${attempts} / ${summaryRetryLimit}`}
      </Text>
      {seconds > 0 && (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.meta}>재시도 한도에 도달했어요.</Text>
          <Text style={styles.meta}>{seconds}초 후 다시 시도할 수 있어요.</Text>
        </>
      )}
      <Button size="small" loading={loading} disabled={seconds > 0} textStyle={seconds === 0 ? styles.buttonText : undefined} onPress={onRetry}>
        다시 시도
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 8 },
  title: { ...typography.uiBaseSemiBold, color: colors.textPrimary },
  meta: { ...typography.uiSmallRegular, color: colors.textSecondary },
  buttonText: { color: colors.surface },
});
