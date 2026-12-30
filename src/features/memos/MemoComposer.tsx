import { Button, Dropdown } from "@/components/ui";
import { addMemoPhoto, MemoPhotoPicker, prepareMemoPhoto } from "@/features/memos/MemoPhotoPicker";
import { QuoteSelection, type QuotePhoto, type RecognizeQuote } from "@/features/memos/QuoteSelection";
import type { PendingMemoPhoto } from "@/features/memos/memoPhotoUpload";
import { colors, typography } from "@/theme";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

const chapters = [
  { value: "1", label: "1장 《구출대》" },
  { value: "2", label: "2장" },
  { value: "3", label: "3장" },
  { value: "4", label: "4장" },
];
const bodyLimit = 500;

export type MemoDraft = {
  chapter: number;
  location: string;
  quote: string;
  body: string;
  spoiler: boolean;
  attachmentUri?: string;
  attachmentPhotos?: PendingMemoPhoto[];
};

type Props = {
  onClose: () => void;
  onSave: (draft: MemoDraft) => void;
  initialDraft?: Partial<MemoDraft>;
  embedded?: boolean;
  serverMode?: boolean;
  saving?: boolean;
  saveError?: string;
  recognizeQuote?: RecognizeQuote;
  attachmentEditor?: ReactNode;
  savedAttachmentEditor?: ReactNode;
  attachmentsBusy?: boolean;
};

