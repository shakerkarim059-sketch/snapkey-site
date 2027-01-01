// A photo-print selection belongs to one album and survives gallery filters.
export const MAX_PHOTO_ORDER_ITEMS = 100;
export const isPrintablePhoto = photo => !!photo && !/\.(mp4|mov|webm|m4v|avi|mkv|mpeg|mpg|3gp|wmv)$/i.test(String(photo.file_name || photo.file_path || ""));
export const normalizePhotoIds = ids => Array.isArray(ids) ? [...new Set(ids.filter(id => typeof id === "string" || typeof id === "number").map(String))].slice(0, MAX_PHOTO_ORDER_ITEMS) : [];
export function selectedPrintPhotos(photos, ids) {
  const selected = new Set(normalizePhotoIds(ids));
  return (photos || []).filter(photo => isPrintablePhoto(photo) && selected.has(String(photo.id)));
}
export function photoOrderLabel(count) {
  return `${count} Foto${count === 1 ? "" : "s"} bestellen`;
}
