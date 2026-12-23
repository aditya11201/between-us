import { FiEdit, FiFolder, FiFolderPlus, FiSearch, FiSidebar } from "react-icons/fi";
import React, { useState, useContext, useRef, useLayoutEffect, useEffect } from "react";
import { WindowContext } from "@/windows";

const initialNotes = [
    {
      id: 1,
      title: "Histories",
      content: "Love arrives\nand in its train come ecstasies\nold memories of pleasure\nancient histories of pain.\nYet if we are bold,\nlove strikes away the chains of fear\nfrom our souls.",
      modified: "Today",
    },
    {
      id: 2,
      title: "Home",
      content: "I'm falling in love with you and I guess it scares me because from the very beginning, I told myself not to.\n\nPart of me,\n\nthe human part of me, is warning me to be careful, to not allow myself to feel this way, to protect myself\n\nfrom getting hurt.\n\nBut my soul... my soul feels like I am home, and there is no reason to lock the door because I am safe.\n",
      modified: "Today",
    },
    {
      id: 3,
      title: "Reason for Being",
      content: "I am a wanderer who has spent my life gazing at maps, while you are the north that keeps me from losing my way. Perhaps the universe is too vast to ever be possessed, yet somehow, every step I take always finds its way toward the same direction. Just as the sun never asks the Earth to revolve around it, you never asked me to make you the center of everything. And yet, without even realizing it, your name became the axis around which all my happiness revolves.",
      modified: "Today",
    },
    {
      id: 4,
      title: "1",
      content: `I know I’m not perfect, but I want to be everything you dream of. I want to be the man who understands you—not just the big things, but the small details, too. I want you to tell me what makes you happy, what makes you laugh, and what makes you feel safe. Teach me how to love you the way you want to be loved. I don’t want to assume I know what you need; I want to listen and learn.

Your happiness means everything to me, and I will never stop trying to be the man who brings it to you. I want to be the one who shows up for you, who gets it right, and who learns from his mistakes. I will always be ready to grow, to change, and to love you more deeply than I did yesterday.

Tell me your dreams, your desires, and your fears, and I promise I’ll be right here. You deserve to be loved in a way that feels right to you, and I’m willing to do whatever it takes to be the person you need, because you are my number one.`,
      modified: "Today",
    },
  ];

const sessionKey = "between-us.notes.v1";
let unsavedSession;

const all = "All Notes";
const main = "Notes";

function inFolder(note, folder) {
  return folder === all || (note.folderId ?? main) === folder;
}

function loadSession() {
  if (unsavedSession) return unsavedSession;
  const session = { activeId: 3, drafts: {}, folderId: all, folders: [all, main], created: [] };
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(sessionKey));
    if (Array.isArray(saved?.folders)) {
      for (const name of saved.folders) {
        if (typeof name === "string" && name.trim() && !session.folders.includes(name)) session.folders.push(name);
      }
    }
    if (session.folders.includes(saved?.folderId)) session.folderId = saved.folderId;
    if (Array.isArray(saved?.created)) {
      const ids = new Set(initialNotes.map(note => note.id));
      for (const note of saved.created) {
        if (!Number.isSafeInteger(note?.id) || ids.has(note.id)) continue;
        ids.add(note.id);
        const folderId = session.folders.includes(note.folderId) && note.folderId !== all ? note.folderId : main;
        session.created.push({ id: note.id, folderId });
      }
    }
    const notes = [...session.created, ...initialNotes];
    for (const { id } of notes) {
      if (typeof saved?.drafts?.[id] === "string") session.drafts[id] = saved.drafts[id];
    }
    const visible = notes.filter(note => inFolder(note, session.folderId));
    session.activeId = visible.find(note => note.id === saved?.activeId)?.id
      ?? visible.find(note => note.id === 3)?.id ?? visible[0]?.id ?? null;
  } catch {
    return session;
  }
  return session;
}

