// S-50 아카이브 내보내기 (피그마 시안 없음)
// S-50-1 포맷 선택(PDF / 이미지 / 텍스트) 후 생성 → S-50-2 공유 시트 호출
// 파일은 서버가 만들어요 (PDF / SVG 이미지 / 텍스트). 받는 방법은 services/api/archive.ts 참고
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { BottomSheet } from "@/components/layout/BottomSheet";
import { Button } from "@/components/ui";
import { Icon, type IconName } from "@/components/ui/Icon";
import { exportAndShareArchive } from "@/services/api/archive";
import { colors, radius, spacing, typography } from "@/theme";
import type { ExportFormat } from "@/types/models";
import { notify } from "@/utils/notify";

const formats: { value: ExportFormat; label: string; description: string; icon: IconName }[] = [
  { value: "pdf", label: "PDF", description: "인쇄하거나 보관하기 좋아요", icon: "document-text-outline" },
  { value: "image", label: "이미지", description: "SNS에 공유하기 좋아요", icon: "image-outline" },
  { value: "text", label: "텍스트", description: "메모 앱에 붙여넣기 좋아요", icon: "reader-outline" },
];

interface ExportSheetProps {
  roomId: string;
  title: string; // 공유 시트 제목 (책 제목 등)
  visible: boolean;
  onClose: () => void;
}

export function ExportSheet({ roomId, title, visible, onClose }: ExportSheetProps) {
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [loading, setLoading] = useState(false);

  const handleExport = async () => {
    setLoading(true);
    const res = await exportAndShareArchive(roomId, format, title);
    setLoading(false);
    if (!res.success) {
      notify("내보내지 못했어요", res.error?.message);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="기록 내보내기">
      <View style={styles.options}>
        {formats.map((item) => {
          const selected = item.value === format;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setFormat(item.value)}
              style={[styles.option, selected && styles.optionSelected]}
            >
              <Icon name={item.icon} size={20} color={selected ? colors.primary : colors.textSecondary} />
              <View style={styles.optionText}>
                <Text style={styles.optionLabel}>{item.label}</Text>
                <Text style={styles.optionDescription}>{item.description}</Text>
              </View>
              <Icon
                name={selected ? "radio-button-on" : "radio-button-off"}
                size={20}
                color={selected ? colors.primary : colors.border}
              />
            </Pressable>
          );
        })}
      </View>
      <Button size="large" loading={loading} onPress={handleExport}>
        만들고 공유하기
      </Button>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: spacing.sm,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  optionSelected: {
    borderColor: colors.primary,
  },
  optionText: {
    flex: 1,
    gap: spacing.xxs,
  },
  optionLabel: {
    ...typography.uiBaseSemiBold,
    color: colors.textPrimary,
  },
  optionDescription: {
    ...typography.uiSmallRegular,
    color: colors.textSecondary,
  },
});
