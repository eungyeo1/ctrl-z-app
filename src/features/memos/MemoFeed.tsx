import { Button, Dropdown, MemoCard, SpoilerMemoCard, type MemoCardContent } from "@/components/ui";
import { createMemoApi, type MemoRequest, type ServerMemo } from "@/features/memos/memoApi";
import { MemoAttachments } from "@/features/memos/MemoAttachments";
import { MemoComposer, type MemoDraft } from "@/features/memos/MemoComposer";
import {
  MemoSummaryCard, MemoSummaryText, ServerMemoCluster, type ClusterRetryState,
} from "@/features/memos/MemoCluster";
import { MemoReport, type MemoReportDraft } from "@/features/memos/MemoReport";
import { SummaryRetry, summaryCooldownMs, summaryRetryLimit } from "@/features/memos/SummaryRetry";
import type { PendingMemoPhoto } from "@/features/memos/memoPhotoUpload";
import { useMemoPages } from "@/features/memos/useMemoPages";
import { colors, typography } from "@/theme";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Memo = MemoCardContent & {
  id: number;
  owned?: boolean;
  chapter: number;
  related: MemoCardContent[];
  locked?: boolean;
  spoiler?: boolean;
  attachmentUri?: string;
  summary?: string;
  summaryRetryPreview?: boolean;
  clusterId?: number;
};

const initialMemos: Memo[] = [
  {
    id: 1,
    author: "지환",
    chapter: 1,
    location: "1장 《구출대》 · 78p",
    quote: "피를 마시는 새가 가장 오래 산다오. 하지만 그 새의 몸에서는 악취가 나지. 눈물을 마시는 새가 가장 빨리 죽소. 하지만 그 새는 가장 아름다운 노래를 부른다오.",
    body: "왜 왕이 ‘눈물을 마시는 새’여야만 하는지, 타인의 슬픔을 짊어지는 그 희생의 무게가 얼마나 무거운지 단번에 와닿아서 마음이 먹먹해지네요.",
    related: [
      { author: "서윤", location: "78p", quote: "눈물을 마시는 새가 가장 빨리 죽소. 하지만 그 새는 가장 아름다운 노래를 부른다오.", body: "타인의 슬픔을 마시고 아름다운 노래를 부르지만 결국 가장 먼저 죽게 된다는 비유가 뭉클했어요." },
      { author: "민경", location: "78p", body: "왕의 역할이 무엇인지 다시 생각하게 됐어요." },
      { author: "우재", location: "78p", body: "다른 새들과 비교하니 문장의 리듬과 마지막 구절이 더 오래 남아요." },
      { author: "지환", location: "78p", body: "타인의 슬픔을 짊어지는 희생의 무게가 와닿았어요." },
    ],
    summary: "네 사람 모두 ‘눈물을 마시는 새’가 가진 슬픔과 희생의 은유에 주목했어요. 우재는 문장의 시적인 리듬을, 서윤·지환·민경은 타인의 슬픔을 짊어진다는 비유의 여운을 이야기했어요.",
  },
  {
    id: 2,
    author: "채현",
    chapter: 4,
    location: "4장",
    body: "앞선 장의 이야기가 이 장면에서 이어지는 방식이 인상적이었어요.",
    related: [],
    locked: true,
  },
  {
    id: 3,
    author: "나",
    owned: true,
    chapter: 1,
    location: "1장 《구출대》",
    quote: "그 새는 가장 아름다운 노래를 부른다오.",
    body: "슬픔과 아름다움이 함께 담긴 문장이 기억에 남아요.",
    related: [],
  },
  {
    id: 4,
    author: "민경",
    chapter: 1,
    location: "1장 《구출대》 · 82p",
    body: "짧은 대화만으로 두 사람의 거리감이 느껴졌어요.",
    related: [
      { author: "민경", location: "82p", body: "말을 아끼는 두 사람이 서로를 대하는 태도가 인상적이었어요." },
      { author: "우재", location: "82p", body: "같은 장면에서 대답보다 침묵이 더 길게 남았어요." },
    ],
    summary: "두 독자는 짧은 대화와 침묵이 인물 사이의 거리감을 드러낸다고 보았어요.",
    summaryRetryPreview: true,
  },
];

