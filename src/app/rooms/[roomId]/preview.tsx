// S-11 독서방 상세 / 참여: 소개·참여자 수·규칙 미리보기 후 참여 (S-11-1)
// 주소: rooms/[roomId]/preview (참여 전 화면). 참여 후 방 안은 rooms/[roomId] = FE2 독서방 홈(S-13)
// ⚠️ 피그마에 이 화면 시안이 없어서, 독서방 목록 카드(지붕 카드)와 책 정보 화면 스타일을 따라 만들었습니다.
// ⚠️ 참여 후 들어가는 "독서방 홈(S-13)"은 FE2 담당이라, 지금은 참여 완료 안내까지만 처리합니다.
// 서버: GET /rooms/{id} (my_member_status 로 버튼 결정), POST /rooms/{id}/join, /verify-password, /waitlist
// 참여 버튼 분기:
// - 비공개방 → S-12 비밀번호 시트(통과하면 같은 비밀번호로 참여) / 정원 초과 → S-34 대기열 시트
// - 대기 중 → 대기 카드 + 대기 취소. 참여하기를 누르면 우선참여권(S-34-2)이 있을 때만 서버가 들여보내 줌
// - 강퇴된 방 → 참여 불가
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Screen } from "@/components/layout/Screen";
import { StateView } from "@/components/layout/StateView";
import { Button } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";
import { BookCover } from "@/features/books/BookCover";
import { deadlineText, periodText } from "@/features/rooms/format";
import { roomHomeHref } from "@/features/rooms/routes";
import { MemberAvatars } from "@/features/rooms/MemberAvatars";
import { PasswordSheet } from "@/features/rooms/PasswordSheet";
import { RoofCard } from "@/features/rooms/RoofCard";
import { WaitlistInfo } from "@/features/rooms/WaitlistInfo";
import { WaitlistSheet } from "@/features/rooms/WaitlistSheet";
import { useApi } from "@/hooks/useApi";
import { getRoomDetail, joinRoom, leaveWaitlist } from "@/services/api/rooms";
import { colors, radius, spacing, typography } from "@/theme";
import type { JoinState } from "@/types/models";
import { notify } from "@/utils/notify";

const joinButtonLabel: Record<JoinState, string> = {
  joinable: "참여하기",
  private: "비밀번호 입력하고 참여하기",
  full: "대기열에 등록하기",
  joined: "독서방으로 들어가기",
  waiting: "자리가 났다면 참여하기",
  kicked: "참여할 수 없는 독서방이에요",
};

