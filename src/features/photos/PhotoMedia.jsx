import { useState } from "react";
import { flushSync } from "react-dom";
import { showFirstFrame } from "./MediaVideo";
import { isVideo } from "./photosViewModel.js";

// Drive does not tell the size of a picture. The first load does, and later views must not jump.
export const mediaSizes = new Map();

export function readMediaSize(url, element) {
  const width = element.naturalWidth || element.videoWidth;
  if (!width) return undefined;
  const size = { width, height: element.naturalHeight || element.videoHeight, duration: element.duration };
  mediaSizes.set(url, size);
  return size;
}

export function useMediaSize(url) {
  const [size, setSize] = useState(() => mediaSizes.get(url));
  // The toolbar reads the drawn sizes in the next frame, so they must be in the page by then.
  return [size, event => {
    const next = readMediaSize(url, event.currentTarget);
    flushSync(() => setSize(next));
  }];
}

export function PhotoMedia({ photo, rotation = 0, alt = "", onMeasure }) {
  const shared = {
    src: photo.url,
    "data-turned": rotation % 180 ? "" : undefined,
    style: rotation ? { rotate: `${rotation}deg` } : undefined,
  };
  return isVideo(photo)
    ? <video {...shared} muted playsInline preload="metadata" aria-hidden="true"
        onLoadedMetadata={event => { showFirstFrame(event); onMeasure?.(event); }} />
    : <img {...shared} alt={alt} loading="lazy" decoding="async" draggable={false} onLoad={onMeasure} />;
}
