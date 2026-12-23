export const PHOTO_PREVIEW_PREFIX = "preview:";

export function getPhotoPreviewWindowId(photoId) {
  return `${PHOTO_PREVIEW_PREFIX}${photoId}`;
}

export function isPhotoPreviewWindow(windowId) {
  return typeof windowId === "string" && windowId.startsWith(PHOTO_PREVIEW_PREFIX);
}

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

export function clampZoom(value) {
  return Math.min(4, Math.max(0.25, value));
}

export function stepZoom(zoom, direction) {
  // Compare whole percentages, or a step from 199.99% would only reach 200% and look like a dead click.
  const shown = Math.round(zoom * 100) / 100;
  return direction > 0
    ? ZOOM_STEPS.find((step) => step > shown) ?? 4
    : ZOOM_STEPS.findLast((step) => step < shown) ?? 0.25;
}

// Offsets are pixels from the centre of the stage to the centre of the image.
export function getDrawnScale(frame, image, zoom) {
  if (!image.width || !image.height) return 0;
  return Math.min(frame.width / image.width, frame.height / image.height) * zoom;
}

export function getPanLimits(stage, image, scale, rotation) {
  const turned = rotation % 180 !== 0;
  // Whole pixels, because float noise would make a fitted image pannable.
  const limit = (length, view) => Math.max(0, Math.round(length * scale - view)) / 2;
  return {
    x: limit(turned ? image.height : image.width, stage.width),
    y: limit(turned ? image.width : image.height, stage.height),
  };
}

export function clampOffset({ x, y }, limits) {
  return {
    x: Math.max(-limits.x, Math.min(limits.x, x)),
    y: Math.max(-limits.y, Math.min(limits.y, y)),
  };
}

export function scaleOffset({ x, y }, ratio, anchor = { x: 0, y: 0 }) {
  return {
    x: anchor.x + (x - anchor.x) * ratio,
    y: anchor.y + (y - anchor.y) * ratio,
  };
}

export function rotateOffset({ x, y }, degrees) {
  const angle = degrees * Math.PI / 180;
  return {
    x: x * Math.cos(angle) - y * Math.sin(angle),
    y: x * Math.sin(angle) + y * Math.cos(angle),
  };
}
