import { Button, Card } from "@/components/ui";
import { colors, typography } from "@/theme";
import { useState, type ReactNode } from "react";
import {
  Modal, Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { ReportResolution } from "./roomReportsApi";

export type RoomReport = {
  id: string;
  reason: string;
  excerpt?: string;
  author?: string;
  time: string;
  status: "PENDING" | "ESCALATED" | "RESOLVED";
};

const sanctions = [
  { id: "WARN", title: "경고", description: "메모 작성자에게 경고를 보냅니다." },
  { id: "DELETE", title: "콘텐츠 삭제", description: "신고된 메모를 삭제합니다." },
  { id: "KICK", title: "강퇴", description: "메모 작성자를 이 독서방에서 내보냅니다." },
] as const;

export type SanctionAction = (typeof sanctions)[number]["id"];

type Props = {
  reports: RoomReport[];
  onClose: () => void;
  onResolve: (id: string, resolution: ReportResolution) => void;
};

export function RoomReportInbox({ reports, onClose, onResolve }: Props) {
  const [selected, setSelected] = useState<RoomReport>();
  const [sanction, setSanction] = useState<SanctionAction>("WARN");
  const [feedback, setFeedback] = useState("");

  function resolve(report: RoomReport, resolution: ReportResolution) {
    if (reports.find(({ id }) => id === report.id)?.status !== "PENDING") return;
    onResolve(report.id, resolution);
    setSelected(undefined);
    setFeedback(reportResolutionMessage(resolution));
  }

  function goBack() {
    if (selected) setSelected(undefined);
    else onClose();
  }

  return (
    <ReportInboxModal
      title={selected ? "제재하기" : "신고함"}
      onBack={goBack}
      footer={selected && (
        <Button size="large" onPress={() => resolve(selected, { action_type: sanction })}>제재 적용하기</Button>
      )}
    >
      {selected ? (
        <>
          <ReportNotice>신고 대상에게는 신고자의 정보가 공개되지 않아요.</ReportNotice>
          <ReportSanctionOptions value={sanction} onChange={setSanction} />
        </>
      ) : (
        <>
          {!!feedback && <ReportNotice>{feedback}</ReportNotice>}
          {reports.length === 0 && <ReportNotice>처리할 신고가 없어요.</ReportNotice>}
          {reports.map((report) => (
            <ReportInboxCard key={report.id} report={report}>
              {report.status === "PENDING" && (
                <View style={styles.actions}>
                  <Button size="small" variant="secondary" onPress={() => {
                    setSanction("WARN");
                    setSelected(report);
                  }}>제재하기</Button>
                  <Button size="small" variant="tertiary" onPress={() => resolve(report, { action_type: "REJECT" })}>반려</Button>
                </View>
              )}
            </ReportInboxCard>
          ))}
        </>
      )}
    </ReportInboxModal>
  );
}

export function reportResolutionMessage({ action_type }: ReportResolution) {
  if (action_type === "REJECT") return "신고를 반려했어요.";
  return `${sanctions.find(({ id }) => id === action_type)?.title} 조치를 기록했어요.`;
}

export function ReportNotice({ children }: { children: ReactNode }) {
  return <Text accessibilityLiveRegion="polite" style={styles.meta}>{children}</Text>;
}

export function ReportInboxCard({ report, children }: { report: RoomReport; children?: ReactNode }) {
  return (
    <Card style={styles.surface} contentStyle={styles.reportCard}>
      <View style={styles.reportHeading}>
        <Text style={styles.label}>{report.reason}</Text>
        {report.time !== "" && <Text style={styles.meta}>{report.time}</Text>}
      </View>
      {report.excerpt !== undefined && <Text style={styles.meta}>{report.excerpt}</Text>}
      {report.author !== undefined && (
        <Text style={styles.meta}>메모 작성자 · {report.author} / 신고자 정보 비공개</Text>
      )}
      {report.status === "ESCALATED" && <Text style={styles.status}>운영자 검토 중</Text>}
      {report.status === "RESOLVED" && <Text style={styles.status}>처리 완료</Text>}
      {children}
    </Card>
  );
}

type SanctionOptionsProps = {
  value: SanctionAction;
  onChange: (value: SanctionAction) => void;
  disabled?: boolean;
};

export function ReportSanctionOptions({ value, onChange, disabled }: SanctionOptionsProps) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="제재 유형" style={styles.options}>
      {sanctions.map((option) => {
        const checked = value === option.id;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.id)}
            style={[styles.surface, styles.option, checked && styles.selected]}
          >
            <View style={[styles.radio, checked && styles.selectedRadio]}>
              {checked && <View style={styles.dot} />}
            </View>
            <View style={styles.optionCopy}>
              <Text style={styles.label}>{option.title}</Text>
              <Text style={checked ? styles.body : styles.meta}>{option.description}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

type ModalProps = {
  title: string;
  onBack: () => void;
  busy?: boolean;
  footer?: ReactNode;
  children: ReactNode;
};

export function ReportInboxModal({ title, onBack, busy, footer, children }: ModalProps) {
  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onBack}>
      <SafeAreaProvider style={styles.screen}>
        <SafeAreaView style={styles.safeArea}>
          <Pressable accessibilityRole="button" accessibilityLabel="뒤로" disabled={busy} onPress={onBack} style={styles.back}>
            <View style={styles.chevron} />
          </Pressable>
          <ScrollView key={title} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            {children}
          </ScrollView>
          {footer && <View style={styles.footer}>{footer}</View>}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  safeArea: { flex: 1, paddingTop: 8 },
  back: { width: 52, height: 52, marginLeft: 8, alignItems: "center", justifyContent: "center" },
  chevron: { width: 10, height: 10, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: colors.textPrimary, transform: [{ rotate: "45deg" }] },
  content: { padding: 30, paddingTop: 12, gap: 18 },
  title: { ...typography.baseBold, color: colors.textPrimary, marginBottom: 4 },
  label: { ...typography.uiBaseSemiBold, color: colors.textPrimary },
  body: { ...typography.uiBaseRegular, color: colors.textPrimary },
  meta: { ...typography.uiBaseRegular, color: colors.textSecondary },
  surface: {
    backgroundColor: colors.textBackground, borderRadius: 28, elevation: 4,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.26, shadowRadius: 3,
  },
  reportCard: { padding: 22, gap: 15 },
  reportHeading: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  status: { ...typography.uiBaseSemiBold, color: colors.primary },
  options: { gap: 20, marginBottom: 8 },
  option: { minHeight: 82, padding: 18, borderWidth: 2, borderColor: "transparent", flexDirection: "row", gap: 15 },
  selected: { borderColor: colors.error, backgroundColor: colors.reportSanctionSelected },
  radio: { width: 20, height: 20, borderWidth: 1.5, borderRadius: 10, borderColor: colors.textDisabled, alignItems: "center", justifyContent: "center" },
  selectedRadio: { borderColor: colors.error },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.error },
  optionCopy: { flex: 1, gap: 5 },
  footer: { paddingHorizontal: 30, paddingTop: 8, paddingBottom: 14 },
});
