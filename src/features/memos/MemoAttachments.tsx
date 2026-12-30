import { Button } from "@/components/ui";
import { MemoPhotoPicker, addMemoPhoto } from "@/features/memos/MemoPhotoPicker";
import { MemoApiError, type MemoAttachment, type createMemoApi } from "@/features/memos/memoApi";
import type { PendingMemoPhoto } from "@/features/memos/memoPhotoUpload";
import { colors, typography } from "@/theme";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

type MemoApi = ReturnType<typeof createMemoApi>;
type Props = {
  api: MemoApi;
  memoId: number;
  editable: boolean;
  disabled?: boolean;
  initialPhotos?: PendingMemoPhoto[];
  initialError?: string;
  onBusyChange?: (busy: boolean) => void;
};

type ListState =
  | { status: "loading" | "locked" }
  | { status: "ready"; items: MemoAttachment[] }
  | { status: "error"; message: string };

export function MemoAttachments({ api, memoId, editable, disabled, initialPhotos, initialError, onBusyChange }: Props) {
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [revision, setRevision] = useState(0);
  const [photos, setPhotos] = useState(initialPhotos ?? []);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number>();
  const [error, setError] = useState(initialError ?? "");
  const active = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        if (!editable && await api.checkReveal(memoId, signal)) {
          if (!signal.aborted) setState({ status: "locked" });
          return;
        }
        if (signal.aborted) return;
        const items = await api.listAttachments(memoId, signal);
        if (!signal.aborted) setState({ status: "ready", items });
      } catch (error: unknown) {
        if (!signal.aborted) {
          setState({ status: "error", message: error instanceof Error ? error.message : "첨부 사진을 불러오지 못했어요." });
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [api, editable, memoId, revision]);

  async function mutate(action: () => Promise<void>) {
    if (active.current || !editable || disabled || picking) return;

    active.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      await action();
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "첨부 사진을 변경하지 못했어요.");
    } finally {
      active.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  function upload() {
    if (photos.length === 0) return;
    void mutate(async () => {
      const result = await api.uploadAttachments(memoId, photos);
      setState((current) => current.status === "ready"
        ? { status: "ready", items: [...current.items, ...result.uploaded] }
        : current);
      if (state.status !== "ready" && result.uploaded.length > 0) {
        setState({ status: "loading" });
        setRevision((value) => value + 1);
      }
      setPhotos(result.pending);
      if (result.error) setError(result.error);
    });
  }

  function remove(attachmentId: number) {
    if (deleteTarget !== attachmentId) return;
    void mutate(async () => {
      try {
        await api.deleteAttachment(attachmentId);
      } catch (error: unknown) {
        if (!(error instanceof MemoApiError && error.code === "ATTACHMENT_NOT_FOUND")) throw error;
      }
      setState((current) => current.status === "ready"
        ? { status: "ready", items: current.items.filter((item) => item.attachment_id !== attachmentId) }
        : current);
      setDeleteTarget(undefined);
    });
  }

  const blocked = disabled || busy || picking;
  return (
    <View style={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>독서 흔적 사진</Text>
      {state.status === "loading" && <ActivityIndicator accessibilityLabel="첨부 사진 불러오는 중" color={colors.primary} />}
      {state.status === "error" && (
        <>
          <Text accessibilityRole="alert" style={styles.error}>{state.message}</Text>
          <Button variant="secondary" size="small" disabled={disabled} onPress={() => {
            setState({ status: "loading" });
            setRevision((value) => value + 1);
          }}>다시 시도</Button>
        </>
      )}
      {state.status === "locked" && <Text style={styles.meta}>메모의 스포일러를 열람한 뒤 사진을 볼 수 있어요.</Text>}
      {state.status === "ready" && (
        <>
          {state.items.length === 0 && <Text style={styles.meta}>첨부된 사진이 없어요.</Text>}
          {state.items.map((item, index) => {
            const label = `독서 흔적 사진 ${index + 1}`;
            return (
              <View key={item.attachment_id} style={styles.item}>
                <View style={styles.row}>
                  <Image
                    source={{ uri: item.url }}
                    style={editable ? styles.thumbnail : styles.photo}
                    contentFit="contain"
                    accessibilityLabel={label}
                  />
                  {editable && <Button
                    size="small"
                    variant="tertiary"
                    disabled={blocked}
                    accessibilityLabel={`${label} 삭제`}
                    onPress={() => {
                      setDeleteTarget(item.attachment_id);
                      setError("");
                    }}
                  >삭제</Button>}
                </View>
                {deleteTarget === item.attachment_id && (
                  <View style={styles.confirm}>
                    <Text style={styles.meta}>이 사진을 삭제할까요?</Text>
                    <View style={styles.row}>
                      <Button size="small" variant="secondary" disabled={blocked} onPress={() => setDeleteTarget(undefined)}>취소</Button>
                      <Button size="small" disabled={blocked} loading={busy} onPress={() => remove(item.attachment_id)}>삭제 확인</Button>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </>
      )}
      {editable && (
        <>
          <MemoPhotoPicker
            photos={photos}
            disabled={blocked || deleteTarget !== undefined}
            onAdd={(photo) => setPhotos((current) => addMemoPhoto(current, photo))}
            onRemove={(key) => setPhotos((current) => current.filter((photo) => photo.key !== key))}
            onPickingChange={(value) => {
              setPicking(value);
              onBusyChange?.(value);
            }}
          />
          {photos.length > 0 && (
            <Button
              size="small"
              disabled={blocked || state.status === "loading" || deleteTarget !== undefined}
              loading={busy && deleteTarget === undefined}
              onPress={upload}
            >선택한 사진 첨부하기</Button>
          )}
        </>
      )}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12 },
  title: { ...typography.uiBaseSemiBold, color: colors.textPrimary },
  meta: { ...typography.uiSmallRegular, color: colors.textSecondary },
  error: { ...typography.uiSmallRegular, color: colors.error },
  item: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  confirm: { padding: 12, gap: 8, borderRadius: 16, backgroundColor: colors.textBackground },
  thumbnail: { width: 62, height: 62, borderRadius: 10, backgroundColor: colors.textBackground },
  photo: { width: "100%", aspectRatio: 1, borderRadius: 18, backgroundColor: colors.textBackground },
});
