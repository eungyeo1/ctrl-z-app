import { Button } from "@/components/ui";
import { colors, typography } from "@/theme";
import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { RoomReportInbox, type RoomReport } from "./RoomReportInbox";
import { ServerRoomReportInbox } from "./ServerRoomReportInbox";
import { createRoomMembersApi, type RoomMember, type RoomMemberServer } from "./roomMembersApi";
import type { ReportResolution, RoomReportServer } from "./roomReportsApi";

export type ManagementPage = "owner" | "members" | "transfer";

type Member = RoomMember & { color: string };

const avatarColors = [colors.memoAvatarRose, colors.memberAvatarOlive, colors.memoAvatarBlue];
const sampleMembers: (Member & { activity: string })[] = [
  { id: 1, name: "채현", progress: "2장 · 32% · 읽는 중", activity: "2장 · 최근 활동 2시간 전", color: colors.memoAvatarRose },
  { id: 2, name: "은수", progress: "5장 · 85% · 읽는 중", activity: "5장 · 최근 활동 어제", color: colors.memberAvatarOlive },
  { id: 3, name: "지환", progress: "진행 기록 없음 · 쉬는 중", activity: "쉬는 중 · 최근 활동 4일 전", color: colors.memoAvatarBlue },
];

const sampleReports: RoomReport[] = [
  {
    id: "sample-memo-report",
    reason: "비방 · 혐오 표현",
    excerpt: "이 정도도 이해 못 하면 책을 왜 읽어요?",
    author: "지환",
    time: "오늘 14:20",
    status: "PENDING",
  },
  {
    id: "sample-escalated-report",
    reason: "스포일러 미표기",
    excerpt: "아직 읽지 않은 챕터의 결말이 공개된 메모예요.",
    author: "은수",
    time: "어제 16:10",
    status: "ESCALATED",
  },
];

const menu = [
  { title: "방 설정 수정", description: "이름 · 소개 · 정원 · 기간 · 규칙", icon: "edit" },
  { title: "멤버 관리", description: "참여자 목록 · 강퇴", icon: "member" },
  { title: "신고함", icon: "member" },
  { title: "방 삭제", description: "되돌릴 수 없어요", icon: "delete" },
] as const;

type Props = {
  roomTitle: string;
  page: ManagementPage;
  onPageChange: (page: ManagementPage) => void;
  reportServer?: RoomReportServer;
  memberServer?: RoomMemberServer;
  onOpenTransfer?: () => void;
};

