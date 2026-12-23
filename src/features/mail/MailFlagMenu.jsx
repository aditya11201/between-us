import { useLayoutEffect, useRef } from "react";
import { FiCheck, FiFlag } from "react-icons/fi";
import { FLAG_COLORS } from "./mailModel";

export function MailFlagMenu({ anchor, color, onChoose, onClose }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const menu = ref.current;
    const bounds = menu.parentElement.getBoundingClientRect();
    const rect = anchor.target.getBoundingClientRect();
    const left = (anchor.point?.x ?? rect.right - menu.offsetWidth) - bounds.left;
    const top = (anchor.point?.y ?? rect.bottom + 5) - bounds.top;
    menu.style.left = Math.max(6, Math.min(left, bounds.width - menu.offsetWidth - 8)) + "px";
    menu.style.top = Math.max(6, Math.min(top, bounds.height - menu.offsetHeight - 8)) + "px";
    (menu.querySelector('[aria-checked="true"]') ?? menu.querySelector("button")).focus({ preventScroll: true });

    const dismiss = event => {
      if (menu.contains(event.target)) return;
      if (anchor.target.matches(".mail__flag-picker") && anchor.target.contains(event.target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("between-us:lock", onClose);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("between-us:lock", onClose);
    };
  }, [anchor, onClose]);

  function navigate(event) {
    const items = [...ref.current.querySelectorAll("button:enabled")];
    const index = items.indexOf(document.activeElement);
    switch (event.key) {
      case "ArrowUp": items[(index + items.length - 1) % items.length].focus(); break;
      case "ArrowDown": items[(index + 1) % items.length].focus(); break;
      case "Home": items[0].focus(); break;
      case "End": items.at(-1).focus(); break;
      case "Escape":
      case "Tab":
        anchor.target.focus({ preventScroll: true });
        onClose();
        break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div ref={ref} className="mail__flag-menu" role="menu" aria-label="Flag" onKeyDown={navigate}>
      {FLAG_COLORS.map(name => (
        <button key={name} type="button" role="menuitemradio" aria-checked={color === name}
          onClick={() => onChoose(name)}>
          <FiFlag data-flag-color={name} aria-hidden="true" />
          {name}
          {color === name && <FiCheck aria-hidden="true" />}
        </button>
      ))}
      <button type="button" role="menuitem" disabled={!color} onClick={() => onChoose(null)}>
        Clear Flag
      </button>
    </div>
  );
}
