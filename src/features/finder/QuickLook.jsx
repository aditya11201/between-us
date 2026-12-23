import { useState } from "react";
import { FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";

export function QuickLook({ files, initialName, renderIcon, onClose }) {
  const [index, setIndex] = useState(() => Math.max(0, files.findIndex(file => file.name === initialName)));
  const file = files[index];
  const move = delta => setIndex(i => Math.min(files.length - 1, Math.max(0, i + delta)));

  function handleKey(event) {
    event.stopPropagation();
    switch (event.key) {
      case "Escape":
      case " ":
        if (!event.repeat) onClose();
        break;
      case "ArrowLeft": move(-1); break;
      case "ArrowRight": move(1); break;
      case "Tab": {
        const buttons = [...event.currentTarget.querySelectorAll('button:not([aria-disabled="true"])')];
        const current = buttons.indexOf(event.target);
        buttons[(current + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
        break;
      }
      default: return;
    }
    event.preventDefault();
  }

  return (
    <div className="finder-look" onClick={event => {
      if (event.target === event.currentTarget) onClose();
    }} onKeyDown={handleKey}>
      <section role="dialog" aria-modal="true" aria-label="Quick Look" tabIndex={-1}
        onClick={event => {
          // Safari does not focus clicked buttons. Keep Escape inside Quick Look.
          if (!event.currentTarget.contains(document.activeElement)) event.currentTarget.focus();
        }}>
        <header>
          <button autoFocus aria-label="Close Quick Look" onClick={onClose}><FiX /></button>
          {files.length > 1 && <>
            <button aria-label="Previous file" aria-disabled={!index} onClick={() => move(-1)}><FiChevronLeft /></button>
            <button aria-label="Next file" aria-disabled={index === files.length - 1} onClick={() => move(1)}><FiChevronRight /></button>
          </>}
          <strong aria-live="polite">{file.name}</strong>
          {files.length > 1 && <span>{index + 1} of {files.length}</span>}
        </header>
        {file.preview ? <pre key={file.name}>{file.preview}</pre> :
          <div>
            {renderIcon(file, 80)}
            <strong>{file.name}</strong>
            <span>{file.type === "app" ? "Application" : file.type}{file.size !== "--" && " · " + file.size}</span>
          </div>}
      </section>
    </div>
  );
}