export function RoomManagement({ roomTitle, page, onPageChange, reportServer, memberServer, onOpenTransfer }: Props) {
  const [members, setMembers] = useState(sampleMembers);
  const [kickTarget, setKickTarget] = useState<number>();
  const [selectedId, setSelectedId] = useState<number>();
  const [pendingId, setPendingId] = useState<number>();
  const [feedback, setFeedback] = useState("");
  const [inboxOpen, setInboxOpen] = useState(false);
  const [resolutions, setResolutions] = useState<Record<string, ReportResolution>>({});
  const pendingReports = sampleReports.filter(({ id }) => !resolutions[id]);
  const reportsConnection = memberServer ?? reportServer;
  const reportMenuDescription = reportsConnection ? "신고 목록 · 처리" : `접수된 신고 ${pendingReports.length}건`;
  const pendingMember = members.find((member) => member.id === pendingId);
  const selectedMember = members.find((member) => member.id === selectedId);

  function kick(member: Member) {
    if (kickTarget !== member.id) return;
    setMembers((current) => current.filter(({ id }) => id !== member.id));
    setKickTarget(undefined);
    if (pendingId === member.id) setPendingId(undefined);
    setFeedback(`${member.name} 님을 강퇴했어요.`);
  }

  function requestTransfer() {
    if (pendingId || !selectedMember) return;
    setPendingId(selectedMember.id);
    setFeedback(`${selectedMember.name} 님에게 방장 위임 요청을 보냈어요.`);
    onPageChange("members");
  }

  if (page === "owner") {
    return (
      <>
        <ScrollView key={page} contentContainerStyle={[styles.content, styles.ownerContent]}>
          <View style={styles.intro}>
            <View style={styles.crown}>
              <View style={styles.crownPoint} />
              <View style={styles.crownPoint} />
            </View>
            <Text style={styles.body}>{roomTitle}의 방장이에요.{"\n"}아래에서 방을 관리할 수 있어요.</Text>
          </View>
          <View style={styles.menu}>
            {menu.map((item, index) => (
              <Pressable
                accessibilityRole="button"
                key={item.title}
                onPress={() => {
                  if (item.title === "멤버 관리") {
                    setKickTarget(undefined);
                    setFeedback("");
                    onPageChange("members");
                  } else if (item.title === "신고함") {
                    setFeedback("");
                    setInboxOpen(true);
                  } else {
                    setFeedback(`${item.title} 화면은 아직 연결되지 않았어요.`);
                  }
                }}
                style={({ pressed }) => [styles.menuRow, index > 0 && styles.separator, pressed && styles.pressed]}
              >
                <MenuIcon kind={item.icon} />
                <View style={styles.copy}>
                  <Text style={[styles.menuTitle, item.icon === "delete" && styles.danger]}>{item.title}</Text>
                  <Text style={styles.meta}>{item.title === "신고함" ? reportMenuDescription : item.description}</Text>
                </View>
                <View style={styles.next} />
              </Pressable>
            ))}
          </View>
          {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
        </ScrollView>
        {inboxOpen && (reportsConnection ? (
          <ServerRoomReportInbox
            key={`${reportsConnection.roomId}:${memberServer?.memberId ?? ""}`}
            roomId={reportsConnection.roomId}
            request={reportsConnection.request}
            onClose={() => setInboxOpen(false)}
          />
        ) : (
          <RoomReportInbox
            reports={pendingReports}
            onClose={() => setInboxOpen(false)}
            onResolve={(id, resolution) => setResolutions((current) => ({ ...current, [id]: resolution }))}
          />
        ))}
      </>
    );
  }

  if (memberServer) {
    return (
      <ServerRoomMembers
        key={`${memberServer.roomId}:${memberServer.memberId}`}
        server={memberServer}
        onOpenTransfer={onOpenTransfer}
      />
    );
  }

  return (
    <ScrollView key={page} contentContainerStyle={styles.content}>
      {page === "transfer" ? (
        <>
          <Text style={styles.meta}>새 방장이 수락하면 나는 일반 참여자로 전환돼요.{"\n"}수락 전까지는 언제든 요청을 취소할 수 있어요.</Text>
          <View accessibilityRole="radiogroup" style={styles.candidates}>
            {members.map((member) => {
              const selected = member.id === selectedId;
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  key={member.id}
                  onPress={() => setSelectedId(member.id)}
                  style={[styles.candidate, selected && styles.selected]}
                >
                  <View style={styles.radio}>{selected && <View style={styles.radioDot} />}</View>
                  <MemberLabel member={member} description={member.activity} />
                </Pressable>
              );
            })}
          </View>
          <Button size="medium" disabled={!selectedMember || !!pendingId} onPress={requestTransfer}>위임 요청 보내기</Button>
        </>
      ) : (
        <>
          <Text style={styles.meta}>참여자 {members.length + 1}명 · 방장 본인은 강퇴 대상에서 제외돼요.</Text>
          {pendingMember ? (
            <View style={styles.pending}>
              <Text style={[styles.meta, styles.copy]}>{pendingMember.name} 님의 위임 수락을 기다리고 있어요.</Text>
              <Button size="small" variant="secondary" onPress={() => {
                setPendingId(undefined);
                setFeedback("방장 위임 요청을 취소했어요.");
              }}>요청 취소</Button>
            </View>
          ) : (
            <Button size="medium" disabled={members.length === 0} onPress={() => {
              setSelectedId(undefined);
              setKickTarget(undefined);
              setFeedback("");
              onPageChange("transfer");
            }}>방장 위임하기</Button>
          )}
          <MemberRows
            members={members}
            kickTarget={kickTarget}
            onSelect={(id) => {
              setFeedback("");
              setKickTarget(id);
            }}
            onKick={kick}
          />
          {members.length === 0 && <Text style={styles.meta}>관리할 참여자가 없어요.</Text>}
          {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
        </>
      )}
    </ScrollView>
  );
}

function ServerRoomMembers({ server, onOpenTransfer }: { server: RoomMemberServer; onOpenTransfer?: () => void }) {
  const { roomId, memberId, request } = server;
  const api = useMemo(() => createRoomMembersApi({ roomId, memberId, request }), [roomId, memberId, request]);
  const [roster, setRoster] = useState<Awaited<ReturnType<typeof api.list>>>();
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [revision, setRevision] = useState(0);
  const [kickTarget, setKickTarget] = useState<number>();
  const [kickError, setKickError] = useState("");
  const [kicking, setKicking] = useState(false);
  const [feedback, setFeedback] = useState("");
  const submitting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.list(signal).then((list) => {
      if (!signal.aborted) setRoster(list);
    }).catch((error: unknown) => {
      if (!signal.aborted) {
        setListError(error instanceof Error ? error.message : "참여자 목록을 불러오지 못했어요.");
      }
    }).finally(() => {
      if (!signal.aborted) setListLoading(false);
    });
    return () => controller.abort();
  }, [api, revision]);

  function reload() {
    setListLoading(true);
    setListError("");
    setRevision((current) => current + 1);
  }

  function selectKickTarget(id?: number) {
    setKickTarget(id);
    setKickError("");
    setFeedback("");
  }

  async function kick(member: Member) {
    if (submitting.current || listLoading || listError || kickTarget !== member.id) return;

    submitting.current = true;
    setKicking(true);
    setKickError("");
    try {
      await api.kick(member.id);
      setRoster((current) => {
        if (!current) return current;
        const remaining = current.members.filter(({ id }) => id !== member.id);
        return { total: current.total - (current.members.length - remaining.length), members: remaining };
      });
      setKickTarget(undefined);
      setFeedback(`${member.name} 님을 강퇴했어요.`);
      reload();
    } catch (error: unknown) {
      setKickError(error instanceof Error ? error.message : "참여자를 강퇴하지 못했어요.");
    } finally {
      submitting.current = false;
      setKicking(false);
    }
  }

  const members = roster?.members.map((member) => ({ ...member, color: avatarColors[member.id % avatarColors.length] })) ?? [];
  const disabled = listLoading || !!listError || kicking;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {roster && <Text style={styles.meta}>참여자 {roster.total}명 · 방장 본인은 강퇴 대상에서 제외돼요.</Text>}
      {onOpenTransfer && (
        <Button size="medium" disabled={disabled || members.length === 0} onPress={onOpenTransfer}>방장 위임하기</Button>
      )}
      {listLoading && <Text accessibilityLiveRegion="polite" style={styles.meta}>참여자 목록을 불러오는 중이에요.</Text>}
      {!!listError && (
        <>
          <Text accessibilityRole="alert" style={styles.error}>{listError}</Text>
          <Button size="small" variant="secondary" onPress={reload}>다시 시도</Button>
        </>
      )}
      <MemberRows
        members={members}
        kickTarget={kickTarget}
        kicking={kicking}
        disabled={disabled}
        error={kickError}
        onSelect={selectKickTarget}
        onKick={(member) => void kick(member)}
      />
      {roster && !listLoading && !listError && members.length === 0 && (
        <Text style={styles.meta}>관리할 참여자가 없어요.</Text>
      )}
      {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
    </ScrollView>
  );
}

