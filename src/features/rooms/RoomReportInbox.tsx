import { Button, Card } from "@/components/ui";
import { colors, typography } from "@/theme";
import { useState } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

export type RoomReport = {
  id: string;
  reason: string;
  excerpt: string;
  author: string;
  time: string;
};

const sanctions = [
  { id: "hide-and-warn", title: "콘텐츠 숨김·경고", description: "해당 메모를 숨기고 작성자에게 1회 경고" },
  { id: "restrict", title: "독서방 이용 제한", description: "7일간 작성 제한 (열람은 가능)" },
  { id: "kick-request", title: "강퇴 요청", description: "방에서 내보내고 재참여 제한" },
] as const;

export type ReportResolution =
  | { kind: "dismissed" }
  | { kind: "sanction"; sanction: (typeof sanctions)[number]["id"]; memo: string };

type Props = {
  reports: RoomReport[];
  onClose: () => void;
  onResolve: (id: string, resolution: ReportResolution) => void;
};

export function RoomReportInbox({ reports, onClose, onResolve }: Props) {
  const [selected, setSelected] = useState<RoomReport>();
  const [sanction, setSanction] = useState<(typeof sanctions)[number]["id"]>(sanctions[0].id);
  const [memo, setMemo] = useState("");
  const [feedback, setFeedback] = useState("");

  function resolve(report: RoomReport, resolution: ReportResolution) {
    onResolve(report.id, resolution);
    setSelected(undefined);
    setFeedback(
      resolution.kind === "dismissed"
        ? "문제없음으로 처리했어요."
        : `${sanctions.find(({ id }) => id === resolution.sanction)?.title} 조치를 기록했어요.`,
    );
  }

  function goBack() {
    if (selected) setSelected(undefined);
    else onClose();
  }

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={goBack}>
      <SafeAreaProvider style={styles.screen}>
        <SafeAreaView style={styles.safeArea}>
          <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <Pressable accessibilityRole="button" accessibilityLabel="뒤로" onPress={goBack} style={styles.back}>
              <View style={styles.chevron} />
            </Pressable>
            <ScrollView key={selected ? selected.id : "inbox"} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text accessibilityRole="header" style={styles.title}>{selected ? "제재하기" : "신고함"}</Text>
              {selected ? (
                <>
                  <Text style={styles.meta}>신고 대상에게는 신고자의 정보가 공개되지 않아요.</Text>
                  <View accessibilityRole="radiogroup" accessibilityLabel="제재 유형" style={styles.options}>
                    {sanctions.map((option) => {
                      const checked = sanction === option.id;
                      return (
                        <Pressable
                          key={option.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked }}
                          onPress={() => setSanction(option.id)}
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
                  <Text style={styles.label}>처리메모 <Text style={styles.meta}>(선택)</Text></Text>
                  <TextInput
                    accessibilityLabel="처리메모 (선택)"
                    multiline
                    value={memo}
                    onChangeText={setMemo}
                    placeholder="검토 및 조치 내용을 적어주세요"
                    placeholderTextColor={colors.textSecondary}
                    style={[styles.surface, styles.input]}
                  />
                </>
              ) : (
                <>
                  {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.body}>{feedback}</Text>}
                  {reports.length === 0 && <Text style={styles.meta}>처리할 신고가 없어요.</Text>}
                  {reports.map((report) => (
                    <Card key={report.id} style={styles.surface} contentStyle={styles.reportCard}>
                      <View style={styles.reportHeading}>
                        <Text style={styles.label}>{report.reason}</Text>
                        <Text style={styles.meta}>{report.time}</Text>
                      </View>
                      <Text style={styles.meta}>{report.excerpt}</Text>
                      <Text style={styles.meta}>메모 작성자 · {report.author} / 신고자 정보 비공개</Text>
                      <View style={styles.actions}>
                        <Button size="small" variant="secondary" onPress={() => {
                          setSanction(sanctions[0].id);
                          setMemo("");
                          setSelected(report);
                        }}>제재하기</Button>
                        <Button size="small" variant="tertiary" onPress={() => resolve(report, { kind: "dismissed" })}>문제없음</Button>
                      </View>
                    </Card>
                  ))}
                </>
              )}
            </ScrollView>
            {selected && (
              <View style={styles.footer}>
                <Button size="large" onPress={() => resolve(selected, { kind: "sanction", sanction, memo: memo.trim() })}>
                  제재 적용하기
                </Button>
              </View>
            )}
          </KeyboardAvoidingView>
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
  options: { gap: 20, marginBottom: 8 },
  option: { minHeight: 82, padding: 18, borderWidth: 2, borderColor: "transparent", flexDirection: "row", gap: 15 },
  selected: { borderColor: colors.error, backgroundColor: colors.reportSanctionSelected },
  radio: { width: 20, height: 20, borderWidth: 1.5, borderRadius: 10, borderColor: colors.textDisabled, alignItems: "center", justifyContent: "center" },
  selectedRadio: { borderColor: colors.error },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.error },
  optionCopy: { flex: 1, gap: 5 },
  input: { ...typography.uiBaseRegular, minHeight: 104, padding: 22, color: colors.textPrimary, textAlignVertical: "top" },
  footer: { paddingHorizontal: 30, paddingTop: 8, paddingBottom: 14 },
});
