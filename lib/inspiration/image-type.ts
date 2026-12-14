// Works out what kind of image a file really is from its first bytes, rather than trusting its name or header.
export type ImageType = { contentType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; extension: string };

export function sniffImage(bytes: Uint8Array): ImageType | null {
  const b = bytes;
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { contentType: "image/jpeg", extension: "jpg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { contentType: "image/png", extension: "png" };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return { contentType: "image/gif", extension: "gif" };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { contentType: "image/webp", extension: "webp" };
  return null;
}

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const imageUploadTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export function checkImageUpload(file: { type: string; size: number }): string | null {
  if (!imageUploadTypes.includes(file.type)) return "Upload a JPG, PNG, WebP or GIF image";
  if (file.size > MAX_IMAGE_BYTES) return "That image is larger than 15 MB. Try a smaller export";
  if (file.size === 0) return "That file is empty";
  return null;
}