type MemberRowsProps = {
  members: Member[];
  kickTarget?: number;
  kicking?: boolean;
  disabled?: boolean;
  error?: string;
  onSelect: (id?: number) => void;
  onKick: (member: Member) => void;
};

function MemberRows({ members, kickTarget, kicking, disabled, error, onSelect, onKick }: MemberRowsProps) {
  if (members.length === 0) return null;

  return (
    <View style={styles.list}>
      {members.map((member) => (
        <View key={member.id} style={styles.member}>
          <View style={styles.memberRow}>
            <MemberLabel member={member} description={member.progress} />
            <Button
              size="small"
              variant="secondary"
              disabled={disabled}
              accessibilityLabel={`${member.name} 강퇴`}
              onPress={() => onSelect(member.id)}
              style={styles.kickButton}
            >강퇴</Button>
          </View>
          {kickTarget === member.id && (
            <>
              <View style={styles.confirm}>
                <Text style={[styles.meta, styles.confirmCopy]}>정말 강퇴할까요?{"\n"}다시 초대하려면 새로 참여시켜야 해요.</Text>
                <View style={styles.actions}>
                  <Button size="small" variant="secondary" disabled={kicking} onPress={() => onSelect()}>취소</Button>
                  <Button
                    size="small"
                    loading={kicking}
                    disabled={disabled}
                    accessibilityLabel={`${member.name} 강퇴 확인`}
                    onPress={() => onKick(member)}
                  >강퇴</Button>
                </View>
              </View>
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            </>
          )}
        </View>
      ))}
    </View>
  );
}

