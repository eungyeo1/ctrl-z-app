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

const maxPhotoBytes = 10 * 1024 * 1024;
const imageTypesByExtension = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
} as const;

function getImageType(photo: ImagePickerAsset) {
  const reportedType = (photo.file?.type || photo.mimeType)?.toLowerCase();
  if (reportedType && reportedType !== "application/octet-stream") return reportedType;
  const name = photo.file?.name || photo.fileName || photo.uri.split(/[?#]/)[0];
  const extension = name.split(".").at(-1)?.toLowerCase() as keyof typeof imageTypesByExtension;
  return imageTypesByExtension[extension];
}

export function createQuoteForm(photo: ImagePickerAsset) {
  if ((photo.file?.size ?? photo.fileSize ?? 0) > maxPhotoBytes) {
    throw new Error("10MB 이하의 사진을 선택해 주세요.");
  }

  const type = getImageType(photo);
  if (!type || !Object.values(imageTypesByExtension).some((allowed) => allowed === type)) {
    throw new Error("JPG, PNG, HEIC 사진을 선택해 주세요.");
  }

  const form = new FormData();
  if (photo.file) {
    const file = photo.file.type === type ? photo.file : new File([photo.file], photo.file.name, { type });
    form.append("image", file);
  } else {
    form.append("image", {
      uri: photo.uri,
      name: photo.fileName || `quote.${type === "image/jpeg" ? "jpg" : type.split("/")[1]}`,
      type,
    } as unknown as Blob);
  }
  return form;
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