export function MemoComposer({
  onClose, onSave, initialDraft, embedded, serverMode, saving, saveError, recognizeQuote,
  attachmentEditor, savedAttachmentEditor, attachmentsBusy,
}: Props) {
  const [chapter, setChapter] = useState(initialDraft?.chapter?.toString() ?? (serverMode ? "" : chapters[0].value));
  const [quote, setQuote] = useState(initialDraft?.quote ?? "");
  const [body, setBody] = useState(initialDraft?.body ?? "");
  const [spoiler, setSpoiler] = useState(initialDraft?.spoiler ?? false);
  const [attachmentUri, setAttachmentUri] = useState(initialDraft?.attachmentUri);
  const [attachmentPhotos, setAttachmentPhotos] = useState<PendingMemoPhoto[]>([]);
  const [choosingAttachment, setChoosingAttachment] = useState(false);
  const [preparingAttachment, setPreparingAttachment] = useState(false);
  const [quotePhoto, setQuotePhoto] = useState<QuotePhoto>();
  const [photoMenu, setPhotoMenu] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [picking, setPicking] = useState(false);
  const photosBusy = picking || choosingAttachment || preparingAttachment || attachmentsBusy;
  const readOnlyLocation = !!initialDraft && !!serverMode;
  const chapterNumber = Number(chapter);
  const validChapter = /^[1-9][0-9]*$/.test(chapter) && Number.isSafeInteger(chapterNumber);

  async function pickPhoto(target: "quote" | "attachment", source: "camera" | "library") {
    if (photosBusy || saving) return;
    setPicking(true);
    setPhotoError("");
    setPhotoMenu(false);

    try {
      if (source === "camera" && Platform.OS !== "web") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setPhotoError("카메라 권한이 필요해요. 사진 보관함에서도 선택할 수 있어요.");
          return;
        }
      }

      const forOcr = target === "quote" && !!recognizeQuote;
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        quality: forOcr ? 1 : 0.8,
        preferredAssetRepresentationMode: forOcr ? ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current : undefined,
      };
      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;

      const photo = result.assets[0];
      if (target === "quote") {
        setQuotePhoto(photo);
      } else {
        setAttachmentUri(photo.uri);
      }
    } catch {
      setPhotoError("사진을 열지 못했어요. 다시 시도해 주세요.");
    } finally {
      setPicking(false);
    }
  }

  function goBack() {
    if (saving || photosBusy) return;
    if (quotePhoto) setQuotePhoto(undefined);
    else onClose();
  }

  function save() {
    const selectedChapter = chapters.find((option) => option.value === chapter);
    if (!validChapter || !body.trim() || saving || photosBusy) return;

    onSave({
      chapter: chapterNumber,
      location: selectedChapter?.label ?? `${chapterNumber}장`,
      quote: quote.trim().slice(0, bodyLimit),
      body: body.trim(),
      spoiler,
      attachmentUri,
      attachmentPhotos: attachmentPhotos.length > 0 ? attachmentPhotos : undefined,
    });
  }

  function applyQuote(selectedQuote: string) {
    const photo = quotePhoto;
    setQuote(selectedQuote.slice(0, bodyLimit));
    setQuotePhoto(undefined);
    if (!serverMode || !photo || photo === "sample") return;

    setPreparingAttachment(true);
    setPhotoError("");
    void prepareMemoPhoto(photo).then((prepared) => {
      setAttachmentPhotos((current) => addMemoPhoto(current, prepared));
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "사진을 준비하지 못했어요.";
      setPhotoError(`인용문은 입력했어요. 사진 첨부를 확인해 주세요. ${message}`);
    }).finally(() => setPreparingAttachment(false));
  }

  const content = (
      <SafeAreaView style={styles.screen}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Pressable accessibilityRole="button" accessibilityLabel="뒤로" onPress={goBack} style={styles.back}>
            <View style={styles.chevron} />
          </Pressable>
          {savedAttachmentEditor ? (
            <ScrollView contentContainerStyle={styles.content}>
              <Text accessibilityRole="header" style={styles.title}>메모를 저장했어요</Text>
              {savedAttachmentEditor}
              <Button size="large" variant="secondary" disabled={attachmentsBusy} onPress={goBack}>닫기</Button>
            </ScrollView>
          ) : quotePhoto ? (
            <QuoteSelection
              photo={quotePhoto}
              initialQuote={quote}
              recognize={recognizeQuote}
              onDone={applyQuote}
            />
          ) : (
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text style={styles.title}>{initialDraft ? "메모 수정" : "메모 작성"}</Text>
              <View style={styles.field}>
                <Text style={styles.label}>챕터</Text>
                {readOnlyLocation ? (
                  <Text style={styles.label}>{initialDraft?.location ?? `${chapter}장`}</Text>
                ) : serverMode ? (
                  <TextInput
                    accessibilityLabel="챕터 번호"
                    keyboardType="number-pad"
                    value={chapter}
                    onChangeText={setChapter}
                    placeholder="챕터 번호를 입력하세요"
                    placeholderTextColor={colors.textSecondary}
                    style={[styles.quoteText, styles.quoteCard]}
                  />
                ) : (
                  <Dropdown options={chapters} value={chapter} onValueChange={setChapter} />
                )}
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>인용문</Text>
                <View style={[styles.quoteCard, styles.shadow]}>
                  <View style={styles.camera}><View style={styles.lens} /></View>
                  <TextInput
                    accessibilityLabel="인용문"
                    multiline
                    editable={!readOnlyLocation && !saving}
                    maxLength={bodyLimit}
                    value={quote}
                    onChangeText={setQuote}
                    placeholder="마음에 남는 문장을 옮겨보세요"
                    placeholderTextColor={colors.textSecondary}
                    style={styles.quoteText}
                  />
                  {!readOnlyLocation && <Button variant="secondary" size="small" disabled={photosBusy || saving} onPress={() => setPhotoMenu((open) => !open)}>
                    사진 촬영 · 업로드
                  </Button>}
                  {photoMenu && (
                    <View style={styles.photoOptions}>
                      <Button variant="tertiary" onPress={() => void pickPhoto("quote", "camera")}>사진 촬영</Button>
                      <Button variant="tertiary" onPress={() => void pickPhoto("quote", "library")}>사진 선택</Button>
                      {!serverMode && <Button variant="tertiary" onPress={() => {
                        setPhotoMenu(false);
                        setPhotoError("");
                        setQuotePhoto("sample");
                      }}>샘플로 체험</Button>}
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>생각 *</Text>
                <TextInput
                  accessibilityLabel="생각"
                  multiline
                  maxLength={bodyLimit}
                  value={body}
                  onChangeText={setBody}
                  placeholder="자유롭게 작성해보세요"
                  placeholderTextColor={colors.textSecondary}
                  style={[styles.input, styles.shadow]}
                />
                <Text style={styles.counter}>{body.length} / {bodyLimit}</Text>
              </View>

              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: spoiler }}
                onPress={() => setSpoiler((checked) => !checked)}
                style={styles.checkRow}
              >
                <View style={[styles.checkbox, spoiler && styles.checked]}>
                  {spoiler && <Text style={styles.checkmark}>✓</Text>}
                </View>
                <Text style={styles.label}>스포일러 표기</Text>
              </Pressable>

              {attachmentEditor}
              {serverMode && !initialDraft && (
                <MemoPhotoPicker
                  photos={attachmentPhotos}
                  disabled={picking || preparingAttachment || saving}
                  onAdd={(photo) => setAttachmentPhotos((current) => addMemoPhoto(current, photo))}
                  onRemove={(key) => setAttachmentPhotos((current) => current.filter((photo) => photo.key !== key))}
                  onPickingChange={setChoosingAttachment}
                />
              )}
              {preparingAttachment && (
                <Text accessibilityLiveRegion="polite" style={styles.label}>인용문에 쓴 사진을 준비하는 중이에요.</Text>
              )}
              {!serverMode && <Button variant="secondary" size="large" disabled={photosBusy} onPress={() => void pickPhoto("attachment", "library")}>
                {attachmentUri ? "사진 메모 변경" : "사진 메모 첨부"}
              </Button>}
              {attachmentUri && (
                <View style={styles.attachment}>
                  <Image source={{ uri: attachmentUri }} style={styles.thumbnail} accessibilityLabel="첨부 사진 미리보기" />
                  <Button variant="tertiary" onPress={() => setAttachmentUri(undefined)}>사진 제거</Button>
                </View>
              )}
              {!!photoError && <Text accessibilityLiveRegion="polite" style={styles.error}>{photoError}</Text>}
              {!!saveError && <Text accessibilityRole="alert" style={styles.error}>{saveError}</Text>}
              <Button size="large" loading={saving} disabled={!body.trim() || !validChapter || photosBusy} onPress={save}>저장하기</Button>
            </ScrollView>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
  );

  return embedded ? (
    <SafeAreaProvider style={styles.screen}>{content}</SafeAreaProvider>
  ) : (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={goBack}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  back: { width: 44, height: 44, marginLeft: 4, alignItems: "center", justifyContent: "center" },
  chevron: { width: 10, height: 10, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: colors.textPrimary, transform: [{ rotate: "45deg" }] },
  content: { paddingHorizontal: 30, paddingTop: 12, paddingBottom: 28, gap: 20 },
  title: { ...typography.baseBold, color: colors.textPrimary, marginBottom: 4 },
  field: { gap: 12 },
  label: { ...typography.uiBaseRegular, color: colors.textPrimary },
  shadow: { elevation: 4, shadowColor: colors.shadow, shadowOpacity: 0.24, shadowRadius: 3, shadowOffset: { width: 0, height: 4 } },
  quoteCard: { alignItems: "center", borderRadius: 28, backgroundColor: colors.textBackground, padding: 20, gap: 10 },
  camera: { width: 27, height: 20, borderRadius: 4, borderWidth: 2, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
  lens: { width: 10, height: 10, borderWidth: 2, borderRadius: 5, borderColor: colors.primary },
  quoteText: { ...typography.uiBaseRegular, color: colors.textPrimary, width: "100%", textAlign: "center", paddingVertical: 4 },
  photoOptions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  input: { ...typography.uiBaseRegular, color: colors.textPrimary, backgroundColor: colors.memoPaper, minHeight: 165, padding: 22, borderRadius: 28, textAlignVertical: "top" },
  counter: { ...typography.uiBaseRegular, color: colors.textPrimary, textAlign: "right" },
  checkRow: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: 16 },
  checkbox: { width: 28, height: 28, borderRadius: 5, backgroundColor: colors.border, alignItems: "center", justifyContent: "center" },
  checked: { backgroundColor: colors.primary },
  checkmark: { ...typography.uiBaseSemiBold, color: colors.onPrimary },
  attachment: { flexDirection: "row", alignItems: "center", gap: 12 },
  thumbnail: { width: 60, height: 60, borderRadius: 12 },
  error: { ...typography.uiBaseRegular, color: colors.error },
});