export function NotesContent() {
  const { onClose, onMinimize, onZoom, onTitlePointerDown } = useContext(WindowContext);
  const [session, setSession] = useState(loadSession);
  const { activeId, drafts, folderId, folders, created } = session;
  const root = useRef(null);
  const editor = useRef(null);
  const search = useRef(null);
  const toggle = useRef(null);
  const focusNew = useRef(false);
  const [wide, setWide] = useState(false);
  const [panel, setPanel] = useState("auto");
  const expanded = panel === "auto" ? wide : panel === "open";
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase();
  const notes = [...created, ...initialNotes].map(note => {
    const content = drafts[note.id] ?? note.content ?? "";
    const [first, second] = content.trim().split("\n", 2);
    return {
      ...note,
      content,
      title: note.title ?? (first || "New Note"),
      preview: (note.title ? first : second) || "No additional text",
      modified: drafts[note.id] !== undefined ? "Edited" : note.modified ?? "Today",
    };
  });
  const activeNote = notes.find(note => note.id === activeId);
  const matches = notes.filter(note => inFolder(note, folderId) &&
    [note.title, note.content].some(text => text.toLocaleLowerCase().includes(term))
  );

  useLayoutEffect(() => {
    if (document.activeElement === root.current.closest(".app-window--active")) {
      editor.current?.focus({ preventScroll: true });
    }
    if (!window.ResizeObserver) return;
    const observer = new window.ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 800));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (focusNew.current) {
      editor.current?.focus();
      root.current.querySelector(".notes-list").scrollTop = 0;
      focusNew.current = false;
    }
  }, [activeId]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(sessionKey, JSON.stringify(session));
      unsavedSession = undefined;
    } catch {
      unsavedSession = session;
    }
  }, [session]);

  function dismissOverlay() {
    if (!wide) setPanel("auto");
  }

  function selectFolder(name) {
    const members = notes.filter(note => inFolder(note, name));
    const selected = members.find(note => note.id === activeId) ?? members[0];
    setSession({
      ...session, activeId: selected?.id ?? null, folderId: name,
      folders: folders.includes(name) ? folders : [...folders, name],
    });
    setQuery("");
    setAdding(false);
    dismissOverlay();
    if (!wide || adding) toggle.current.focus();
  }

  function createNote() {
    const id = Math.max(...notes.map(note => note.id)) + 1;
    const note = { id, folderId: folderId === all ? main : folderId };
    setSession({ ...session, activeId: id, created: [note, ...created] });
    setQuery("");
    dismissOverlay();
    focusNew.current = true;
  }

  function selectNote(id) {
    setSession({ ...session, activeId: id });
    editor.current.focus();
    if (id !== activeId) editor.current.setSelectionRange(0, 0);
  }

  function updateContent(content) {
    const next = { ...drafts };
    if (content === initialNotes.find(note => note.id === activeId)?.content) delete next[activeId];
    else next[activeId] = content;
    setSession({ ...session, drafts: next });
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing) return;
    if ((event.metaKey || event.ctrlKey) && event.altKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      search.current.select();
    }
    if (event.key !== "Escape") return;
    if (adding || (!wide && expanded)) {
      setAdding(false);
      dismissOverlay();
      toggle.current.focus();
    } else if (query || event.target === search.current) {
      setQuery("");
      (editor.current ?? toggle.current).focus();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div className="notes" ref={root} data-folders={panel} onKeyDown={handleKey}>
      <div className="notes-titlebar" onPointerDown={event => {
        if (!event.target.closest("button, label, input")) onTitlePointerDown(event);
      }}>
        <div className="notes-leading">
          <div className="notes-traffic-lights">
            <button className="notes-traffic-light notes-traffic-light--close" onClick={onClose} title="Close" />
            <button className="notes-traffic-light notes-traffic-light--minimize" onClick={onMinimize} title="Minimize" />
            <button className="notes-traffic-light notes-traffic-light--zoom" onClick={onZoom} title="Zoom" />
          </div>
          <button aria-label="Add Folder" title="Add Folder" onClick={() => {
            if (!expanded) setPanel("open");
            setAdding(true);
          }}><FiFolderPlus /></button>
          <button ref={toggle} aria-label="Folders" title={expanded ? "Hide Folders" : "Show Folders"}
            aria-expanded={expanded} onClick={() => setPanel(expanded ? "closed" : "open")}><FiSidebar /></button>
        </div>
        <div className="notes-heading">
          <strong>{term ? "Search Results" : folderId}</strong>
          <small>{matches.length} {matches.length === 1 ? "note" : "notes"}</small>
        </div>
        <div className="notes-tools">
          <button aria-label="New Note" title="New Note" onClick={createNote}><FiEdit /></button>
          <label className="notes-search">
            <FiSearch aria-hidden="true" />
            <input ref={search} type="search" aria-label="Search Notes" placeholder="Search" value={query}
              onFocus={dismissOverlay} onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (!event.nativeEvent.isComposing && event.key === "Enter" && matches.length) {
                  event.preventDefault();
                  selectNote(matches[0].id);
                }
              }} />
          </label>
        </div>
      </div>
      <div className="notes-body">
        <div className="notes-folders">
          <small>Between Us</small>
          {folders.map(name => (
            <button key={name} className={`notes-folder${name === folderId ? " active" : ""}`}
              aria-pressed={name === folderId} onClick={() => selectFolder(name)}>
              <FiFolder /><span>{name}</span><small>{notes.filter(note => inFolder(note, name)).length}</small>
            </button>
          ))}
          {adding && <input autoFocus aria-label="Folder Name" placeholder="New Folder" maxLength={80}
            onBlur={() => setAdding(false)}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing || event.key !== "Enter") return;
              event.preventDefault();
              const name = event.currentTarget.value.trim();
              if (name) selectFolder(name);
            }} />}
        </div>
        <div className="notes-sidebar" onPointerDown={dismissOverlay}>
          <div className="notes-list">
            {!matches.length && <p className="notes-empty" role="status">{term ? "No Notes Found" : "No Notes"}</p>}
            {matches.map((note, index) => (
              <button type="button" aria-pressed={activeId === note.id} key={note.id}
                className={`notes-list-item ${activeId === note.id ? "active" : ""}`}
                onClick={() => selectNote(note.id)}
                onKeyDown={event => {
                  if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
                  event.preventDefault();
                  const next = index + (event.key === "ArrowUp" ? -1 : 1);
                  if (!matches[next]) return;
                  setSession({ ...session, activeId: matches[next].id });
                  event.currentTarget.parentElement.children[next].focus();
                }}>
                <span className="notes-item-title">{note.title}</span>
                <span className="notes-item-meta">
                  <span className="notes-item-modified">{note.modified}</span>
                  <span className="notes-item-preview" aria-hidden="true">{note.preview}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="notes-detail" onPointerDown={dismissOverlay}>
          {activeNote ? <>
            <small>{activeNote.modified}</small>
            {!activeNote.folderId && <h2>{activeNote.title}</h2>}
            <textarea className="notes-editor" ref={editor} data-initial-focus=""
              aria-label={activeNote.title} value={activeNote.content}
              onChange={event => updateContent(event.target.value)} placeholder="Start writing..." />
          </> : <p className="notes-empty">No Note Selected</p>}
        </div>
      </div>
    </div>
  );
}