const sortOptions = [
  { label: "인기순", value: "popular" },
  { label: "최신순", value: "latest" },
  { label: "챕터순", value: "chapter" },
];

const serverSortOptions = [
  { label: "최신순", value: "latest" },
  { label: "오래된순", value: "oldest" },
];

type MemoServer = { roomId: number; memberId: number; request: MemoRequest };

function fromServerMemo(memo: ServerMemo & { blurred: boolean }, memberId: number): Memo {
  const owned = memo.member_id === memberId;
  return {
    id: memo.memo_id,
    owned,
    author: owned ? "나" : "참여자",
    chapter: memo.chapter,
    location: memo.page == null ? `${memo.chapter}장` : `${memo.chapter}장 · ${memo.page}p`,
    body: memo.content ?? "",
    quote: memo.quote ?? undefined,
    spoiler: memo.is_spoiler,
    locked: memo.blurred,
    clusterId: memo.cluster_id != null && Number.isSafeInteger(memo.cluster_id) && memo.cluster_id > 0
      ? memo.cluster_id : undefined,
    related: [],
  };
}

export function RoomMemoFeed(props: MemoServer) {
  if (!Number.isSafeInteger(props.roomId) || props.roomId < 1 || !Number.isSafeInteger(props.memberId) || props.memberId < 1) {
    return <Text style={styles.body}>로그인과 독서방 참여 정보를 확인해 주세요.</Text>;
  }
  return <MemoFeed key={`${props.roomId}:${props.memberId}`} server={props} />;
}

const reportMenuWidth = 76;
const reportMenuHeight = 36;
const reportMenuMargin = 12;

type SummaryRetryState = {
  attempts: number;
  retryAt?: number;
  recovered?: boolean;
};

function MemoOptions({ author, onOpen, expanded }: {
  author: string;
  onOpen: (right: number, bottom: number) => void;
  expanded: boolean;
}) {
  const optionsButton = useRef<ComponentRef<typeof View>>(null);

  return (
    <Pressable
      ref={optionsButton}
      accessibilityRole="button"
      accessibilityLabel={`${author} 님의 메모 옵션`}
      accessibilityState={{ expanded }}
      onPress={() => optionsButton.current?.measureInWindow((x, y, width, height) => {
        onOpen(x + width, y + height);
      })}
      style={styles.reportButton}
    >
      <View style={styles.menuDot} />
      <View style={styles.menuDot} />
      <View style={styles.menuDot} />
    </Pressable>
  );
}

