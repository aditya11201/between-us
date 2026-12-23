import { useLayoutEffect, useRef, useState } from "react";
import { desktopFolders, openFolder } from "@/features/finder/catalog";
import folderIcon from "@/assets/icons/desktop/folder_icon.png";
import { useWindowManager } from "@/core/providers";
import { dropIcons, loadLayout, placeIcons, selectIcon } from "./desktopLayout";

const storageKey = "between-us.desktop.v1";
function readPositions() {
  try { return loadLayout(desktopFolders, localStorage.getItem(storageKey)); }
  catch { return loadLayout(desktopFolders); }
}

export function DesktopIcons({ openMenu, onBackgroundMenu }) {
  const { openApp, focusDesktop, activeWin, dockSpace } = useWindowManager();
  const [positions, setPositions] = useState(readPositions);
  const [selected, setSelected] = useState([]);
  const anchor = useRef(null);
  const surface = useRef(null);
  const [{ width, height }, setSize] = useState({ width: 1, height: 1 });
  const [drag, setDrag] = useState(null);
  const placed = placeIcons(positions, width, height);
  const order = Object.keys(placed).sort((a,b) => placed[b].x - placed[a].x || placed[a].y - placed[b].y);
  const open = id => openFolder(openApp, id);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setDrag(null);
      setSize({ width: Math.max(1, width - 96), height: Math.max(1, height - 96) });
    });
    observer.observe(surface.current);
    const cancel = () => setDrag(null);
    window.addEventListener("between-us:lock", cancel);
    return () => {
      observer.disconnect();
      window.removeEventListener("between-us:lock", cancel);
    };
  }, []);

  function start(event) {
    if (event.button !== 0 || !event.isPrimary) return;
    const icon = event.target.closest("[data-folder]");
    const id = icon?.dataset.folder;
    focusDesktop();
    (icon || surface.current).focus({ preventScroll: true });
    const next = id ? selectIcon(order, selected, anchor.current, id, event) : [];
    const group = id && selected.includes(id) && !event.metaKey && !event.ctrlKey && !event.shiftKey;
    if (!group) setSelected(next);
    if (!event.shiftKey) anchor.current = id;
    const rect = surface.current.getBoundingClientRect();
    setDrag({ id, startX: event.clientX - rect.left, startY: event.clientY - rect.top,
      dx: 0, dy: 0, moving: group ? selected : next, click: next });
    (icon || surface.current).setPointerCapture(event.pointerId);
  }

  function move(event) {
    if (!drag) return;
    const rect = surface.current.getBoundingClientRect();
    const dx = event.clientX - rect.left - drag.startX;
    const dy = event.clientY - rect.top - drag.startY;
    if (Math.hypot(dx, dy) < 4 && !drag.moved) return;
    const left = drag.startX + Math.min(dx, 0);
    const top = drag.startY + Math.min(dy, 0);
    const box = { left, top, width: Math.abs(dx), height: Math.abs(dy) };
    if (!drag.id) setSelected(order.filter(key => {
      const { x, y } = placed[key];
      return x + 82 >= left && x + 8 <= left + box.width && y + 85 >= top && y <= top + box.height;
    }));
    setDrag({ ...drag, dx, dy, box, moved: true });
  }

  function savePositions(next) {
    setPositions(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* In-memory layout. */ }
  }

  function cleanUp() {
    const snap = (distance, limit) => Math.min(Math.round(distance / 100), Math.floor(limit / 100)) * 100;
    const aligned = Object.fromEntries(Object.entries(placed).map(([id, { x, y }]) => [id, {
      x: 1 - snap(width - x, width) / width,
      y: snap(y, height) / height,
    }]));
    savePositions(aligned);
    setSelected([]);
  }

  function finish() {
    if (drag?.id && drag.moved) {
      savePositions(dropIcons(placed, drag.moving, drag.dx, drag.dy, width, height));
    } else if (drag && !drag.moved) setSelected(drag.click);
    setDrag(null);
  }

  function keys(event) {
    if (event.nativeEvent.isComposing || event.altKey) return;
    const current = event.target.dataset.folder;
    const direction = { ArrowUp: -1, ArrowLeft: 1, ArrowRight: -1, ArrowDown: 1 }[event.key];
    if (event.key === "Escape") {
      setDrag(null);
      setSelected([]);
    } else if ((event.metaKey || event.ctrlKey) && event.key === "a") {
      setSelected(order);
    } else if (direction) {
      const next = order[order.indexOf(current) + direction] ?? current ?? order[0];
      if (!event.shiftKey) anchor.current = next;
      setSelected(selectIcon(order, selected, anchor.current, next, event));
      surface.current.querySelector('[data-folder="' + next + '"]').focus();
    } else if (event.key === "Enter" && current) open(current);
    else if (event.key === " " && current) setSelected([current]);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div ref={surface} className="desktop-files" role="group" tabIndex={-1}
      aria-label="Desktop folders" style={{ bottom: dockSpace }}
      data-inactive={!!activeWin} onKeyDown={keys}
      onContextMenu={event => {
        event.stopPropagation();
        focusDesktop();
        onBackgroundMenu(event, cleanUp);
      }}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={() => setDrag(null)} onLostPointerCapture={() => setDrag(null)}>
      {desktopFolders.map(({ name, path }) => {
        const moving = drag?.id && drag.moving.includes(path);
        return (
          <button key={path} type="button" className="desktop-folder" data-folder={path}
            aria-pressed={selected.includes(path)}
            style={{ left: placed[path].x, top: placed[path].y,
              transform: moving ? `translate(${drag.dx}px,${drag.dy}px)` : undefined }}
            onDoubleClick={() => open(path)}
            onClick={event => { if (event.detail === 0) open(path); }}
            onContextMenu={event => {
              event.stopPropagation();
              focusDesktop();
              setSelected([path]);
              openMenu(event, [{ label: "Open", action: () => open(path) }]);
            }}>
            <img src={folderIcon} alt="" draggable={false} />
            <span>{name}</span>
          </button>
        );
      })}
      {drag?.moved && !drag.id && <div className="desktop-marquee" style={drag.box} />}
    </div>
  );
}
