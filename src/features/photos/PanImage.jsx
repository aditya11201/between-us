import { useLayoutEffect, useRef, useState } from "react";

function clamp(offset, overflow) {
  const limit = Math.max(0, overflow / 2);
  return Math.max(-limit, Math.min(limit, offset));
}

export function PanImage({ zoom, onPinch, rotation = 0, src, ...props }) {
  const image = useRef(null);
  const drag = useRef(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const reset = () => {
      drag.current = null;
      setOffset({ x: 0, y: 0 });
    };
    reset();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reset);
    observer.observe(image.current);
    return () => observer.disconnect();
  }, [src, rotation, zoom]);

  useLayoutEffect(() => {
    if (!onPinch) return;
    const stage = image.current.parentElement;
    let previousScale = null;

    function wheel(event) {
      if (!event.ctrlKey || !event.deltaY || event.defaultPrevented || stage.closest("[inert]")) return;
      event.preventDefault();
      if (previousScale === null) onPinch(Math.exp(-event.deltaY / 100));
    }

    // WebKit reports cumulative scale from gesturestart. Wheel deltas are incremental.
    function gesture(event) {
      if (event.defaultPrevented || stage.closest("[inert]")) return;
      event.preventDefault();
      if (event.type === "gesturestart") previousScale = 1;
      if (previousScale !== null && event.scale > 0 && event.scale !== previousScale) {
        onPinch(event.scale / previousScale);
        previousScale = event.scale;
      }
      if (event.type === "gestureend") previousScale = null;
    }

    const gestures = ["gesturestart", "gesturechange", "gestureend"];
    stage.addEventListener("wheel", wheel, { passive: false });
    for (const type of gestures) stage.addEventListener(type, gesture, { passive: false });
    return () => {
      stage.removeEventListener("wheel", wheel);
      for (const type of gestures) stage.removeEventListener(type, gesture);
    };
  }, [src, onPinch]);

  function begin(event) {
    const el = event.currentTarget;
    if (event.button !== 0 || !el.naturalWidth || zoom <= 1) return;
    const scale = Math.min(el.clientWidth / el.naturalWidth, el.clientHeight / el.naturalHeight) * zoom;
    const rotated = rotation % 180 !== 0;
    drag.current = {
      x: event.clientX - offset.x, y: event.clientY - offset.y,
      overflowX: (rotated ? el.naturalHeight : el.naturalWidth) * scale - el.clientWidth,
      overflowY: (rotated ? el.naturalWidth : el.naturalHeight) * scale - el.clientHeight,
    };
    el.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const start = drag.current;
    if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    setOffset({
      x: clamp(event.clientX - start.x, start.overflowX),
      y: clamp(event.clientY - start.y, start.overflowY),
    });
  }

  return (
    <img {...props} src={src} ref={image} draggable={false}
      style={{
        objectFit: "contain",
        transform: `rotate(${rotation}deg) scale(${zoom})`,
        translate: `${offset.x}px ${offset.y}px`,
        touchAction: zoom > 1 ? "none" : "auto",
      }}
      data-pannable={zoom > 1}
      onPointerDown={begin} onPointerMove={move} onLostPointerCapture={() => { drag.current = null; }}
    />
  );
}
