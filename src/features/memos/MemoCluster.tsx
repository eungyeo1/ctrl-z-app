import { Button } from "@/components/ui";
import {
  SummaryRetry, summaryCooldownMs, summaryRetryLimit,
} from "@/features/memos/SummaryRetry";
import { MemoApiError, type ClusterMemo, type ClusterSummary, type createMemoApi } from "@/features/memos/memoApi";
import { colors, typography } from "@/theme";
import { Image } from "expo-image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

type MemoApi = ReturnType<typeof createMemoApi>;

export type ClusterRetryState = {
  attempts: number;
  retryAt?: number;
};

type Props = {
  api: MemoApi;
  clusterId: number;
  memberId: number;
  location: string;
  revealed: number[];
  retryState?: ClusterRetryState;
  onRetryState: (state: ClusterRetryState) => void;
  renderMemo: (memo: ClusterMemo, index: number) => ReactNode;
};

type ClusterState =
  | { status: "loading" }
  | { status: "ready"; data: Awaited<ReturnType<MemoApi["cluster"]>> }
  | { status: "error"; message: string };

function messageFor(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function MemoSummaryCard({ children }: { children: ReactNode }) {
  return (
    <View style={styles.summaryCard}>
      <View style={styles.summaryHeading}>
        <Image
          accessible={false}
          source={require("@/assets/images/memo-summary-north-star.png")}
          contentFit="contain"
          style={styles.summaryIcon}
        />
        <Text style={styles.summaryTitle}>AI 의견 요약</Text>
      </View>
      {children}
    </View>
  );
}

export function MemoSummaryText({ text, count }: { text: string; count: number }) {
  return (
    <>
      <Text style={styles.summaryBody}>{text}</Text>
      <Text style={styles.meta}>{count}개의 메모 기반</Text>
    </>
  );
}

export function ServerMemoCluster({ api, clusterId, memberId, location, revealed, retryState, onRetryState, renderMemo }: Props) {
  const [state, setState] = useState<ClusterState>({ status: "loading" });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void api.cluster(clusterId, memberId, signal).then(
      (data) => {
        if (!signal.aborted) setState({ status: "ready", data });
      },
      (error: unknown) => {
        if (!signal.aborted) {
          setState({ status: "error", message: messageFor(error, "메모 묶음을 불러오지 못했어요.") });
        }
      },
    );
    return () => controller.abort();
  }, [api, clusterId, memberId, revision]);

  if (state.status === "loading") {
    return <ActivityIndicator accessibilityLabel="메모 묶음 불러오는 중" color={colors.primary} />;
  }

  if (state.status === "error") {
    return (
      <View style={styles.error}>
        <Text accessibilityRole="alert" style={styles.summaryBody}>{state.message}</Text>
        <Button variant="secondary" onPress={() => {
          setState({ status: "loading" });
          setRevision((value) => value + 1);
        }}>다시 시도</Button>
      </View>
    );
  }

  const { memos, hasHiddenMemos } = state.data;
  if (memos.length === 0) return <Text style={styles.meta}>볼 수 있는 메모가 없어요.</Text>;

  const hasUnrevealedMemo = memos.some((memo) => memo.blurred && !revealed.includes(memo.memo_id));
  return (
    <>
      <Text style={styles.meta}>{location} 근처 · 생각 {memos.length}개</Text>
      <MemoSummaryCard>
        {hasHiddenMemos ? (
          <Text style={styles.meta}>숨겨진 메모가 포함되어 의견 요약을 표시할 수 없어요.</Text>
        ) : hasUnrevealedMemo ? (
          <Text style={styles.meta}>스포일러로 가려진 메모를 열람한 뒤 의견 요약을 볼 수 있어요.</Text>
        ) : (
          <ServerClusterSummary
            api={api}
            clusterId={clusterId}
            count={memos.length}
            retryState={retryState}
            onRetryState={onRetryState}
          />
        )}
      </MemoSummaryCard>
      <Text style={styles.meta}>모아진 생각 {memos.length}개</Text>
      {memos.map(renderMemo)}
    </>
  );
}

type SummaryFailure = {
  status: "error";
  message: string;
  recovery: "read" | "generate" | "none";
};

type SummaryState = { status: "loading" } | { status: "ready"; data: ClusterSummary } | SummaryFailure;
const unavailableCodes = new Set(["UNAUTHORIZED", "FORBIDDEN", "NOT_ROOM_MEMBER", "CLUSTER_NOT_FOUND"]);

