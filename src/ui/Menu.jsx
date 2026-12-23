import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { ContextMenu } from "./ContextMenu/ContextMenu";
import { MoreIcon } from "./icons.jsx";

// One function for memoised lists, which always runs the handler of the last render.
export function useStable(handler) {
  const latest = useRef(handler);
  useLayoutEffect(() => { latest.current = handler; });
  return useCallback((...args) => latest.current(...args), []);
}

export function useMenu(className) {
  const [menu, setMenu] = useState(null);
  const shown = useRef(false);
  const button = useRef(null);
  useLayoutEffect(() => { shown.current = Boolean(menu); });
  const close = useCallback(() => {
    // The button that opened the menu closes it with its own click.
    if (!window.event?.composedPath?.().includes(button.current)) setMenu(null);
  }, []);
  const open = useCallback((event, items, above = false) => {
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    const isButton = event.type === "click";
    if (isButton && shown.current) return setMenu(null);
    button.current = isButton ? target : null;
    target.focus({ preventScroll: true });
    const { left, top, bottom } = target.getBoundingClientRect();
    setMenu({
      above,
      x: isButton ? left : event.clientX || left,
      y: isButton ? (above ? top - 12 : bottom + 4) : event.clientY || bottom,
      items: items.map(item => item.action ? { ...item, action() {
        item.action();
        target.focus({ preventScroll: true });
      } } : item),
    });
  }, []);
  return [menu && <ContextMenu className={className} {...menu} onClose={close} />, open];
}

export function MenuButton({ label, items, above, menuClass, className = "", children = <MoreIcon />, ...props }) {
  const [menu, open] = useMenu(menuClass);
  return (
    <>
      <button type="button" className={className} aria-label={label} aria-haspopup="menu" aria-expanded={Boolean(menu)}
        onDoubleClick={event => event.stopPropagation()} onClick={event => open(event, items(), above)} {...props}>
        {children}
      </button>
      {menu}
    </>
  );
}