export function MemoFeed({ server }: { server?: MemoServer }) {
  const { bottom } = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [memos, setMemos] = useState(initialMemos);
  const [sort, setSort] = useState(server ? "latest" : "popular");
  const [revealed, setRevealed] = useState<number[]>([]);
  const [detail, setDetail] = useState<Memo | null>(null);
  const [revealTarget, setRevealTarget] = useState<Memo | null>(null);
  const [writing, setWriting] = useState(false);
  const [editing, setEditing] = useState<Memo>();
  const [deleting, setDeleting] = useState<Memo>();
  const [reportTarget, setReportTarget] = useState<string>();
  const [reportMenu, setReportMenu] = useState<{
    target: string; right: number; bottom: number; ownedMemo?: Memo; attachmentMemoId?: number;
  }>();
  const [attachmentTarget, setAttachmentTarget] = useState<number>();
  const [savedAttachments, setSavedAttachments] = useState<{
    memoId: number; pending: PendingMemoPhoto[]; error: string;
  }>();
  const [attachmentsBusy, setAttachmentsBusy] = useState(false);
  const [reports, setReports] = useState<Record<string, MemoReportDraft>>({});
  const [summaryRetries, setSummaryRetries] = useState<Record<number, SummaryRetryState>>({});
  const [clusterRetries, setClusterRetries] = useState<Record<number, ClusterRetryState>>({});
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [feedNotice, setFeedNotice] = useState("");
  const pendingAction = useRef(false);
  const pendingAttachment = useRef(false);
  const request = server?.request;
  const roomId = server?.roomId;
  const api = useMemo(() => request && roomId ? createMemoApi(request, roomId) : undefined, [request, roomId]);
  const page = useMemoPages(api, sort === "oldest" ? "oldest" : "latest", server?.memberId);
  const detailRetry = detail ? summaryRetries[detail.id] : undefined;
  const activeClusterId = detail?.clusterId;
  const menuCanReport = !!reportMenu && !reportMenu.ownedMemo && !reports[reportMenu.target];
  const menuCanViewAttachments = reportMenu?.attachmentMemoId !== undefined;
  const menuRows = reportMenu?.ownedMemo ? 2 : Number(menuCanReport) + Number(menuCanViewAttachments);
  const menuWidth = menuCanViewAttachments ? 118 : reportMenuWidth;
  const feedScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const sortedMemos = server
    ? page.memos.filter((memo) => !memo.is_hidden).map((memo) => fromServerMemo(memo, server.memberId))
    : [...memos].sort((a, b) => {
    if (sort === "latest") return b.id - a.id;
    if (sort === "chapter") return a.chapter - b.chapter || a.id - b.id;
    return b.related.length - a.related.length || b.id - a.id;
  });

  function closeModal() {
    if (pendingAction.current) return;
    setActionError("");
    setRevealTarget(null);
  }

  async function submit<T>(action: () => Promise<T>, onSuccess: (result: T) => void) {
    if (pendingAction.current || pendingAttachment.current) return;
    pendingAction.current = true;
    setSubmitting(true);
    setActionError("");
    try {
      const result = await action();
      onSuccess(result);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "요청을 처리하지 못했어요.");
    } finally {
      pendingAction.current = false;
      setSubmitting(false);
    }
  }

  function trackAttachmentBusy(value: boolean) {
    pendingAttachment.current = value;
    setAttachmentsBusy(value);
  }

  function retrySummary(memoId: number) {
    const now = Date.now();
    setSummaryRetries((current) => {
      const previous = current[memoId];
      if (previous?.recovered || (previous?.retryAt && now < previous.retryAt)) return current;

      // 실패 상태 확인용 목업은 3회 실패 후 쿨다운을 거쳐 요약을 반환합니다.
      if (previous?.retryAt) return { ...current, [memoId]: { attempts: 0, recovered: true } };

      const attempts = (previous?.attempts ?? 0) + 1;
      return {
        ...current,
        [memoId]: {
          attempts,
          retryAt: attempts === summaryRetryLimit ? now + summaryCooldownMs : undefined,
        },
      };
    });
  }

  function saveDraft(draft: MemoDraft) {
    if (api) {
      void submit(async () => {
        const { memo_id } = await api.create(draft);
        if (!draft.attachmentPhotos?.length) return;
        const result = await api.uploadAttachments(memo_id, draft.attachmentPhotos);
        if (result.error) {
          return {
            memoId: memo_id,
            pending: result.pending,
            error: `남은 사진을 다시 첨부해 주세요. ${result.error}`,
          };
        }
      }, (recovery) => {
        if (recovery) setSavedAttachments(recovery);
        else setWriting(false);
        setSort("latest");
        page.reload();
        feedScroll.current?.scrollTo({ y: 0, animated: false });
      });
      return;
    }
    setMemos((current) => [
      { ...draft, id: Math.max(0, ...current.map((memo) => memo.id)) + 1, author: "나", owned: true, related: [] },
      ...current,
    ]);
    setSort("latest");
    setWriting(false);
    feedScroll.current?.scrollTo({ y: 0, animated: false });
  }

  function saveReport(draft: MemoReportDraft) {
    if (reportTarget === undefined) return;
    if (api) {
      const memoId = Number(reportTarget.slice("memo:".length));
      if (!reportTarget.startsWith("memo:") || !Number.isSafeInteger(memoId) || memoId < 1) return;
      void submit(() => api.report(memoId, draft), () => {
        setReports((current) => ({ ...current, [reportTarget]: draft }));
        setReportTarget(undefined);
      });
      return;
    }
    setReports((current) => ({ ...current, [reportTarget]: draft }));
    setReportTarget(undefined);
  }

  function saveEdit(draft: MemoDraft) {
    if (!editing?.owned) return;
    if (api) {
      const { id, body, spoiler } = editing;
      const fields = {
        content: draft.body !== body ? draft.body : undefined,
        is_spoiler: draft.spoiler !== !!spoiler ? draft.spoiler : undefined,
      };
      if (fields.content === undefined && fields.is_spoiler === undefined) {
        setEditing(undefined);
        return;
      }
      void submit(() => api.update(id, fields), () => {
        setEditing(undefined);
        setDetail(null);
        page.reload();
      });
      return;
    }
    setMemos((current) => current.map((memo) =>
      memo.owned && memo.id === editing.id ? { ...memo, ...draft } : memo,
    ));
    setEditing(undefined);
  }

  function deleteMemo() {
    if (!deleting?.owned) return;
    if (api) {
      const { id } = deleting;
      void submit(() => api.remove(id), () => {
        setDeleting(undefined);
        setDetail(null);
        page.reload();
      });
      return;
    }
    setMemos((current) => current.filter((memo) => !memo.owned || memo.id !== deleting.id));
    setDeleting(undefined);
  }

  function memoActions(target: string, author: string, memo?: Memo) {
    const ownedMemo = memo?.owned ? memo : undefined;
    const reported = !ownedMemo && !!reports[target];
    const attachmentMemoId = api && !ownedMemo ? memo?.id : undefined;
    return {
      notice: reported ? (
        <Text accessibilityLiveRegion="polite" style={styles.location}>{api ? "신고를 접수했어요." : "신고가 이 화면에 임시 저장됐어요."}</Text>
      ) : undefined,
      headerAction: (!reported || attachmentMemoId !== undefined) && (
        <MemoOptions
          author={author}
          expanded={reportMenu?.target === target}
          onOpen={(right, bottom) => setReportMenu({ target, right, bottom, ownedMemo, attachmentMemoId })}
        />
      ),
    };
  }

  function showReveal(memo: Memo) {
    setFeedNotice("");
    setActionError("");
    if (!api) {
      setRevealTarget(memo);
      return;
    }
    if (pendingAction.current) return;
    pendingAction.current = true;
    void api.checkReveal(memo.id).then(
      (blurred) => {
        if (blurred) setRevealTarget(memo);
        else setRevealed((ids) => [...ids, memo.id]);
      },
      (error: unknown) => setFeedNotice(error instanceof Error ? error.message : "열람 상태를 확인하지 못했어요."),
    ).finally(() => { pendingAction.current = false; });
  }

  function confirmReveal(memo: Memo) {
    function reveal() {
      setRevealed((ids) => [...ids, memo.id]);
      setRevealTarget(null);
    }
    if (api) void submit(() => api.reveal(memo.id), reveal);
    else reveal();
  }

  return (
    <View style={styles.feed}>
      <ScrollView
        ref={feedScroll}
        contentContainerStyle={styles.scroll}
        style={detail ? styles.hidden : undefined}
      >
        <View style={styles.heading}>
          <Text style={styles.title}>메모 피드</Text>
          <Dropdown
            options={server ? serverSortOptions : sortOptions}
            value={sort}
            onValueChange={(value) => {
              if (value === sort) return;
              setSort(value);
              if (api) page.reload();
            }}
            shadowPosition="none"
            style={styles.sort}
            containerStyle={styles.sortContainer}
          />
        </View>
        {!!feedNotice && <Text accessibilityRole="alert" style={styles.body}>{feedNotice}</Text>}
        {server && !api && <Text style={styles.body}>독서방 정보를 확인해 주세요.</Text>}
        {sortedMemos.map((memo) =>
          memo.locked && !revealed.includes(memo.id) ? (
            <SpoilerMemoCard key={memo.id} chapter={memo.chapter} onReveal={() => showReveal(memo)} />
          ) : (
            <MemoCard
              key={memo.id}
              memo={memo}
              avatarColor={memo.id === 1 ? colors.memoAvatarBlue : colors.memoAvatarSand}
              spoiler={memo.spoiler}
              stacked={memo.clusterId !== undefined || memo.related.length > 0}
              {...memoActions(`memo:${memo.id}`, memo.author, memo)}
              footer={(memo.clusterId !== undefined || memo.related.length > 0) && (
                  <Pressable accessibilityRole="button" style={styles.related} onPress={() => {
                    setFeedNotice("");
                    setDetail(memo);
                  }}>
                    <View style={styles.relatedAvatars}>
                      <View style={[styles.avatar, styles.roseAvatar]} />
                      <View style={[styles.avatar, styles.sandAvatar, styles.overlap]} />
                    </View>
                    <Text style={styles.relatedText}>
                      같은 장면에 대한 생각{memo.related.length > 0 ? ` ${memo.related.length}개` : ""}
                    </Text>
                    <View style={styles.chevron} />
                  </Pressable>
              )}
            />
          ),
        )}
        {api && page.loading && <ActivityIndicator accessibilityLabel="메모 불러오는 중" color={colors.primary} />}
        {api && page.error && (
          <View style={styles.deleteActions}>
            <Text accessibilityRole="alert" style={styles.body}>{page.error}</Text>
            <Button variant="secondary" onPress={page.cursor === undefined ? page.reload : page.loadMore}>다시 시도</Button>
          </View>
        )}
        {api && !page.loading && !page.error && sortedMemos.length === 0 && (
          <Text style={styles.location}>표시할 메모가 없어요.</Text>
        )}
        {api && !page.loading && !page.error && page.cursor !== undefined && (
          <Button variant="secondary" onPress={page.loadMore}>메모 더 보기</Button>
        )}
      </ScrollView>
      {detail && (
        <ScrollView contentContainerStyle={[styles.scroll, styles.clusterScroll]}>
          <View style={styles.heading}>
            <Text style={styles.title}>메모 피드</Text>
            <Pressable accessibilityRole="button" onPress={() => {
              setFeedNotice("");
              setDetail(null);
            }} style={styles.backToFeed}>
              <Text style={styles.actionText}>목록으로</Text>
            </Pressable>
          </View>
          {!!feedNotice && <Text accessibilityRole="alert" style={styles.body}>{feedNotice}</Text>}
          {api && server && activeClusterId !== undefined ? (
            <ServerMemoCluster
              key={activeClusterId}
              api={api}
              clusterId={activeClusterId}
              memberId={server.memberId}
              location={detail.location}
              revealed={revealed}
              retryState={clusterRetries[activeClusterId]}
              onRetryState={(state) => setClusterRetries((current) => ({ ...current, [activeClusterId]: state }))}
              renderMemo={(row, index) => {
                const memo = fromServerMemo(row, server.memberId);
                if (memo.locked && !revealed.includes(memo.id)) {
                  return <SpoilerMemoCard key={memo.id} chapter={memo.chapter} onReveal={() => showReveal(memo)} />;
                }
                return (
                  <MemoCard
                    key={memo.id}
                    memo={memo}
                    spoiler={memo.spoiler}
                    avatarColor={index === 0 ? colors.memoAvatarRose : colors.memoAvatarSand}
                    {...memoActions(`memo:${memo.id}`, memo.author, memo)}
                  />
                );
              }}
            />
          ) : (
            <>
              <Text style={styles.location}>{detail.location} 근처 · 생각 {detail.related.length}개</Text>
              {detail.summary && (
                <MemoSummaryCard>
                  {detail.summaryRetryPreview && !detailRetry?.recovered ? (
                    <SummaryRetry
                      key={detailRetry?.retryAt ?? detail.id}
                      attempts={detailRetry?.attempts ?? 0}
                      retryAt={detailRetry?.retryAt}
                      onRetry={() => retrySummary(detail.id)}
                    />
                  ) : <MemoSummaryText text={detail.summary} count={detail.related.length} />}
                </MemoSummaryCard>
              )}
              <Text style={styles.location}>모아진 생각 {detail.related.length}개</Text>
              {detail.related.map((memo, index) => {
                const target = `cluster:${detail.id}:${index}`;
                return (
                  <MemoCard
                    key={target}
                    memo={memo}
                    avatarColor={index === 0 ? colors.memoAvatarRose : colors.memoAvatarSand}
                    {...memoActions(target, memo.author)}
                  />
                );
              })}
            </>
          )}
        </ScrollView>
      )}
      {!detail && (!server || api) && <Pressable
        accessibilityRole="button"
        accessibilityLabel="메모 작성"
        onPress={() => {
          setActionError("");
          setWriting(true);
        }}
        style={[styles.add, { bottom: Math.max(12, 32 - bottom) }]}
      >
        <View style={styles.plusHorizontal} />
        <View style={styles.plusVertical} />
      </Pressable>}
      {writing && (
        <MemoComposer
          serverMode={!!api}
          recognizeQuote={api?.recognizeQuote}
          saving={submitting}
          saveError={actionError}
          attachmentsBusy={attachmentsBusy}
          savedAttachmentEditor={api && savedAttachments && (
            <MemoAttachments
              key={savedAttachments.memoId}
              api={api}
              memoId={savedAttachments.memoId}
              editable
              initialPhotos={savedAttachments.pending}
              initialError={savedAttachments.error}
              onBusyChange={trackAttachmentBusy}
            />
          )}
          onClose={() => {
            setSavedAttachments(undefined);
            setWriting(false);
          }}
          onSave={saveDraft}
        />
      )}
      <Modal
        transparent
        statusBarTranslucent
        visible={!!(reportMenu || reportTarget || editing || deleting || attachmentTarget)}
        onRequestClose={() => {
          if (pendingAction.current || pendingAttachment.current) return;
          setActionError("");
          setReportMenu(undefined);
          setReportTarget(undefined);
          setEditing(undefined);
          setDeleting(undefined);
          setAttachmentTarget(undefined);
        }}
      >
        {reportMenu ? (
          <View style={styles.feed}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="메모 옵션 닫기"
              style={StyleSheet.absoluteFill}
              onPress={() => setReportMenu(undefined)}
            />
            <View
              style={[styles.reportMenu, {
                width: menuWidth,
                left: Math.max(reportMenuMargin, Math.min(reportMenu.right, windowWidth - reportMenuMargin) - menuWidth),
                top: Math.max(0, Math.min(reportMenu.bottom, windowHeight - reportMenuHeight * menuRows - reportMenuMargin)),
              }]}
            >
              {reportMenu.ownedMemo ? (
                <>
                  <Pressable accessibilityRole="button" style={styles.menuAction} onPress={() => {
                    setActionError("");
                    setEditing(reportMenu.ownedMemo);
                    setReportMenu(undefined);
                  }}>
                    <Text style={styles.editMenuLabel}>수정하기</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" style={[styles.menuAction, styles.menuDivider]} onPress={() => {
                    setActionError("");
                    setDeleting(reportMenu.ownedMemo);
                    setReportMenu(undefined);
                  }}>
                    <Text style={styles.reportMenuLabel}>삭제하기</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  {menuCanViewAttachments && <Pressable accessibilityRole="button" style={styles.menuAction} onPress={() => {
                    if (reportMenu.attachmentMemoId === undefined) return;
                    setAttachmentTarget(reportMenu.attachmentMemoId);
                    setReportMenu(undefined);
                  }}>
                    <Text style={styles.editMenuLabel}>독서 흔적 보기</Text>
                  </Pressable>}
                  {menuCanReport && <Pressable accessibilityRole="button" style={[styles.menuAction, menuCanViewAttachments && styles.menuDivider]} onPress={() => {
                    setActionError("");
                    setReportTarget(reportMenu.target);
                    setReportMenu(undefined);
                  }}>
                    <Text style={styles.reportMenuLabel}>신고하기</Text>
                  </Pressable>}
                </>
              )}
            </View>
          </View>
        ) : editing ? (
          <MemoComposer
            embedded
            initialDraft={editing}
            serverMode={!!api}
            saving={submitting}
            saveError={actionError}
            attachmentsBusy={attachmentsBusy}
            attachmentEditor={api && editing.owned && (
              <MemoAttachments
                key={editing.id}
                api={api}
                memoId={editing.id}
                editable
                disabled={submitting}
                onBusyChange={trackAttachmentBusy}
              />
            )}
            onClose={() => setEditing(undefined)}
            onSave={saveEdit}
          />
        ) : attachmentTarget !== undefined && api ? (
          <View style={styles.modalBackdrop}>
            <View style={[styles.modal, styles.attachmentModal]}>
              <ScrollView>
                <MemoAttachments
                  key={attachmentTarget}
                  api={api}
                  memoId={attachmentTarget}
                  editable={false}
                />
              </ScrollView>
              <Button variant="secondary" onPress={() => setAttachmentTarget(undefined)}>닫기</Button>
            </View>
          </View>
        ) : deleting ? (
          <View style={styles.modalBackdrop}>
            <View style={styles.modal}>
              <Text style={styles.title}>메모를 삭제할까요?</Text>
              <Text style={styles.body}>삭제한 메모는 되돌릴 수 없어요.</Text>
              {!!actionError && <Text accessibilityRole="alert" style={styles.body}>{actionError}</Text>}
              <View style={styles.deleteActions}>
                <Pressable accessibilityRole="button" disabled={submitting} style={styles.modalButton} onPress={deleteMemo}>
                  <Text style={styles.reportMenuLabel}>삭제하기</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={submitting} style={styles.modalButton} onPress={() => setDeleting(undefined)}>
                  <Text style={styles.actionText}>취소</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : reportTarget !== undefined && (
          <MemoReport submitting={submitting} error={actionError} onClose={() => {
            if (!pendingAction.current) setReportTarget(undefined);
          }} onSubmit={saveReport} />
        )}
      </Modal>
      <Modal
        transparent
        animationType="fade"
        visible={revealTarget !== null}
        onRequestClose={closeModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            {revealTarget && (
              <>
                <Text style={styles.title}>스포일러 주의</Text>
                <Text style={styles.body}>아직 읽지 않은 {revealTarget.chapter}장 내용을 볼까요?</Text>
                {!!actionError && <Text accessibilityRole="alert" style={styles.body}>{actionError}</Text>}
                <Pressable
                  accessibilityRole="button"
                  disabled={submitting}
                  onPress={() => confirmReveal(revealTarget)}
                  style={styles.modalButton}
                >
                  <Text style={styles.actionText}>그래도 보기</Text>
                </Pressable>
              </>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={closeModal}
              style={styles.modalButton}
            >
              <Text style={styles.actionText}>취소</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  feed: { flex: 1 },
  scroll: { paddingHorizontal: 30, paddingTop: 17, paddingBottom: 88, gap: 34 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { ...typography.baseBold, color: colors.textPrimary },
  sortContainer: { width: 92 },
  sort: { minHeight: 32, paddingHorizontal: 12, backgroundColor: colors.disabled },
  reportButton: { width: 44, minHeight: 44, marginRight: -10, alignItems: "center", justifyContent: "center", gap: 3 },
  menuDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.textPrimary },
  reportMenu: {
    position: "absolute",
    backgroundColor: colors.background, borderRadius: 6,
    borderWidth: 1, borderColor: colors.border,
  },
  menuAction: { minHeight: reportMenuHeight, alignItems: "center", justifyContent: "center" },
  menuDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  editMenuLabel: { ...typography.uiSmallSemiBold, color: colors.textPrimary },
  reportMenuLabel: { ...typography.uiSmallSemiBold, color: colors.error },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.memoAvatarBlue },
  location: { ...typography.xsmallRegular, color: colors.textSecondary },
  body: { ...typography.uiBaseRegular, color: colors.textPrimary },
  related: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: 10 },
  relatedAvatars: { flexDirection: "row" },
  roseAvatar: { backgroundColor: colors.memoAvatarRose },
  sandAvatar: { backgroundColor: colors.memoAvatarSand },
  overlap: { marginLeft: -10 },
  relatedText: { ...typography.uiSmallSemiBold, flex: 1, color: colors.primary },
  chevron: {
    width: 8, height: 8, borderRightWidth: 2, borderTopWidth: 2,
    borderColor: colors.textPrimary, transform: [{ rotate: "45deg" }],
  },
  actionText: { ...typography.uiBaseSemiBold, color: colors.textPrimary },
  add: {
    position: "absolute", right: 38, width: 64, height: 64, borderRadius: 32,
    backgroundColor: colors.primary, alignItems: "center", justifyContent: "center",
  },
  plusHorizontal: { position: "absolute", width: 23, height: 2, borderRadius: 1, backgroundColor: colors.surface },
  plusVertical: { width: 2, height: 23, borderRadius: 1, backgroundColor: colors.surface },
  modalBackdrop: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "rgba(26,26,26,0.4)" },
  modal: { gap: 12, padding: 22, borderRadius: 24, backgroundColor: colors.background },
  attachmentModal: { maxHeight: "85%" },
  deleteActions: { marginTop: 8, gap: 6 },
  modalButton: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: colors.textBackground },
  hidden: { display: "none" },
  clusterScroll: { gap: 20 },
  backToFeed: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
});