function summaryFailure(error: unknown): SummaryFailure {
  const code = error instanceof MemoApiError ? error.code : undefined;
  return {
    status: "error",
    message: messageFor(error, "의견 요약을 불러오지 못했어요."),
    recovery: code && unavailableCodes.has(code) ? "none" : code === "NETWORK_ERROR" ? "read" : "generate",
  };
}

type SummaryProps = Pick<Props, "api" | "clusterId" | "retryState" | "onRetryState"> & { count: number };

function ServerClusterSummary({ api, clusterId, count, retryState, onRetryState }: SummaryProps) {
  const [reopenedDuringCooldown] = useState(() => (retryState?.retryAt ?? 0) > Date.now());
  const [state, setState] = useState<SummaryState>(() => reopenedDuringCooldown
    ? { status: "error", message: "의견 요약을 불러오지 못했어요.", recovery: "generate" }
    : { status: "loading" });
  const [revision, setRevision] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const activeRetry = useRef<AbortController | null>(null);

  useEffect(() => {
    if (reopenedDuringCooldown && revision === 0) return;
    const controller = new AbortController();
    const { signal } = controller;
    void api.clusterSummary(clusterId, signal).then(
      (data) => {
        if (!signal.aborted) setState({ status: "ready", data });
      },
      (error: unknown) => {
        if (!signal.aborted) setState(summaryFailure(error));
      },
    );
    return () => controller.abort();
  }, [api, clusterId, reopenedDuringCooldown, revision]);

  useEffect(() => () => activeRetry.current?.abort(), []);

  async function retrySummary() {
    if (state.status !== "error" || state.recovery === "none" || activeRetry.current ||
        (retryState?.retryAt && Date.now() < retryState.retryAt)) return;

    if (state.recovery === "read") {
      setState({ status: "loading" });
      setRevision((value) => value + 1);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    activeRetry.current = controller;
    setRetrying(true);
    let attempts: number | undefined;
    try {
      attempts = await api.retryClusterSummary(clusterId, signal);
      if (signal.aborted) return;
      onRetryState({
        attempts,
        retryAt: attempts >= summaryRetryLimit ? Date.now() + summaryCooldownMs : undefined,
      });

      const data = await api.clusterSummary(clusterId, signal);
      if (signal.aborted) return;
      onRetryState({ attempts });
      setState({ status: "ready", data });
    } catch (error: unknown) {
      if (!signal.aborted) {
        if (attempts !== undefined && attempts >= summaryRetryLimit) {
          onRetryState({ attempts, retryAt: Date.now() + summaryCooldownMs });
        }
        setState(summaryFailure(error));
      }
    } finally {
      if (!signal.aborted) {
        activeRetry.current = null;
        setRetrying(false);
      }
    }
  }

  if (state.status === "loading") {
    return <ActivityIndicator accessibilityLabel="의견 요약 불러오는 중" color={colors.primary} />;
  }
  if (state.status === "ready") {
    return state.data.blurred
      ? <Text style={styles.meta}>스포일러가 포함된 의견 요약이 가려져 있어요.</Text>
      : <MemoSummaryText text={state.data.text} count={count} />;
  }
  if (state.recovery === "none") {
    return <Text accessibilityRole="alert" style={styles.summaryBody}>{state.message}</Text>;
  }
  return (
    <SummaryRetry
      key={retryState?.retryAt ?? clusterId}
      attempts={retryState?.attempts ?? 0}
      retryAt={retryState?.retryAt}
      message={state.message}
      loading={retrying}
      onRetry={() => void retrySummary()}
    />
  );
}

const styles = StyleSheet.create({
  error: { gap: 8 },
  meta: { ...typography.xsmallRegular, color: colors.textSecondary },
  summaryCard: {
    borderRadius: 29, padding: 25, gap: 18, backgroundColor: colors.memoSummary,
    elevation: 4, shadowColor: colors.shadow, shadowOpacity: 0.26,
    shadowRadius: 3, shadowOffset: { width: 0, height: 4 },
  },
  summaryHeading: { flexDirection: "row", alignItems: "center", gap: 8 },
  summaryIcon: { width: 16, height: 16 },
  summaryTitle: { ...typography.uiBaseSemiBold, color: colors.primary },
  summaryBody: { ...typography.uiBaseRegular, lineHeight: 23, color: colors.textPrimary },
});
