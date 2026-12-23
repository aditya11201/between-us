import React, { useState, useCallback, useRef, useEffect, memo, forwardRef, useMemo } from "react";
import { APPS } from "@/core/constants/apps";
import { AppIcon } from "@/ui/AppIcon";
const SETTINGS = APPS.find(app => app.id === "settings");
const PREVIEW = { id: "preview", name: "Preview" };

// ─── MAGNIFICATION TUNING (как у настоящего Dock) ─────────────────────────
const MAX_SCALE = 1.24;
const SIGMA = 62;  
const LIFT = 8;

const DOCK_APPS = [
  APPS.find(a => a.id === "finder"),
  APPS.find(a => a.id === "safari"),
  APPS.find(a => a.id === "calendar"),
  APPS.find(a => a.id === "music"),
  APPS.find((app) => app.id === "photos"),
  APPS.find((app) => app.id === "mail"),
  { type: "divider" },
  APPS.find(a => a.id === "notes"),
  APPS.find(a => a.id === "calculator"),
  APPS.find(a => a.id === "terminal"),
];

const FILTERED_DOCK_APPS = DOCK_APPS.filter(Boolean);


function useDockMagnification(containerRef) {
  const itemsRef = useRef([]);
  const centersRef = useRef(null);
  const mouseXRef = useRef(null);
  const rafRef = useRef(null);
  const [motion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));

  const apply = useCallback(() => {
    rafRef.current = null;
    const mouseX = motion.matches || document.documentElement.classList.contains("reduce-motion")
      ? null : mouseXRef.current;

    // Only the artwork scales. Button centers stay fixed in viewport coordinates.
    if (mouseX !== null && !centersRef.current) {
      centersRef.current = itemsRef.current.map(el => {
        if (!el) return 0;
        const rect = el.getBoundingClientRect();
        return (rect.left + rect.right) / 2;
      });
    }

    itemsRef.current.forEach((el, i) => {
      if (!el) return;
      const style = el.style;
      if (mouseX === null) {
        style.removeProperty("--magnification");
        style.zIndex = "";
        return;
      }

      const d = mouseX - centersRef.current[i];
      const scale = 1 + (MAX_SCALE - 1) * Math.exp(-(d * d) / (2 * SIGMA * SIGMA));
      const lift = (LIFT * (scale - 1)) / (MAX_SCALE - 1);
      const transform = `translateY(${-lift.toFixed(2)}px) scale(${scale.toFixed(3)})`;
      const zIndex = scale > 1.015 ? "50" : "";
      if (style.getPropertyValue("--magnification") !== transform) style.setProperty("--magnification", transform);
      if (style.zIndex !== zIndex) style.zIndex = zIndex;
    });
  }, [motion]);

  const scheduleApply = useCallback(() => {
    if (rafRef.current == null) rafRef.current = requestAnimationFrame(apply);
  }, [apply]);

  const onMouseEnter = useCallback(() => {
    centersRef.current = null;
    containerRef.current?.classList.add("dock--interacting");
  }, [containerRef]);

  const onMouseMove = useCallback((e) => {
    mouseXRef.current = e.clientX;
    scheduleApply();
  }, [scheduleApply]);

  const onMouseLeave = useCallback(() => {
    mouseXRef.current = null;
    scheduleApply();
    containerRef.current?.classList.remove("dock--interacting");
  }, [containerRef, scheduleApply]);

  const registerItem = useCallback((index) => (el) => {
    itemsRef.current[index] = el;
  }, []);

  useEffect(() => {
    const invalidate = () => {
      centersRef.current = null;
      if (mouseXRef.current !== null) scheduleApply();
    };
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(invalidate) : null;
    observer?.observe(containerRef.current.parentElement);
    window.addEventListener("resize", invalidate);
    motion.addEventListener("change", invalidate);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", invalidate);
      motion.removeEventListener("change", invalidate);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [containerRef, motion, scheduleApply]);

  return { onMouseEnter, onMouseMove, onMouseLeave, registerItem };
}

