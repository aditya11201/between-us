import { useState } from "react";

const key = "between-us.mail.drafts.v1";
const modes = ["new", "reply", "reply-all", "forward"];
const unavailable = "Storage unavailable. Draft changes will be lost on reload.";
let memoryOnly;

function restore() {
  if (memoryOnly) return memoryOnly;
  try {
    const { drafts, activeId } = JSON.parse(window.sessionStorage.getItem(key) || "{}");
    if (Array.isArray(drafts) && drafts.every(draft =>
      draft?.id && modes.includes(draft.mode) &&
      ["id", "to", "subject", "body"].every(field => typeof draft[field] === "string")
    ) && new Set(drafts.map(item => item.id)).size === drafts.length) {
      return { drafts, activeId };
    }
  } catch {
    // Storage can be blocked or contain a stale value.
  }
  return { drafts: [], activeId: null };
}

export function useMailDrafts() {
  const [session, setSession] = useState(restore);
  const [notice, setNotice] = useState(memoryOnly ? unavailable : "");
  const { drafts, activeId } = session;
  const draft = drafts.find(item => item.id === activeId);

  function persist(items, id, message = "") {
    const next = { drafts: items, activeId: id };
    setSession(next);
    try {
      window.sessionStorage.setItem(key, JSON.stringify(next));
      memoryOnly = null;
      setNotice(message);
    } catch {
      memoryOnly = next;
      setNotice(unavailable);
    }
  }

  function edit(item) {
    const existing = drafts.some(other => other.id === item.id);
    const items = existing
      ? drafts.map(other => other.id === item.id ? item : other)
      : [item, ...drafts.filter(other => other.to || other.subject || other.body)];
    persist(items, item.id, existing ? "Saved locally in this tab" : "");
  }

  function finish(discard = false) {
    if (!draft) return;
    const remove = discard || !(draft.to || draft.subject || draft.body);
    persist(remove ? drafts.filter(item => item !== draft) : drafts, null,
      remove ? "" : "Draft saved locally in this tab");
  }

  return { draft, drafts, edit, finish, notice };
}
