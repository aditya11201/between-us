import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { clampOffset, getDrawnScale, getPanLimits, rotateOffset, scaleOffset } from "./photoPreviewModel.js";

const EMPTY = { width: 0, height: 0 };
// The image is fitted inside `frame`. `stage` also has the padding, and clips the image.
const UNMEASURED = { stage: EMPTY, frame: EMPTY, image: EMPTY };

export function PanImage({ zoom, onPinch, onLoad, rotation = 0, src, ...props }) {
  const image = useRef(null);
  const drag = useRef(null);
  const pinched = useRef(null);
  const [size, setSize] = useState(UNMEASURED);
  const [view, setView] = useState({ x: 0, y: 0, smooth: false, src, zoom, rotation, size });
  const scale = getDrawnScale(size.frame, size.image, zoom);
  const limits = getPanLimits(size.stage, size.image, scale, rotation);
  const pannable = limits.x > 0 || limits.y > 0;

  // Settled during render: scale, offset and transition must reach the DOM in one commit, or they ease apart.
  if (view.src !== src) {
    setSize(UNMEASURED);
    setView({ x: 0, y: 0, smooth: false, src, zoom, rotation, size: UNMEASURED });
  } else if (view.zoom !== zoom || view.rotation !== rotation || view.size !== size) {
    const from = pinched.current ?? view;
    const before = getDrawnScale(view.size.frame, view.size.image, from.zoom);
    const moved = scaleOffset(from, before ? scale / before : 1, from.anchor);
    setView({
      ...clampOffset(rotateOffset(moved, rotation - view.rotation), limits),
      smooth: view.size === size && !pinched.current,
      src, zoom, rotation, size,
    });
  }

  function measure() {
    const el = image.current;
    const next = {
      stage: { width: el.parentElement.clientWidth, height: el.parentElement.clientHeight },
      frame: { width: el.clientWidth, height: el.clientHeight },
      image: { width: el.naturalWidth, height: el.naturalHeight },
    };
    // The observer's first callback reports a known size, and must not cancel a running transition.
    setSize(size => Object.keys(next).every(key =>
      size[key].width === next[key].width && size[key].height === next[key].height) ? size : next);
  }

  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(image.current);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => { drag.current = null; }, [src, rotation, zoom]);

  const scroll = useEffectEvent(event => {
    if (!pannable) return;
    event.preventDefault();
    setView(view => ({
      ...view,
      ...clampOffset({ x: view.x - event.deltaX, y: view.y - event.deltaY }, limits),
      smooth: false,
    }));
  });

  // Every step of a pinch is measured from its start. An edge reached on the way then cannot shift the point for good.
  const hold = useEffectEvent(({ clientX, clientY }) => {
    const box = image.current.parentElement.getBoundingClientRect();
    // Synthetic gesture events can lack a pointer position. The centre is the anchor then.
    const anchor = clientX === undefined ? undefined : {
      x: clientX - box.left - box.width / 2,
      y: clientY - box.top - box.height / 2,
    };
    return { x: view.x, y: view.y, zoom, anchor };
  });

  useLayoutEffect(() => {
    if (!onPinch) return;
    const stage = image.current.parentElement;
    let previousScale = null;
    let held = null;
    let last = null;

    function pinch(factor) {
      pinched.current = held;
      // A pinch at the zoom limit renders nothing, so a later toolbar zoom would find this anchor without the flush.
      flushSync(() => onPinch(factor));
      pinched.current = null;
    }

    function wheel(event) {
      if (event.defaultPrevented || stage.closest("[inert]")) return;
      if (!event.ctrlKey) {
        last = null;
        return scroll(event);
      }
      if (!event.deltaY) return;
      event.preventDefault();
      if (previousScale !== null) return;
      // Wheel pinches have no start event. A pause or a moved pointer starts a new one.
      if (!last || event.timeStamp - last.timeStamp > 180 ||
          event.clientX !== last.clientX || event.clientY !== last.clientY) held = hold(event);
      last = event;
      pinch(Math.exp(-event.deltaY / 100));
    }

    // WebKit reports cumulative scale from gesturestart. Wheel deltas are incremental.
    function gesture(event) {
      if (event.defaultPrevented || stage.closest("[inert]")) return;
      event.preventDefault();
      if (event.type === "gesturestart") {
        previousScale = 1;
        held = hold(event);
      }
      if (previousScale !== null && event.scale > 0 && event.scale !== previousScale) {
        pinch(event.scale / previousScale);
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
    if (event.button !== 0 || !pannable) return;
    drag.current = { x: event.clientX - view.x, y: event.clientY - view.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const start = drag.current;
    if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const offset = clampOffset({ x: event.clientX - start.x, y: event.clientY - start.y }, limits);
    setView(view => ({ ...view, ...offset, smooth: false }));
  }

  return (
    <img {...props} src={src} ref={image} draggable={false}
      style={{
        objectFit: "contain",
        transform: `rotate(${rotation}deg) scale(${zoom})`,
        translate: `${view.x}px ${view.y}px`,
        transition: view.smooth ? undefined : "none",
        touchAction: pannable ? "none" : "auto",
      }}
      data-pannable={pannable}
      onLoad={event => { measure(); onLoad?.(event); }}
      onPointerDown={begin} onPointerMove={move} onLostPointerCapture={() => { drag.current = null; }}
    />
  );
}