function MemberLabel({ member, description }: { member: Member; description: string }) {
  return (
    <>
      <View style={[styles.avatar, { backgroundColor: member.color }]} />
      <View style={styles.copy}>
        <Text style={styles.body}>{member.name}</Text>
        <Text style={styles.meta}>{description}</Text>
      </View>
    </>
  );
}

function MenuIcon({ kind }: { kind: (typeof menu)[number]["icon"] }) {
  if (kind !== "member") {
    const source = kind === "edit"
      ? require("@/assets/images/room-border-color.png")
      : require("@/assets/images/room-delete.png");

    return (
      <Image
        accessible={false}
        source={source}
        contentFit="contain"
        tintColor={kind === "delete" ? colors.error : colors.textPrimary}
        style={styles.menuImage}
      />
    );
  }

  return (
    <View style={styles.icon}>
      <View style={styles.personHead} />
      <View style={styles.personBody} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 30, paddingTop: 22, paddingBottom: 32, gap: 18 },
  ownerContent: { paddingHorizontal: 38, gap: 28 },
  intro: { borderRadius: 29, backgroundColor: colors.textBackground, padding: 20, minHeight: 110, justifyContent: "center", gap: 12 },
  body: { ...typography.uiBaseRegular, color: colors.textPrimary },
  meta: { ...typography.uiSmallRegular, color: colors.textSecondary },
  error: { ...typography.uiSmallRegular, color: colors.error },
  crown: { width: 16, height: 8, borderWidth: 1.5, borderTopWidth: 0, borderColor: colors.textPrimary, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, flexDirection: "row" },
  crownPoint: { width: 6, height: 6, borderLeftWidth: 1.5, borderTopWidth: 1.5, borderColor: colors.textPrimary, transform: [{ rotate: "45deg" }] },
  menu: { borderRadius: 29, overflow: "hidden", backgroundColor: colors.textBackground },
  menuRow: { minHeight: 70, flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingHorizontal: 20, gap: 14 },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.textPrimary },
  menuTitle: { ...typography.uiBaseSemiBold, color: colors.textPrimary },
  danger: { color: colors.error },
  copy: { flex: 1, gap: 4 },
  next: { width: 8, height: 8, borderTopWidth: 2, borderRightWidth: 2, borderColor: colors.textPrimary, transform: [{ rotate: "45deg" }] },
  pressed: { opacity: 0.65 },
  icon: { width: 20, height: 22, alignItems: "center", justifyContent: "center" },
  menuImage: { width: 20, height: 22 },
  personHead: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: colors.textPrimary },
  personBody: { width: 16, height: 10, borderRadius: 8, borderWidth: 1.5, borderColor: colors.textPrimary },
  list: { gap: 24, marginTop: 12 },
  member: { gap: 12 },
  memberRow: { flexDirection: "row", alignItems: "center", minHeight: 58, gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  kickButton: { minWidth: 76 },
  confirm: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, padding: 12, borderRadius: 24, backgroundColor: colors.textBackground },
  confirmCopy: { flexGrow: 1, flexBasis: 120 },
  actions: { flexDirection: "row", gap: 6 },
  candidates: { gap: 22 },
  candidate: { minHeight: 85, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 27, borderColor: "transparent", borderWidth: 2, flexDirection: "row", alignItems: "center", gap: 12 },
  selected: { borderColor: colors.primary, backgroundColor: colors.textBackground, elevation: 3, shadowColor: colors.shadow, shadowOpacity: 0.22, shadowRadius: 3, shadowOffset: { width: 0, height: 3 } },
  radio: { width: 20, height: 20, borderWidth: 1.5, borderRadius: 10, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary },
  pending: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 22, padding: 12, backgroundColor: colors.textBackground },
  feedback: { ...typography.uiSmallSemiBold, alignSelf: "center", textAlign: "center", color: colors.onPrimary, backgroundColor: colors.primary, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16 },
});
