import type { ImagePickerAsset } from "expo-image-picker";

export type PendingMemoPhoto = {
  key: string;
  file: ImagePickerAsset;
};

const maxPhotoBytes = 10 * 1024 * 1024;
const imageTypesByExtension = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
  heif: "image/heif",
} as const;

export function memoPhotoType(photo: ImagePickerAsset) {
  const reportedType = (photo.file?.type || photo.mimeType)?.toLowerCase();
  if (reportedType && reportedType !== "application/octet-stream") return reportedType;
  const name = photo.file?.name || photo.fileName || photo.uri.split(/[?#]/)[0];
  const extension = name.split(".").at(-1)?.toLowerCase() as keyof typeof imageTypesByExtension;
  return imageTypesByExtension[extension];
}

export function validateMemoPhoto(photo: ImagePickerAsset, usage: "quote" | "attachment") {
  if ((photo.file?.size ?? photo.fileSize ?? 0) > maxPhotoBytes) {
    throw new Error("10MB 이하의 사진을 선택해 주세요.");
  }

  const type = memoPhotoType(photo);
  if (type === "image/jpeg" || type === "image/png" || (usage === "quote" && type === "image/heic")) return type;
  throw new Error(usage === "quote" ? "JPG, PNG, HEIC 사진을 선택해 주세요." : "JPG, PNG 사진을 첨부해 주세요.");
}

export function createMemoPhotoForm(photo: ImagePickerAsset, usage: "quote" | "attachment") {
  const type = validateMemoPhoto(photo, usage);
  const form = new FormData();

  if (photo.file) {
    const file = photo.file.type === type ? photo.file : new File([photo.file], photo.file.name, { type });
    form.append("image", file);
  } else {
    form.append("image", {
      uri: photo.uri,
      name: photo.fileName || `${usage}.${type === "image/jpeg" ? "jpg" : type.split("/")[1]}`,
      type,
    } as unknown as Blob);
  }
  return form;
}
