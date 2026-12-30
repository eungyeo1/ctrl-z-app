import { Button } from "@/components/ui";
import {
  memoPhotoType, validateMemoPhoto, type PendingMemoPhoto,
} from "@/features/memos/memoPhotoUpload";
import { colors, typography } from "@/theme";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

export async function prepareMemoPhoto(photo: ImagePicker.ImagePickerAsset): Promise<PendingMemoPhoto> {
  const key = photo.assetId || (photo.file
    ? `${photo.file.name}:${photo.file.size}:${photo.file.lastModified}`
    : photo.uri);
  const type = memoPhotoType(photo);
  if (type !== "image/heic" && type !== "image/heif") {
    validateMemoPhoto(photo, "attachment");
    return { key, file: photo };
  }

  const name = "reading-trace.jpg";
  const context = ImageManipulator.manipulate(photo.uri);
  try {
    if (Math.max(photo.width, photo.height) > 2000) {
      context.resize(photo.width >= photo.height ? { width: 2000 } : { height: 2000 });
    }
    const image = await context.renderAsync();
    try {
      const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
      const file = Platform.OS === "web"
        ? new File([await (await fetch(result.uri)).blob()], name, { type: "image/jpeg" })
        : undefined;
      const prepared = { ...result, file, fileName: name, fileSize: file?.size, mimeType: "image/jpeg" };
      validateMemoPhoto(prepared, "attachment");
      return { key, file: prepared };
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

export function addMemoPhoto(current: PendingMemoPhoto[], photo: PendingMemoPhoto) {
  return current.some(({ key }) => key === photo.key) ? current : [...current, photo];
}

type Props = {
  photos: PendingMemoPhoto[];
  disabled?: boolean;
  onAdd: (photo: PendingMemoPhoto) => void;
  onRemove: (key: string) => void;
  onPickingChange?: (picking: boolean) => void;
};

export function MemoPhotoPicker({ photos, disabled, onAdd, onRemove, onPickingChange }: Props) {
  const active = useRef(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");

  async function choosePhoto() {
    if (active.current || disabled) return;
    active.current = true;
    setPicking(true);
    onPickingChange?.(true);
    setError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 1,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
      });
      if (!result.canceled) onAdd(await prepareMemoPhoto(result.assets[0]));
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "사진을 준비하지 못했어요. 다시 선택해 주세요.");
    } finally {
      active.current = false;
      setPicking(false);
      onPickingChange?.(false);
    }
  }

  return (
    <View style={styles.photos}>
      <Button variant="secondary" disabled={disabled} loading={picking} onPress={() => void choosePhoto()}>
        독서 흔적 사진 선택
      </Button>
      {photos.map(({ key, file }, index) => (
        <View key={key} style={styles.row}>
          <Image source={{ uri: file.uri }} style={styles.thumbnail} accessibilityLabel={`첨부 예정 사진 ${index + 1}`} />
          <Button
            variant="tertiary"
            size="small"
            disabled={disabled || picking}
            accessibilityLabel={`첨부 예정 사진 ${index + 1} 제외`}
            onPress={() => onRemove(key)}
          >제외</Button>
        </View>
      ))}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  photos: { gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  thumbnail: { width: 60, height: 60, borderRadius: 12, backgroundColor: colors.textBackground },
  error: { ...typography.uiSmallRegular, color: colors.error },
});
