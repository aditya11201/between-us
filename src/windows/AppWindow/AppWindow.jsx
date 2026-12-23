import React, { useState, useRef, useLayoutEffect, memo, useMemo, useCallback, useSyncExternalStore } from "react";
import { fitWindow, readViewport, resizeWindow } from "./windowGeometry";

function subscribeVisibility(notify) {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
}

function isPageHidden() {
  return document.visibilityState === "hidden";
}

function dragPosition(rect, dx, dy, viewport) {
  const { x, y } = fitWindow({ ...rect, x: rect.x + dx, y: rect.y + dy }, viewport);
  return { x, y };
}

export const WindowContext = React.createContext({
  onClose: () => {},
  onMinimize: () => {},
  onZoom: () => {},
  onFocus: () => {},
  onTitlePointerDown: () => {},
  isActive: true,
  isMaximized: false,
});

export const AppWindow = memo(function AppWindow({
  win,
  onClose,
  onMinimize,
  onFocus,
  isActive,
  isMinimized = false,
  children,
  onZoom,
  onRectChange,
  dockSpace,
  onSizeMenu,
  allowResize = true,
}) {
  const pageHidden = useSyncExternalStore(subscribeVisibility, isPageHidden);
  const windowRef = useRef(null);
  const lastEditor = useRef(null);
  const cancelGesture = useRef(null);
  const [gesture, setGesture] = useState(null);
  const [standalone, setStandalone] = useState(null);
  const rect = gesture?.rect ?? standalone ?? win;

  useLayoutEffect(() => {
    if (!isMinimized) return;
    const shell = windowRef.current;
    const app = win.id.split(":")[0];
    const icon = shell.closest(".desktop")?.querySelector(`[data-dock-app="${app}"]`);
    if (!icon) return;
    const target = icon.getBoundingClientRect();
    shell.style.setProperty("--dock-x", `${target.left + target.width / 2 - win.width / 2}px`);
    shell.style.setProperty("--dock-y", `${target.top + target.height / 2 - win.height / 2}px`);
  }, [isMinimized, win.id, win.width, win.height]);

  useLayoutEffect(() => {
    const shell = windowRef.current;
    if (!isActive || isMinimized || shell.contains(document.activeElement)) return;
    const editor = lastEditor.current;
    if (shell.contains(editor)) editor.focus({ preventScroll: true });
    if (!shell.contains(document.activeElement)) {
      (shell.querySelector("[data-initial-focus]") ?? shell).focus({ preventScroll: true });
    }
  }, [isActive, isMinimized, win.zIndex]);

  useLayoutEffect(() => {
    if (isActive || isMinimized) return;
    const shell = windowRef.current;
    let release;
    // Skip the entire background window during native Tab traversal, while
    // keeping its controls clickable for immediate pointer activation.
    function skipBackground(event) {
      if (event.key !== "Tab" || event.defaultPrevented) return;
      shell.inert = true;
      clearTimeout(release);
      release = setTimeout(() => { shell.inert = false; }, 0);
    }
    document.addEventListener("keydown", skipBackground);
    return () => {
      clearTimeout(release);
      document.removeEventListener("keydown", skipBackground);
      if (!shell.classList.contains("app-window--minimized")) shell.inert = false;
    };
  }, [isActive, isMinimized]);

  useLayoutEffect(() => () => cancelGesture.current?.(), []);
  useLayoutEffect(() => {
    if (!isActive || isMinimized || win.isMaximized) cancelGesture.current?.();
  }, [isActive, isMinimized, win.isMaximized]);

  const beginGesture = useCallback((event, resizing) => {
    if (event.button !== 0 || win.isMaximized) return;
    if (event.target.closest("button, input, textarea, select, a, [contenteditable], [role=button]")) return;
    event.preventDefault();
    const { pointerId } = event;
    cancelGesture.current?.();
    const startX = event.clientX;
    const startY = event.clientY;
    const viewport = { ...readViewport(), dockSpace };
    let frame = null;
    let latestX, latestY;

    function fit(clientX, clientY) {
      const dx = clientX - startX;
      const dy = clientY - startY;
      return resizing
        ? resizeWindow(rect, resizing, dx, dy, viewport)
        : { ...rect, ...dragPosition(rect, dx, dy, viewport) };
    }

    function renderMove() {
      frame = null;
      setGesture({ resizing, rect: fit(latestX, latestY) });
    }

    function move(e) {
      if (e.pointerId !== pointerId) return;
      latestX = e.clientX;
      latestY = e.clientY;
      if (frame === null) frame = window.requestAnimationFrame(renderMove);
    }

    function finish(e) {
      if (e.pointerId !== pointerId) return;
      const { x, y, width, height } = fit(e.clientX, e.clientY);
      cancel();
      if (!onRectChange) setStandalone({ ...rect, x, y, width: resizing ? width : rect.width, height: resizing ? height : rect.height });
      else if (resizing) onRectChange({ x, y, width, height });
      else onRectChange({ x, y });
    }

    function escape(e) {
      if (e.key !== "Escape" || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      cancel();
    }

    function cancel() {
      document.removeEventListener("keydown", escape, true);
      if (frame !== null) window.cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", finish);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("between-us:lock", cancel);
      document.removeEventListener("pointercancel", cancel);
      window.removeEventListener("resize", cancel);
      cancelGesture.current = null;
      setGesture(null);
    }

    cancelGesture.current = cancel;
    document.addEventListener("keydown", escape, true);
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", finish);
    window.addEventListener("blur", cancel);
    window.addEventListener("between-us:lock", cancel);
    document.addEventListener("pointercancel", cancel);
    window.addEventListener("resize", cancel);
  }, [win, rect, onRectChange, dockSpace]);

  // Reuse each app's drag region, including when maximized and dragging is disabled.
  const titleTarget = useRef(null);
  const onTitlePointerDown = useCallback(event => {
    if (event.target.closest("button, input, textarea, select, a, label, [contenteditable], [role=button], [role=tab]")) return;
    titleTarget.current = event.target;
    beginGesture(event, false);
  }, [beginGesture]);
  const contextValue = useMemo(() => ({
    onClose,
    onMinimize,
    onZoom,
    onFocus,
    onTitlePointerDown,
    isActive,
    isMaximized: win.isMaximized,
  }), [onClose, onMinimize, onZoom, onFocus, onTitlePointerDown, isActive, win.isMaximized]);

  return (
    <WindowContext.Provider value={contextValue}>
      <div
        ref={windowRef}
        data-window-id={win.id}
        tabIndex={-1}
        inert={isMinimized}
        className={[
          "app-window",
          isActive ? "app-window--active" : "app-window--inactive",
          isMinimized && "app-window--minimized",
          !allowResize && "app-window--fixed-size",
          gesture && (gesture.resizing ? "app-window--resizing" : "app-window--dragging"),
        ].filter(Boolean).join(" ")}
        onContextMenu={e => {
          e.stopPropagation();
          if (allowResize && e.target.closest('button[class$="--zoom"],button[class$="--maximize"]')) {
            onSizeMenu?.(e, win);
          }
        }}
        onPointerDownCapture={event => {
          titleTarget.current = null;
          onFocus(event);
        }}
        onDoubleClick={event => {
          if (allowResize && event.target === titleTarget.current && !event.defaultPrevented) onZoom();
        }}
        onFocusCapture={event => {
          if (!isActive) {
            event.target.blur();
            event.relatedTarget?.focus?.({ preventScroll: true });
            return;
          }
          if (event.target.matches("input, textarea, [contenteditable]")) lastEditor.current = event.target;
        }}
        style={{
          position: "fixed",
          boxSizing: "border-box",
          transform: isMinimized
            ? "translate3d(var(--dock-x, 0px), var(--dock-y, 100vh), 0) scale(.08)"
            : `translate3d(${rect.x}px, ${rect.y}px, 0)`,
          width: rect.width,
          height: rect.height,
          maxHeight: allowResize ? undefined : rect.height,
          zIndex: win.zIndex,
          transition: gesture || pageHidden ? "none" : undefined,
          contain: "layout style paint",
        }}
      >
        <div className="app-window__content">{children}</div>
        {allowResize && !win.isMaximized && ["n", "s", "w", "e", "ne", "nw", "sw"].map(edge => (
          <div key={edge} className={`window-edge edge-${edge}`}
            onPointerDown={event => beginGesture(event, edge)} />
        ))}
        {allowResize && !win.isMaximized && (
          <div className="resize-handle" onPointerDown={event => beginGesture(event, "se")} />
        )}
      </div>
    </WindowContext.Provider>
  );
});
