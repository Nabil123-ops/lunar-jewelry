export const maxPhotos = 10;
export type Gallery = { image_url: string; photos?: string[] | undefined };

export function productPhotos({ image_url, photos }: Gallery) {
  if (photos?.length && photos.includes(image_url)) return photos;
  return image_url ? [image_url] : [];
}

export function checkGallery(g: Gallery) {
  const photos = g.photos;
  if (!photos) return true;
  return (
    photos.length <= maxPhotos &&
    new Set(photos).size === photos.length &&
    photos.every((url) => !!url.trim()) &&
    (photos.length ? photos.includes(g.image_url) : !g.image_url)
  );
}

export function movePhoto(photos: string[], from: number, to: number) {
  if (!photos[from] || !photos[to] || from === to) return photos;
  const next = photos.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
