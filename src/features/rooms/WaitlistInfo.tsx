// 독서방 상세에서 보여주는 대기 상태 카드 (S-34)
// 서버 미리보기에는 "대기 중"인지만 있고 순번·우선참여권 여부가 없어서,
// 순번은 방금 대기 등록했을 때만 보여줍니다. 자리가 나면 알림(S-34-2)이 오고, 참여하기를 누르면 서버가 판단해요.
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/ui/Icon";
import { colors, radius, spacing, typography } from "@/theme";

// 우선참여권 유지 시간 (서버 app/domains/room/service.py 기준 24시간)
export const PRIORITY_HOURS = 24;

interface WaitlistInfoProps {
  position?: number;
  onLeave: () => void;
}

export function WaitlistInfo({ position, onLeave }: WaitlistInfoProps) {
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Icon name="time-outline" size={18} color={colors.textSecondary} />
        <Text style={styles.title}>{position ? `대기 ${position}번째` : "대기 중이에요"}</Text>
      </View>
      <Text style={styles.body}>
        자리가 나면 알림을 보내드려요. 알림을 받고 {PRIORITY_HOURS}시간 안에 참여하기를 누르면 들어갈 수 있고, 지나면
        다음 순서로 넘어가요.
      </Text>
      <Pressable accessibilityRole="button" onPress={onLeave} hitSlop={spacing.sm} style={styles.leave}>
        <Text style={styles.leaveText}>대기 취소하기</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.textBackground,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    ...typography.uiBaseSemiBold,
    color: colors.textPrimary,
    flex: 1,
  },
  body: {
    ...typography.uiSmallRegular,
    color: colors.textSecondary,
  },
  leave: {
    alignSelf: "flex-start",
    marginTop: spacing.xs,
  },
  leaveText: {
    ...typography.uiSmallSemiBold,
    color: colors.textSecondary,
    textDecorationLine: "underline",
  },
});
