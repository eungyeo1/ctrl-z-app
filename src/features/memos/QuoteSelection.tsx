import { Button } from "@/components/ui";
import {
  getQuoteWords, selectQuoteWords, type QuoteBox, type QuoteLine, type QuoteRecognition,
} from "@/features/memos/quoteOcr";
import { colors, typography } from "@/theme";
import { Image } from "expo-image";
import type { ImagePickerAsset } from "expo-image-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
  type GestureResponderEvent,
} from "react-native";

type Point = { x: number; y: number };
export type QuotePhoto = ImagePickerAsset | "sample";
export type RecognizeQuote = (photo: ImagePickerAsset, signal: AbortSignal) => Promise<QuoteRecognition>;

const sampleLines = [
  { top: 0.058, text: "그는 오전의 나머지 시간 내내 일을 제대로 할 수가 없었다." },
  { top: 0.185, text: "텔레스크린으로부터 마음의 동요를 감추는 것이 무척이나 힘들었다." },
  { top: 0.25, text: "마치 뱃속에 불이 붙은 것 같았다." },
].map(({ top, text }, line_id): QuoteLine => ({
  line_id,
  text,
  box: { x: 0.04, y: top, w: 0.92, h: 0.05 },
  words: [],
}));
const emptyLines: QuoteLine[] = [];
const horizontalPadding = 30;

type Props = {
  photo: QuotePhoto;
  initialQuote: string;
  recognize?: RecognizeQuote;
  onDone: (quote: string) => void;
};

type OcrState =
  | { status: "loading" }
  | { status: "ready"; result: QuoteRecognition }
  | { status: "error"; message: string };

