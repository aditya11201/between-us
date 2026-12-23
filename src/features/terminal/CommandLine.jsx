import React, { useLayoutEffect, useRef, useState } from "react";

export const prompt = "user11201@between-us ~ % ";

export function CommandLine({ inputRef, value, readOnly, onEdit, onKeyDown }) {
  const [caret, setCaret] = useState(0);
  const marker = useRef(null);

  function syncSelection({ selectionStart, selectionEnd }) {
    setCaret(selectionStart === selectionEnd ? selectionStart : null);
  }

  useLayoutEffect(() => {
    syncSelection(inputRef.current);
  }, [inputRef, value]);

  useLayoutEffect(() => {
    if (caret !== null && document.activeElement === inputRef.current) {
      marker.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [caret, value, inputRef]);

  return (
    <div className="terminal-input-wrapper" style={{ "--prompt-width": prompt.length + "ch" }}>
      <span className="terminal-prompt">{prompt}</span>
      <textarea
        rows={1}
        ref={inputRef}
        value={value}
        maxLength={2000}
        readOnly={readOnly}
        aria-label="Terminal command input"
        onChange={event => onEdit(event.target.value.replace(/[\r\n]+/g, " "))}
        onSelect={event => syncSelection(event.currentTarget)}
        onKeyDown={onKeyDown}
        className="terminal-interactive-input"
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck="false"
      />
      <div className="terminal-mirror" aria-hidden="true">
        {value.slice(0, caret)}
        {caret !== null && <span className={caret === value.length ? "terminal-caret terminal-caret--end" : "terminal-caret"} ref={marker} />}
        {value.slice(caret)}{"\u200b"}
      </div>
    </div>
  );
}
