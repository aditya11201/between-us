import React, { useCallback, useEffect, useRef, useState } from "react";
import { FiBookmark, FiCheck, FiCopy, FiGlobe, FiShare } from "react-icons/fi";

function supportsShare(url) {
  try {
    return typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ url }));
  } catch {
    return false;
  }
}

function SharePanel({ url, bookmarked, toggleBookmark, dismiss }) {
  const panel = useRef(null);
  const [status, setStatus] = useState("ready");
  const busy = status === "pending";

  useEffect(() => {
    panel.current.querySelector("button").focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (status === "manual") {
      const input = panel.current.querySelector("input");
      input.focus();
      input.select();
    }
    if (status !== "copied") return;
    const timer = setTimeout(dismiss, 1100);
    return () => clearTimeout(timer);
  }, [status, dismiss]);

  async function perform(action) {
    if (busy) return;
    setStatus("pending");
    try {
      if (action === "copy") {
        await navigator.clipboard.writeText(url);
        setStatus("copied");
      } else {
        await navigator.share({ url });
        if (panel.current) dismiss();
      }
    } catch (error) {
      if (!panel.current) return;
      if (action === "copy") setStatus("manual");
      else if (error?.name === "AbortError") dismiss();
      else setStatus("denied");
    }
  }

  function onKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    } else if (
      ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) &&
      event.target.tagName === "BUTTON"
    ) {
      event.preventDefault();
      const items = [...panel.current.querySelectorAll("button")];
      const next = items.indexOf(event.target) + (event.key === "ArrowDown" ? 1 : -1);
      items.at(event.key === "Home" ? 0 : event.key === "End" ? -1 : next % items.length).focus();
    }
  }

  // WebKit otherwise focuses the window shell before the button click is delivered.
  function focusAction(event) {
    const button = event.target.closest("button");
    if (!button || event.button !== 0) return;
    event.preventDefault();
    button.focus({ preventScroll: true });
  }

  return (
    <div
      className="sf-share__panel"
      role="dialog"
      aria-label="Share Link"
      ref={panel}
      onKeyDown={onKeyDown}
      onMouseDown={focusAction}
    >
      <header>
        <FiGlobe size={21} />
        <strong title={url}>{new URL(url).hostname}</strong>
      </header>
      <button
        type="button"
        aria-disabled={busy}
        onClick={() => {
          if (busy) return;
          toggleBookmark();
          dismiss();
        }}
      >
        <FiBookmark />
        {bookmarked ? "Remove Bookmark" : "Add Bookmark"}
      </button>
      <button type="button" aria-label="Copy Link" aria-disabled={busy} onClick={() => perform("copy")}>
        {status === "copied" ? <FiCheck /> : <FiCopy />}
        <span role="status">{status === "copied" ? "Copied" : "Copy Link"}</span>
      </button>
      {supportsShare(url) && (
        <button type="button" aria-disabled={busy} onClick={() => perform("share")}>
          <FiShare />
          Share…
        </button>
      )}
      {status === "denied" && <p role="alert">Sharing is unavailable. Use Copy Link instead.</p>}
      {status === "manual" && (
        <>
          <p role="alert">Copy the selected link manually.</p>
          <input aria-label="Link to copy" readOnly value={url} onFocus={(event) => event.target.select()} />
        </>
      )}
    </div>
  );
}

export function SafariShare({ active, url, bookmarked, toggleBookmark }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    if (!active) setOpen(false);
  }, [active]);

  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    const blur = () => {
      if (document.activeElement?.tagName === "IFRAME") setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("blur", blur);
    };
  }, [open]);

  const dismiss = useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="sf-share" ref={root} onPointerDown={(event) => event.stopPropagation()}>
      <button
        type="button"
        ref={trigger}
        className="sf__icon-btn"
        title="Share"
        aria-label="Share"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={!url}
        onClick={() => setOpen(!open)}
      >
        <FiShare size={17} />
      </button>
      {open && (
        <SharePanel url={url} bookmarked={bookmarked} toggleBookmark={toggleBookmark} dismiss={dismiss} />
      )}
    </div>
  );
}