export function QuoteSelection({ photo, initialQuote, recognize, onDone }: Props) {
  const windowSize = useWindowDimensions();
  const [viewport, setViewport] = useState<{ width: number; height: number }>();
  const imageSize = useRef({ width: 0, height: 0 });
  const drag = useRef<{ frameOrigin: Point; start: Point } | null>(null);
  const priorSelection = useRef<QuoteBox | null>(null);
  const [selection, setSelection] = useState<QuoteBox | null>(null);
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState<string>();
  const [previewError, setPreviewError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ocr, setOcr] = useState<OcrState>({ status: "loading" });

  useEffect(() => {
    if (photo === "sample" || !recognize) return;
    const controller = new AbortController();
    const { signal } = controller;
    void recognize(photo, signal).then((result) => {
      if (!signal.aborted) setOcr({ status: "ready", result });
    }).catch((error: unknown) => {
      if (!signal.aborted) {
        setOcr({
          status: "error",
          message: error instanceof Error ? error.message : "문장을 인식하지 못했어요.",
        });
      }
    });
    return () => controller.abort();
  }, [photo, recognize, attempt]);

  const sample = photo === "sample";
  const loading = !sample && !!recognize && ocr.status === "loading";
  const result = ocr.status === "ready" ? ocr.result : undefined;
  const lines = sample ? sampleLines : result?.lines ?? emptyLines;
  const words = useMemo(() => getQuoteWords(lines), [lines]);
  const canSelect = !previewError && words.length > 0;
  const selectedWords = canSelect ? selectQuoteWords(words, selection) : [];
  const manualQuote = draft ?? (result?.text || initialQuote);
  const selectedQuote = canSelect
    ? selectedWords.map(({ text }) => text.trim()).join(" ")
    : manualQuote.trim();
  const aspectRatio = result
    ? result.image_width / result.image_height
    : !sample && photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 1;
  const available = viewport ?? windowSize;
  const frameWidth = Math.min(
    Math.max(1, available.width - 2 * horizontalPadding),
    Math.max(165, available.height * 0.63) * aspectRatio,
  );
  const source = photo === "sample"
    ? require("@/assets/images/quote-selection-sample.jpg") as number
    : { uri: photo.uri };

  function startSelection(event: GestureResponderEvent) {
    const { locationX, locationY, pageX, pageY } = event.nativeEvent;
    priorSelection.current = selection;
    drag.current = {
      frameOrigin: { x: pageX - locationX, y: pageY - locationY },
      start: { x: pageX, y: pageY },
    };
    setDragging(true);
    updateSelection(event);
  }

  function updateSelection(event: GestureResponderEvent) {
    if (!drag.current) return;
    const { frameOrigin, start } = drag.current;
    const { pageX, pageY } = event.nativeEvent;
    const { width, height } = imageSize.current;
    if (width <= 0 || height <= 0) return;
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    const minX = clamp((Math.min(start.x, pageX) - frameOrigin.x) / width);
    const maxX = clamp((Math.max(start.x, pageX) - frameOrigin.x) / width);
    const minY = clamp((Math.min(start.y, pageY) - frameOrigin.y) / height);
    const maxY = clamp((Math.max(start.y, pageY) - frameOrigin.y) / height);
    setSelection({
      x: minX,
      y: minY,
      w: Math.max(1 / width, maxX - minX),
      h: Math.max(1 / height, maxY - minY),
    });
  }

  function retryRecognition() {
    setOcr({ status: "loading" });
    setAttempt((current) => current + 1);
  }

  return (
    <View style={styles.screen} onLayout={({ nativeEvent }) => setViewport(nativeEvent.layout)}>
      <ScrollView scrollEnabled={!dragging} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>기록할 문장 선택</Text>
        <View
          accessible={canSelect}
          accessibilityLabel={sample ? "인용문 선택용 샘플 사진" : "인용할 책 사진"}
          style={[styles.imageFrame, {
            width: frameWidth,
            height: frameWidth / aspectRatio,
          }, canSelect && styles.selectable]}
          onLayout={({ nativeEvent }) => { imageSize.current = nativeEvent.layout; }}
          onStartShouldSetResponder={() => canSelect}
          onResponderGrant={startSelection}
          onResponderMove={updateSelection}
          onResponderRelease={(event) => {
            updateSelection(event);
            drag.current = null;
            setDragging(false);
          }}
          onResponderTerminate={() => {
            setSelection(priorSelection.current);
            drag.current = null;
            setDragging(false);
          }}
          onResponderTerminationRequest={() => false}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image source={source} style={StyleSheet.absoluteFill} contentFit="contain" onError={() => setPreviewError(true)} />
            {selectedWords.map(({ box }, index) => (
              <View key={index} style={[styles.highlight, boxStyle(box)]} />
            ))}
            {dragging && selection && selectedWords.length === 0 && (
              <View style={[styles.highlight, boxStyle(selection)]} />
            )}
          </View>
        </View>
        <View style={styles.hint}>
          {loading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.primary} />
              <Text accessibilityLiveRegion="polite" style={styles.hintText}>사진에서 문장을 찾고 있어요.</Text>
            </View>
          ) : canSelect ? (
            <>
              <Text style={styles.hintText}>기록할 문장을 드래그해서 선택하세요.{"\n"}작성 화면에서 수정할 수 있어요.</Text>
              {!!selectedQuote && !dragging && (
                <Text accessibilityLiveRegion="polite" style={styles.selectedText}>{selectedQuote}</Text>
              )}
            </>
          ) : (
            <>
              {ocr.status === "error" ? (
                <>
                  <Text accessibilityLiveRegion="polite" style={styles.hintText}>{ocr.message}</Text>
                  <Button size="small" variant="secondary" onPress={retryRecognition}>다시 시도</Button>
                </>
              ) : previewError ? (
                <Text style={styles.hintText}>사진을 표시할 수 없어요. 아래에서 인용문을 입력하거나 정리해 주세요.</Text>
              ) : result ? (
                <Text accessibilityLiveRegion="polite" style={styles.hintText}>선택할 문장을 찾지 못했어요. 직접 입력할 수 있어요.</Text>
              ) : (
                <Text style={styles.hintText}>사진을 보며 문장을 직접 입력해 주세요.</Text>
              )}
              <TextInput
                accessibilityLabel="기록할 문장"
                multiline
                value={manualQuote}
                onChangeText={setDraft}
                placeholder="기록할 문장을 입력하세요"
                placeholderTextColor={colors.textSecondary}
                style={styles.input}
              />
            </>
          )}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button size="large" disabled={!selectedQuote || dragging || loading} onPress={() => onDone(selectedQuote)}>완료</Button>
      </View>
    </View>
  );
}

function boxStyle({ x, y, w, h }: QuoteBox) {
  return {
    left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%`,
  } as const;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: horizontalPadding, paddingTop: 12, paddingBottom: 24, gap: 26 },
  title: { ...typography.baseBold, color: colors.textPrimary },
  imageFrame: { alignSelf: "center", borderRadius: 28, overflow: "hidden", backgroundColor: colors.textBackground },
  selectable: { touchAction: "none" },
  highlight: { position: "absolute", backgroundColor: colors.quoteHighlight },
  hint: { borderRadius: 28, backgroundColor: colors.textBackground, padding: 22, gap: 10 },
  loading: { flexDirection: "row", alignItems: "center", gap: 10 },
  hintText: { ...typography.uiBaseRegular, color: colors.textSecondary },
  selectedText: { ...typography.uiBaseRegular, color: colors.textPrimary },
  input: { ...typography.uiBaseRegular, color: colors.textPrimary, minHeight: 80, padding: 12, borderRadius: 14, backgroundColor: colors.background, textAlignVertical: "top" },
  footer: { paddingHorizontal: horizontalPadding, paddingBottom: 14 },
});
