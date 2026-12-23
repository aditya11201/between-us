import { isVideo, plural } from "./photosViewModel.js";

export function updatePhotoSelection(selectedIds, photoId, additive) {
  const next = additive ? new Set(selectedIds) : new Set();

  if (additive && next.has(photoId)) {
    next.delete(photoId);
  } else {
    next.add(photoId);
  }

  return next;
}

export function clearPhotoSelection() {
  return new Set();
}

export function selectionText(photos) {
  if (!photos.length) return "";
  const videos = photos.filter(isVideo).length;
  return `${plural(photos.length, videos === photos.length ? "Video" : videos ? "Item" : "Photo")} Selected`;
}

// Degrees by photo id. A turn to the left is negative.
export function rotateLeft(rotations, photoIds) {
  const next = new Map(rotations);
  // Adding 0 makes 0 from -0.
  for (const id of photoIds) next.set(id, ((next.get(id) ?? 0) - 90) % 360 + 0);
  return next;
}
