// Decode one file at a time to keep mobile memory use bounded.
export async function compressPhoto(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use JPEG, PNG or WebP.");
  if (file.size > 32 * 1024 * 1024) throw new Error("Choose a file smaller than 32 MB.");
  const source = URL.createObjectURL(file);
  const img = new Image();
  const canvas = document.createElement("canvas");
  try {
    img.src = source;
    await img.decode();
    const maxSide = 2048;
    let scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    for (let pass = 0; pass < 4; pass++) {
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser cannot resize photos.");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const encode = (type: string) =>
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.88 - pass * 0.04));
      let blob = await encode("image/webp");
      // Some Safari versions fall back to PNG for unsupported canvas encoders.
      if (blob?.type === "image/png" && file.type === "image/jpeg")
        blob = await encode("image/jpeg");
      if (!blob) throw new Error("Could not compress this photo.");
      if (scale === 1 && file.size <= blob.size && file.size <= 900 * 1024) return file;
      if (blob.size <= 900 * 1024 || (pass === 3 && blob.size <= 8 * 1024 * 1024)) {
        return new File([blob], "photo." + blob.type.split("/")[1], { type: blob.type });
      }
      scale *= 0.8;
    }
    throw new Error("The compressed image exceeds 8 MB.");
  } finally {
    URL.revokeObjectURL(source);
    canvas.width = canvas.height = 0;
  }
}
