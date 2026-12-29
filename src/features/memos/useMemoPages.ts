import { useEffect, useRef, useState } from "react";
import { createMemoApi, type MemoSort, type ServerMemo } from "./memoApi";

type MemoApi = ReturnType<typeof createMemoApi>;
type FeedMemo = ServerMemo & { blurred: boolean };
type PageState = {
  memos: FeedMemo[];
  cursor?: number;
  loading: boolean;
  error?: string;
};

async function loadPage(api: MemoApi, sort: MemoSort, memberId: number | undefined, cursor: number | undefined, signal: AbortSignal) {
  const page = await api.list(sort, cursor, signal);
  const memos = await Promise.all(page.memos.map(async (memo) => {
    const blurred = memo.is_spoiler && !memo.is_hidden && memo.member_id !== memberId
      ? await api.checkReveal(memo.memo_id, signal).catch(() => true)
      : false;
    return { ...memo, blurred };
  }));
  return { memos, cursor: page.next_cursor ?? undefined };
}

export function useMemoPages(api: MemoApi | undefined, sort: MemoSort, memberId?: number) {
  const [page, setPage] = useState<PageState>({ memos: [], loading: true });
  const [version, setVersion] = useState(0);
  const active = useRef<AbortController | null>(null);
  const loadingMore = useRef(false);

  function reload() {
    active.current?.abort();
    setPage({ memos: [], loading: true });
    setVersion((value) => value + 1);
  }

  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    active.current = controller;
    loadingMore.current = false;

    void loadPage(api, sort, memberId, undefined, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setPage({ ...data, loading: false });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setPage({ memos: [], loading: false, error: error instanceof Error ? error.message : "메모 목록을 불러오지 못했어요." });
        }
      },
    );

    return () => controller.abort();
  }, [api, sort, memberId, version]);

  async function loadMore() {
    const controller = active.current;
    if (!api || !controller || controller.signal.aborted || page.cursor === undefined || loadingMore.current) return;
    loadingMore.current = true;
    setPage((current) => ({ ...current, loading: true, error: undefined }));
    try {
      const data = await loadPage(api, sort, memberId, page.cursor, controller.signal);
      if (controller.signal.aborted) return;
      setPage((current) => {
        const seen = new Set(current.memos.map((memo) => memo.memo_id));
        return {
          memos: [...current.memos, ...data.memos.filter(({ memo_id }) => !seen.has(memo_id))],
          cursor: data.cursor,
          loading: false,
        };
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        setPage((current) => ({ ...current, loading: false, error: error instanceof Error ? error.message : "다음 메모를 불러오지 못했어요." }));
      }
    } finally {
      if (!controller.signal.aborted) loadingMore.current = false;
    }
  }

  return { ...page, reload, loadMore };
}
