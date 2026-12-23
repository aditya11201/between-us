import { useEffect, useLayoutEffect, useRef } from "react";

function ownsScroll(target, root) {
  if (target.closest("input, textarea, [contenteditable], dialog, [role=menu]")) return true;
  for (let node = target; node && node !== root; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth && /auto|scroll/.test(window.getComputedStyle(node).overflowX)) return true;
  }
  return false;
}

export function useHistorySwipe(enabled, tabId, onNavigate) {
  const root = useRef(null);
  const navigate = useRef(onNavigate);
  useLayoutEffect(() => { navigate.current = onNavigate; }, [onNavigate]);

  useEffect(() => {
    if (!enabled) return;
    const node = root.current;
    let burst;

    function wheel(event) {
      const { deltaX, deltaY, timeStamp, target } = event;
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.altKey || event.deltaMode !== 0 || node.closest("[inert]")) {
        burst = null;
        return;
      }
      if (!deltaX && !deltaY) return;

      // Keep the entire momentum tail with the original scroll surface.
      if (!burst || timeStamp - burst.last > 180) {
        const horizontal = Math.abs(deltaX) > Math.abs(deltaY) * 1.5;
        burst = { owner: horizontal && !ownsScroll(target, node) ? "history" : "scroll", distance: 0 };
      }
      burst.last = timeStamp;
      if (burst.owner === "scroll") return;
      event.preventDefault();
      if (burst.owner === "consumed") return;
      burst.distance += deltaX;
      if (Math.abs(burst.distance) >= 80) {
        burst.owner = "consumed";
        navigate.current(burst.distance < 0 ? "back" : "forward");
      }
    }

    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [enabled, tabId]);

  return root;
}
