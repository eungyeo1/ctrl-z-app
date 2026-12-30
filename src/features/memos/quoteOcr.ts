import { createMemoPhotoForm } from "@/features/memos/memoPhotoUpload";
import type { ImagePickerAsset } from "expo-image-picker";

export type QuoteBox = { x: number; y: number; w: number; h: number };
export type QuoteWord = { text: string; box: QuoteBox };

export type QuoteLine = QuoteWord & {
  line_id: number;
  words: QuoteWord[];
};

export type QuoteRecognition = {
  image_width: number;
  image_height: number;
  text: string;
  lines: QuoteLine[];
};

export function createQuoteForm(photo: ImagePickerAsset) {
  return createMemoPhotoForm(photo, "quote");
}

export function getQuoteWords(lines: QuoteLine[]) {
  return [...lines].sort((first, second) => first.line_id - second.line_id)
    .flatMap((line) => line.words.length > 0 ? line.words : [{ text: line.text, box: line.box }])
    .filter(({ text, box }) => text.trim() && box.w > 0 && box.h > 0);
}

export function selectQuoteWords(words: QuoteWord[], area: QuoteBox | null) {
  if (!area) return [];

  return words.filter(({ box }) =>
    box.x < area.x + area.w && box.x + box.w > area.x &&
    box.y < area.y + area.h && box.y + box.h > area.y,
  );
}