// ─── КОМПОНЕНТ ОТДЕЛЬНОГО ЭЛЕМЕНТА С ТУЛТИПОМ ──────────────────────────────
const DockItem = memo(forwardRef(function DockItem({
  app,
  onOpen,
  isOpen,
  isMinimized,
  size = 46, onMenu
}, ref) {
  const hold = useRef(null);
  const menuOpened = useRef(false);
  const cancelHold = useCallback(() => clearTimeout(hold.current), []);
  useEffect(() => {
    window.addEventListener("blur", cancelHold);
    window.addEventListener("between-us:lock", cancelHold);
    return () => {
      cancelHold();
      window.removeEventListener("blur", cancelHold);
      window.removeEventListener("between-us:lock", cancelHold);
    };
  }, [cancelHold]);

  const showMenu = useCallback(element => {
    const rect = element.getBoundingClientRect();
    onMenu({ clientX: rect.left, clientY: rect.top, preventDefault() {}, stopPropagation() {} }, app);
  }, [onMenu, app]);

  const handleClick = useCallback(event => {
    if (!menuOpened.current || !event.detail) onOpen(app.id);
    menuOpened.current = false;
  }, [app.id, onOpen]);

  const handleKeyDown = useCallback((e) => {
    if (onMenu && (e.key === "ArrowUp" || e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))) {
      e.preventDefault();
      showMenu(e.currentTarget);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleClick(e);
    }
  }, [handleClick, onMenu, showMenu]);

  return (
    <div className="dock__item-wrapper">
      {/* Иконка — transform во время магнификации пишется напрямую в DOM */}
      <div
        ref={ref}
        className="dock__item"
        data-dock-app={app.id}
        onClick={handleClick}
        onPointerDown={event => {
          cancelHold();
          menuOpened.current = false;
          if (!onMenu || event.button !== 0 || !event.isPrimary) return;
          const element = event.currentTarget;
          hold.current = setTimeout(() => {
            menuOpened.current = true;
            showMenu(element);
          }, 500);
        }}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={onMenu && (event => { cancelHold(); onMenu(event, app); })}
        onKeyDown={handleKeyDown}
        role="button"
        aria-label={`Launch ${app.name} app`}
        tabIndex={0}
        style={{ contain: "layout style" }}
      >
        {/* Тултип внутри dock__item для hover эффекта */}
        <div className="dock__tooltip" role="tooltip">
          {app.name}
        </div>

        <span className="dock__art"><AppIcon app={app} size={size} /></span>
        {/* Индикатор (открыто / свернуто) */}
        <div className="dock__indicator">
          {isOpen && (
            <div
              className={`dock__indicator-dot ${isMinimized ? "dock__indicator-dot--minimized" : ""}`}
            />
          )}
        </div>
      </div>
    </div>
  );
}));

const DockSeparator = memo(() => <div className="dock__separator" aria-hidden="true" />);

// ─── ОСНОВНОЙ КОМПОНЕНТ DOCK ──────────────────────────────────────────────
export default function Dock({ fillsDesktop, preferences = {}, windows = [], musicRunning, onMenu, onOpen, openApps, minimizedApps = new Set() }) {
  const mainDockRef = useRef(null);
  const secondaryDockRef = useRef(null);

  const mainMag = useDockMagnification(mainDockRef);
  const secondaryMag = useDockMagnification(secondaryDockRef);

  // Мемоизация списка элементов (с привязкой к индексу для refs магнификации)
  // ✅ Убрали mainMag из зависимостей — функции в mainMag стабильны
  const dockItems = useMemo(() => {
    let items = [];
    let itemIndex = 0;

    const previews = windows.filter(win => win.id.startsWith("preview:")).sort((a,b) => b.zIndex - a.zIndex);
    const apps = previews.length ? [...FILTERED_DOCK_APPS, PREVIEW] : FILTERED_DOCK_APPS;
    apps.forEach((app, idx) => {
      if (app.type === "divider") {
        items.push(<DockSeparator key={`sep-${idx}`} />);
        return;
      }
      if (!app.id) return;

      const isOpen = openApps?.includes(app.id) || app === PREVIEW || (app.id === "music" && musicRunning);
      const isMinimized = minimizedApps instanceof Set ? minimizedApps.has(app.id) : minimizedApps?.includes?.(app.id);

      const currentIndex = itemIndex++;

      items.push(
        <DockItem
          key={app.id}
          ref={mainMag.registerItem(currentIndex)}
          app={app}
          onOpen={app === PREVIEW ? () => onOpen(previews[0].id) : onOpen}
          onMenu={onMenu}
          size={preferences.size}
          isOpen={isOpen}
          isMinimized={isMinimized}
        />
      );
    });
    return items;
  }, [preferences.size, windows, musicRunning, onMenu, openApps, minimizedApps, onOpen, mainMag.registerItem]);

  return (
    <div className={`dock-container${preferences.magnify === false ? "" : " dock-magnify"}${fillsDesktop || preferences.autoHide ? " dock-auto" : ""}`}
      style={{ "--dock-size": `${preferences.size || 46}px` }}>
      <div
        className="dock"
        ref={mainDockRef}
        onMouseEnter={mainMag.onMouseEnter}
        onMouseMove={preferences.magnify === false ? undefined : mainMag.onMouseMove}
        onMouseLeave={mainMag.onMouseLeave}
      >
        {dockItems}
      </div>

      <div
        className="dock dock--secondary"
        ref={secondaryDockRef}
        onMouseEnter={secondaryMag.onMouseEnter}
        onMouseMove={preferences.magnify === false ? undefined : secondaryMag.onMouseMove}
        onMouseLeave={secondaryMag.onMouseLeave}
      >
        <DockItem
          ref={secondaryMag.registerItem(0)}
          app={SETTINGS}
          onMenu={onMenu}
          size={preferences.size}
          onOpen={onOpen}
          isOpen={openApps?.includes("settings")}
          isMinimized={minimizedApps.has("settings")}
        />
      </div>
    </div>
  );
}