export default function RoomDetail() {
  const router = useRouter();
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const [joining, setJoining] = useState(false);
  const [sheet, setSheet] = useState<"password" | "waitlist" | null>(null);
  const [waitPosition, setWaitPosition] = useState<number>();

  const detail = useApi(() => getRoomDetail(roomId), [roomId]);

  if (detail.loading && !detail.data) {
    return (
      <Screen edges={["bottom"]}>
        <StateView loading />
      </Screen>
    );
  }
  if (detail.error || !detail.data) {
    return (
      <Screen edges={["bottom"]}>
        <StateView errorMessage={detail.error?.message ?? "독서방을 불러오지 못했어요."} onRetry={detail.reload} />
      </Screen>
    );
  }

  const { room, book, joinState } = detail.data;
  const isFull = room.memberCount >= room.capacity;

  const join = async (password?: string) => {
    setJoining(true);
    const res = await joinRoom(room.id, { password });
    setJoining(false);
    if (!res.success) {
      if (joinState === "waiting" && res.error?.code === "ROOM_FULL") {
        notify("아직 자리가 나지 않았어요", "자리가 나면 알림으로 알려드릴게요.");
        return;
      }
      if (res.error?.code === "PASSWORD_REQUIRED" || res.error?.code === "WRONG_PASSWORD") {
        setSheet("password");
        return;
      }
      if (res.error?.code === "ROOM_FULL") {
        setSheet("waitlist");
        detail.reload();
        return;
      }
      notify("참여하지 못했어요", res.error?.message);
      detail.reload();
      return;
    }
    // 참여하면 방 안(독서방 홈)으로 이동합니다. 뒤로가기로 미리보기에 돌아오지 않도록 replace
    router.replace(roomHomeHref(room.id));
  };

  const handleJoin = () => {
    if (joinState === "private") setSheet("password");
    else if (joinState === "full") setSheet("waitlist");
    else if (joinState === "joinable" || joinState === "waiting") join();
    else if (joinState === "joined") router.replace(roomHomeHref(room.id));
  };

  const handleLeaveWaitlist = async () => {
    const res = await leaveWaitlist(room.id);
    if (!res.success) notify("대기를 취소하지 못했어요", res.error?.message);
    setWaitPosition(undefined);
    detail.reload();
  };

  return (
    <Screen
      edges={["bottom"]}
      footer={
        <Button
          size="large"
          loading={joining}
          disabled={joinState === "kicked"}
          onPress={handleJoin}
        >
          {joinButtonLabel[joinState]}
        </Button>
      }
    >
      <Text style={styles.caption}>
        {book.title} · {room.visibility === "public" ? "공개" : "비공개"} 독서방
      </Text>

      <RoofCard>
        <Text style={styles.name}>{room.name}</Text>
        <Text style={styles.meta}>
          {room.ownerNickname ? `방장 ${room.ownerNickname} · ` : ""}
          {room.memberCount}/{room.capacity}명
        </Text>
        <Text style={styles.intro}>{room.intro}</Text>
        <View style={styles.cardBottom}>
          <MemberAvatars count={room.memberCount} />
          {isFull ? (
            <Text style={styles.meta}>정원마감{room.waitingCount ? ` · 대기 ${room.waitingCount}명` : ""}</Text>
          ) : (
            <Text style={styles.deadline}>{deadlineText(room.endDate)}</Text>
          )}
        </View>
      </RoofCard>

      {joinState === "waiting" ? <WaitlistInfo position={waitPosition} onLeave={handleLeaveWaitlist} /> : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: "/books/[bookId]", params: { bookId: book.id } })}
        style={({ pressed }) => [styles.bookRow, pressed && styles.pressed]}
      >
        <BookCover book={book} size="small" />
        <View style={styles.bookInfo}>
          <Text style={styles.bookTitle} numberOfLines={1}>
            {book.title}
          </Text>
          <Text style={styles.meta}>
            {book.author}
            {book.totalChapters ? ` · ${book.totalChapters}장` : ""}
          </Text>
        </View>
        <Icon name="chevron-forward" size={18} color={colors.textSecondary} />
      </Pressable>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>기간</Text>
        <Text style={styles.body}>{periodText(room)}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>규칙</Text>
        {room.rules.length ? (
          room.rules.map((rule, index) => (
            <Text key={`${index}-${rule}`} style={styles.body}>
              {index + 1}. {rule}
            </Text>
          ))
        ) : room.rulesHidden ? (
          <Text style={styles.body}>비공개 독서방이라 참여하면 규칙을 볼 수 있어요.</Text>
        ) : (
          <Text style={styles.body}>정해진 규칙이 없어요.</Text>
        )}
      </View>

      <PasswordSheet
        roomId={room.id}
        visible={sheet === "password"}
        onClose={() => setSheet(null)}
        onVerified={(password) => {
          setSheet(null);
          join(password);
        }}
      />
      <WaitlistSheet
        room={room}
        visible={sheet === "waitlist"}
        onClose={() => setSheet(null)}
        onRegistered={(position) => {
          setSheet(null);
          setWaitPosition(position);
          detail.reload();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  caption: {
    ...typography.uiBaseSemiBold,
    color: colors.textPrimary,
  },
  name: {
    ...typography.uiTitleBold,
    fontSize: 20,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.uiSmallRegular,
    color: colors.textSecondary,
  },
  intro: {
    ...typography.uiBaseRegular,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  cardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.md,
  },
  deadline: {
    ...typography.uiSmallSemiBold,
    color: colors.textPrimary,
  },
  bookRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  bookInfo: {
    flex: 1,
    gap: spacing.xs,
  },
  bookTitle: {
    ...typography.uiBaseSemiBold,
    color: colors.textPrimary,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.uiHeadlineBold,
    fontSize: 15,
    color: colors.textPrimary,
  },
  body: {
    ...typography.uiBaseRegular,
    color: colors.textPrimary,
  },
});
