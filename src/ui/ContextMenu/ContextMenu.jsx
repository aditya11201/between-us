import React, { memo, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

function place(origin, size, limit) {
  const start = origin + size + 6 <= limit ? origin : origin - size;
  return Math.max(6, Math.min(start, limit - size - 6));
}

export const ContextMenu = memo(function ContextMenu({ x, y, above = false, items, onClose, className = '' }) {
  const menuRef = useRef(null);
  const previousFocus = useRef(null);
  const search = useRef({ prefix: '', time: 0 });

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const left = place(x, menu.offsetWidth, window.innerWidth);
    const top = above ? Math.max(6, y - menu.offsetHeight) : place(y, menu.offsetHeight, window.innerHeight);
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    menu.style.transformOrigin = (x - left) + 'px ' + (y - top) + 'px';
    if (!menu.contains(document.activeElement)) previousFocus.current = document.activeElement;
    (menu.querySelector('button:not(:disabled)') ?? menu).focus({ preventScroll: true });
    search.current = { prefix: '', time: 0 };
  }, [x, y, above, items]);

  useLayoutEffect(() => {
    function outside(event) {
      if (!menuRef.current.contains(event.target)) onClose();
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    window.addEventListener('between-us:lock', onClose);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('between-us:lock', onClose);
    };
  }, [onClose]);

  function handleKey(event) {
    if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    const { key, timeStamp } = event;
    const enabled = [...menuRef.current.querySelectorAll('button:not(:disabled)')];
    const index = enabled.indexOf(document.activeElement);
    let next;
    if (key === 'Escape' || key === 'Tab') {
      onClose();
      previousFocus.current?.focus({ preventScroll: true });
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      next = enabled.at((index + (key === 'ArrowUp' ? -1 : 1)) % enabled.length);
    } else if (key === 'Home' || key === 'End') {
      next = enabled.at(key === 'Home' ? 0 : -1);
    } else if (key.length === 1 && key !== ' ') {
      const char = key.toLocaleLowerCase();
      const prior = search.current;
      const prefix = timeStamp - prior.time < 650 && prior.prefix !== char ? prior.prefix + char : char;
      search.current = { prefix, time: timeStamp };
      const ordered = [...enabled.slice(index + 1), ...enabled.slice(0, index + 1)];
      next = ordered.find(row => row.firstElementChild.textContent.toLocaleLowerCase().startsWith(prefix));
    } else return;
    event.preventDefault();
    event.stopPropagation();
    next?.focus();
  }

  const menu = (
    <div
      ref={menuRef} role="menu" tabIndex={-1} onKeyDown={handleKey}
      className={`context-menu ${className}`}
      onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}
    >
      {items.map((item, index) => {
        if (item.type === 'divider') {
          return <div role="separator" key={index} className="context-menu__divider" />;
        }
        return (
          <button type="button" role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
            aria-checked={item.checked} disabled={item.disabled} tabIndex={-1}
            key={index}
            className={`context-menu__item ${item.disabled ? 'context-menu__item--disabled' : ''}`}
            onPointerMove={event => {
              if (!item.disabled && event.currentTarget !== document.activeElement) {
                event.currentTarget.focus({ preventScroll: true });
              }
            }}
            onClick={() => { item.action?.(); onClose(); }}
          >
            <span className="context-menu__label">{item.label}</span>
            {item.checked !== undefined && (
              <svg className="context-menu__check" viewBox="0 0 12 12" aria-hidden="true">
                {item.checked && <path d="M1.8 6.6l3 3.6 5.4-8.4" />}
              </svg>
            )}
            {item.shortcut && <span className="context-menu__shortcut">{item.shortcut}</span>}
            {item.submenu && (
              <svg className="context-menu__arrow" viewBox="0 0 16 16" fill="currentColor">
                <path d="M6 4l4 4-4 4V4z"/>
              </svg>
            )}
          </button>
        );
      })}
    </div>
  );

  // Escape transformed windows while keeping the menu inside the desktop's lock boundary.
  const desktop = document.querySelector('.desktop');
  return desktop ? createPortal(menu, desktop) : menu;
});

export default ContextMenu;
