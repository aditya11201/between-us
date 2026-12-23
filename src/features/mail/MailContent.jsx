import { useAppCommands } from "@/core/appCommands";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FiArchive,
  FiBell,
  FiChevronDown,
  FiChevronRight,
  FiChevronLeft,
  FiCornerUpLeft,
  FiCornerUpRight,
  FiEdit3,
  FiFileText,
  FiFilter,
  FiFlag,
  FiFolder,
  FiInbox,
  FiLock,
  FiMoreHorizontal,
  FiMove,
  FiSearch,
  FiSend,
  FiShoppingCart,
  FiSidebar,
  FiTag,
  FiTerminal,
  FiTrash,
  FiTrash2,
  FiUser,
  FiUsers,
} from "react-icons/fi";
import { MailFlagMenu } from "./MailFlagMenu";
import { useMailDrafts } from "./useMailDrafts";
import { useWindowManager } from "@/core/providers";
import { WindowContext } from "@/windows";
import firstMetFriendsSincePhotoUrl from "@/assets/images/first-met-friends-since-photo.png";
import firstMetMemoryPhotoUrl from "@/assets/images/first-met-memory-photo.png";
import messageForYouPhotoUrl from "@/assets/images/message-for-you-photo.png";
import { CATEGORIES, MAILBOX_GROUPS, createInitialMessages } from "./mailData";
import {
  formatMessageDetailTime,
  formatMessageListTime,
  getMailboxCount,
  getMessageById,
  getVisibleMessages,
  loadSentMessages,
  moveMessage,
  saveSentMessages,
  setMessageUnread,
  FLAG_COLORS,
  getFlagColor,
  setMessageFlag,
} from "./mailModel";
import { getLockedMailState } from "./mailLock.js";
import { decryptImportantMail, fetchImportantMailEnvelope } from "./mailCrypto.js";
import {
  BONUS_DEFAULT_VOLUME,
  BONUS_SONG_ID,
} from "@/features/music/bonusSyncModel.js";
import { prewarmBonusCatStory } from "@/features/music/bonusSyncCoordinator.js";

const MAILBOX_ICONS = {
  inbox: FiInbox,
  flag: FiFlag,
  draft: FiFileText,
  sent: FiSend,
  junk: FiTrash2,
  trash: FiTrash,
  archive: FiArchive,
  folder: FiFolder,
};

const CATEGORY_ICONS = {
  person: FiUser,
  cart: FiShoppingCart,
  news: FiBell,
  megaphone: FiTag,
};

const MOVE_TARGETS = [
  { id: "inbox", label: "Inbox" },
  { id: "archive", label: "Archive" },
  { id: "trash", label: "Trash" },
  { id: "junk", label: "Junk" },
];

const COMPOSE_LABELS = {
  new: "New Message",
  reply: "Reply",
  "reply-all": "Reply All",
  forward: "Forward",
};

const SPOILER_PHOTOS = {
  "first-met-memory": firstMetMemoryPhotoUrl,
  "first-met-friends-since": firstMetFriendsSincePhotoUrl,
};

let nextSurpriseRunId = 0;

function getInitials(sender) {
  return sender
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function getSenderAddress(sender) {
  return `${sender.toLowerCase().replace(/[^a-z0-9]+/g, "")}@example.com`;
}

function renderLinks(text, keyPrefix) {
  return text.split(/(\[[^\]]*\]\([^)]*\))/g).map((part, index) => {
    const match = /^\[([^\]]*)\]\(([^)]*)\)$/.exec(part);
    if (!match) {
      return part;
    }
    return (
      <a key={`link-${keyPrefix}-${index}`} href={match[2]} target="_blank" rel="noreferrer">
        {match[1]}
      </a>
    );
  });
}

function renderFormattedInline(text) {
  const lines = text.split("\n");
  const nodes = [];

  lines.forEach((line, lineIndex) => {
    if (lineIndex > 0) {
      nodes.push(<br key={`br-${lineIndex}`} />);
    }

    const parts = line.split(/(\*\*(?:(?!\*\*).)+?\*\*|\*[^*]+?\*)/g);
    parts.forEach((part, partIndex) => {
      const partKey = `${lineIndex}-${partIndex}`;
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        const content = part.slice(2, -2);
        nodes.push(<strong key={`strong-${partKey}`}>{renderLinks(content, partKey)}</strong>);
      } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        const content = part.slice(1, -1);
        nodes.push(<em key={`em-${partKey}`}>{renderLinks(content, partKey)}</em>);
      } else if (part) {
        nodes.push(renderLinks(part, partKey));
      }
    });
  });

  return nodes;
}

function SpoilerPhoto({ photo, isRevealed, onReveal }) {
  const src = SPOILER_PHOTOS[photo.key];
  if (!src) return null;

  return (
    <div className={`mail__spoiler-photo${isRevealed ? " is-revealed" : ""}`}>
      <img
        alt={isRevealed ? photo.alt : ""}
        aria-hidden={isRevealed ? undefined : "true"}
        className="mail__spoiler-photo-img"
        height={photo.height}
        src={src}
        width={photo.width}
      />
      {!isRevealed && (
        <div className="mail__reveal-overlay">
          <button
            type="button"
            className="mail__reveal-button"
            aria-label={photo.revealAriaLabel || "Reveal hidden photo"}
            onClick={onReveal}
          >
            {photo.revealLabel || "Reveal"}
          </button>
        </div>
      )}
    </div>
  );
}

function SurpriseCard({ surprise, defaultLabel, isRevealed, onReveal, onLaunch }) {
  return (
    <section
      className={`mail__surprise-card mail__spoiler-card${isRevealed ? " is-revealed" : ""}`}
      aria-label={isRevealed ? surprise.title : "Hidden surprise"}
    >
      {isRevealed ? (
        <div className="mail__spoiler-card-inner">
          <div className="mail__surprise-icon" aria-hidden="true">
            <FiTerminal />
          </div>
          <div className="mail__surprise-copy">
            <div className="mail__surprise-title">
              {surprise.title}
            </div>
            <div className="mail__surprise-subtitle">
              {surprise.subtitle}
            </div>
          </div>
          <button
            type="button"
            className="mail__button mail__button--primary mail__surprise-button"
            onClick={onLaunch}
          >
            {surprise.buttonLabel || defaultLabel}
          </button>
        </div>
      ) : (
        <>
          <div className="mail__spoiler-card-content" aria-hidden="true">
            <div className="mail__surprise-icon">
              <FiTerminal />
            </div>
            <div className="mail__surprise-copy">
              <div className="mail__surprise-title">
                Hidden Surprise
              </div>
              <div className="mail__surprise-subtitle">
                Click Reveal to uncover this surprise
              </div>
            </div>
            <span className="mail__button mail__button--primary mail__surprise-button mail__spoiler-placeholder-button">
              Locked
            </span>
          </div>
          <div className="mail__reveal-overlay">
            <button
              type="button"
              className="mail__reveal-button"
              aria-label="Reveal surprise action"
              onClick={onReveal}
            >
              {surprise.revealLabel || "Reveal"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function MailContent({ onClose, onMinimize, onMaximize, openApp }) {
  const { onTitlePointerDown } = useContext(WindowContext);
  const { windows, activeWin, minimizedApps } = useWindowManager();
  const mailRef = useRef(null);
  const wasNarrow = useRef(false);
  const [messages, setMessages] = useState(() => [
    ...loadSentMessages(window.localStorage),
    ...createInitialMessages(),
  ]);
  const [importantUnlocked, setImportantUnlocked] = useState(false);
  const [showUnlockDialog, setShowUnlockDialog] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [isUnlockBusy, setIsUnlockBusy] = useState(false);
  const [importantMessageIds, setImportantMessageIds] = useState([]);
  const session = useMailDrafts();
  const { drafts, notice } = session;
  // Never autosave protected replies or forwarded content to browser storage.
  const [privateDraft, setPrivateDraft] = useState(null);
  const draft = privateDraft ?? session.draft;
  const edit = (item) => item.private ? setPrivateDraft(item) : session.edit(item);
  const finish = (discard) => privateDraft ? setPrivateDraft(null) : session.finish(discard);
  const unlockRequest = useRef(0);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [mailboxId, setMailboxId] = useState(draft ? "drafts" : "inbox");
  const confirmDiscard = useRef(null);
  const isDrafts = mailboxId === "drafts" || mailboxId === "account-drafts";
  const [categoryId, setCategoryId] = useState("primary");
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [flagFilter, setFlagFilter] = useState("");
  const [lastFlag, setLastFlag] = useState("Orange");
  const [flagMenu, setFlagMenu] = useState(null);
  const closeFlagMenu = useCallback(() => setFlagMenu(null), []);
  const [selectedId, setSelectedId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [promoVisible, setPromoVisible] = useState(true);
  const [sendError, setSendError] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [pane, setPane] = useState("detail");
  const [isNarrow, setIsNarrow] = useState(false);
  const [revealedSpoilerPhotos, setRevealedSpoilerPhotos] = useState({});
  const [revealedSurprises, setRevealedSurprises] = useState({});
  const [revealedPreviews, setRevealedPreviews] = useState({});
  const mailWindow = windows.find((window) => window.id === "mail");
  const isMailActive = activeWin === "mail";
  const isMaximized = mailWindow?.isMaximized ?? (mailWindow?.x === 0 && mailWindow?.y === 28);
  const maximizeLabel = isMaximized ? "Restore Mail window" : "Maximize Mail window";

  const activeMailbox = MAILBOX_GROUPS
    .flatMap((group) => group.items)
    .find((item) => item.id === mailboxId);
  const activeCategory = CATEGORIES.find((category) => category.id === categoryId);
  const draftRows = drafts.map(item => ({
    id: item.id,
    mailbox: mailboxId,
    sender: item.to || "No recipient",
    subject: item.subject || "(No subject)",
    preview: item.body,
    time: COMPOSE_LABELS[item.mode],
  }));
  const visibleMessages = getVisibleMessages(isDrafts ? [...draftRows, ...messages] : messages, {
    mailboxId,
    categoryId: isDrafts ? null : categoryId,
    query,
    flagColor: flagFilter,
    unreadOnly: !isDrafts && unreadOnly,
  });
  const selectedMessage = getMessageById(visibleMessages, selectedId);
  const flagTarget = flagMenu && getMessageById(visibleMessages, flagMenu.id);
  useEffect(() => {
    if (!isMailActive || !flagTarget || minimizedApps.has("mail")) closeFlagMenu();
  }, [isMailActive, flagTarget, minimizedApps, closeFlagMenu]);
  const selectedIsVisible = Boolean(selectedMessage);
  const unreadCount = visibleMessages.filter((message) => message.unread).length;

  const clearSelection = () => {
    setSelectedId(null);
    setMoreOpen(false);
    setMoveOpen(false);
  };

  const clearUnlockDialog = () => {
    unlockRequest.current++;
    setIsUnlockBusy(false);
    setShowUnlockDialog(false);
    setUnlockPassword("");
    setUnlockError("");
  };

  const lockImportant = () => {
    clearUnlockDialog();
    if (mailboxId !== "important" && !importantUnlocked) return;

    if (importantMessageIds.length > 0) {
      setMessages((current) => current.filter(
        (message) => !importantMessageIds.includes(message.id),
      ));
      setImportantMessageIds([]);
    }

    const lockedState = getLockedMailState();
    setImportantUnlocked(lockedState.importantUnlocked);
    setMailboxId((current) => current === "important" ? "inbox" : current);
    setSelectedId(lockedState.selectedId);
    setPrivateDraft(null);
    setQuery(lockedState.query);
    setUnlockError(lockedState.unlockError);
    setRevealedSpoilerPhotos(lockedState.revealedSpoilerPhotos);
    setRevealedSurprises(lockedState.revealedSurprises);
    setRevealedPreviews(lockedState.revealedPreviews);
  };

  useEffect(() => {
    if (!showUnlockDialog && !importantUnlocked) return;
    if (minimizedApps.has("mail")) {
      lockImportant();
      return;
    }
    window.addEventListener("between-us:lock", lockImportant);
    return () => window.removeEventListener("between-us:lock", lockImportant);
  }, [showUnlockDialog, importantUnlocked, minimizedApps, mailboxId, importantMessageIds]);

  const submitImportantUnlock = async (event) => {
    event.preventDefault();
    if (isUnlockBusy) return;
    if (!unlockPassword) {
      setUnlockError("Incorrect password");
      return;
    }

    const request = ++unlockRequest.current;
    setIsUnlockBusy(true);
    try {
      const envelope = await fetchImportantMailEnvelope();
      const decryptedMessages = await decryptImportantMail(envelope, unlockPassword);
      if (request !== unlockRequest.current) return;
      if (!decryptedMessages) {
        setUnlockError("Incorrect password");
        return;
      }

      setMessages((current) => [...current, ...decryptedMessages]);
      setImportantMessageIds(decryptedMessages.map((message) => message.id));
      setImportantUnlocked(true);
      setUnlockPassword("");
      setUnlockError("");
      setShowUnlockDialog(false);
      setMailboxId("important");
      clearSelection();
    } catch {
      if (request !== unlockRequest.current) return;
      setUnlockError("Could not reach the Important mailbox. Check your connection and try again.");
    } finally {
      if (request === unlockRequest.current) setIsUnlockBusy(false);
    }
  };

  useEffect(() => {
    if (!showUnlockDialog) return;
    const dismiss = event => {
      if (event.key === "Escape" && isMailActive) clearUnlockDialog();
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [showUnlockDialog, isMailActive]);

  useEffect(() => {
    if (selectedId && !selectedIsVisible) clearSelection();
  }, [selectedId, selectedIsVisible]);
  useEffect(() => {
    saveSentMessages(messages, window.localStorage);
  }, [messages]);

  useEffect(() => {
    const element = mailRef.current;
    if (!element) return undefined;

    const mediaQuery = window.matchMedia("(max-width: 980px)");
    const updateNarrow = (width = element.getBoundingClientRect().width) => {
      if (!width) return;
      setCompact(width <= 700);
      const nextNarrow = width <= 980 || mediaQuery.matches;
      setIsNarrow(nextNarrow);
      if (nextNarrow && !wasNarrow.current) setSidebarCollapsed(true);
      wasNarrow.current = nextNarrow;
    };

    updateNarrow();
    const observer = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(([entry]) => updateNarrow(entry.contentRect.width));
    const onMediaChange = () => updateNarrow();
    observer?.observe(element);
    mediaQuery.addEventListener?.("change", onMediaChange);

    return () => {
      observer?.disconnect();
      mediaQuery.removeEventListener?.("change", onMediaChange);
    };
  }, []);

  useEffect(() => {
    if (!moreOpen && !moveOpen) return undefined;

    const closeMenusOnOutsideClick = (event) => {
      if (!event.target.closest?.(".mail__menu-wrap")) {
        setMoreOpen(false);
        setMoveOpen(false);
      }
    };
    document.addEventListener("mousedown", closeMenusOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeMenusOnOutsideClick);
  }, [moreOpen, moveOpen]);

  const showDetail = compact && pane === "detail" && Boolean(selectedMessage || draft);
  const pendingFocus = useRef(null);
  useLayoutEffect(() => {
    const selector = pendingFocus.current;
    pendingFocus.current = null;
    if (selector && isMailActive) {
      const mail = mailRef.current;
      (mail.querySelector(selector) ?? mail.querySelector(".mail__messages"))?.focus();
    }
  });

  const backToList = () => {
    if (privateDraft) {
      setPrivateDraft(null);
    } else if (draft && !isDrafts) {
      setMailboxId("drafts");
      setQuery("");
    }
    setPane("list");
    setMoreOpen(false);
    setMoveOpen(false);
    pendingFocus.current = ".mail__message.is-selected";
  };

  const handleEscape = (event) => {
    if (showUnlockDialog || !isMailActive || event.key !== "Escape" || event.nativeEvent.isComposing || event.defaultPrevented) return;
    if (moreOpen || moveOpen) {
      mailRef.current.querySelector('.mail__menu-wrap [aria-expanded="true"]')?.focus();
      setMoreOpen(false);
      setMoveOpen(false);
    } else if (showDetail && !event.target.closest("dialog")) {
      backToList();
    } else if (isMaximized && !event.target.closest("input, textarea, dialog, [contenteditable]")) {
      onMaximize();
    }
  };

  const selectMailbox = (nextMailboxId, discard = false) => {
    finish(discard);
    if (nextMailboxId === "important" && !importantUnlocked) {
      setUnlockError("");
      setShowUnlockDialog(true);
      return;
    }

    if (mailboxId === "important" && nextMailboxId !== "important") {
      lockImportant();
    }

    clearUnlockDialog();
    setMailboxId(nextMailboxId);
    setFlagFilter("");
    if (isNarrow) setSidebarCollapsed(true);
    if (nextMailboxId === "drafts" || nextMailboxId === "account-drafts") setQuery("");
    clearSelection();
  };

  const selectCategory = (nextCategoryId) => {
    setCategoryId(nextCategoryId);
    clearSelection();
  };

  const toggleUnreadOnly = () => {
    setUnreadOnly((current) => !current);
    clearSelection();
  };

  const selectMessage = (id, open = true) => {
    if (compact && open && !drafts.some(item => item.id === id)) {
      pendingFocus.current = ".mail__back";
    }
    setPane(open ? "detail" : "list");
    const local = drafts.find(item => item.id === id);
    if (local) {
      clearSelection();
      edit(local);
      return;
    }
    finish();
    setSelectedId(id);
    setMessages((current) => setMessageUnread(current, id, false));
    setRevealedPreviews((current) => (current[id] ? current : { ...current, [id]: true }));
  };

  const updateSelected = (transition) => {
    if (!selectedId) return;
    setMessages((current) => transition(current, selectedId));
  };

  function openFlags(event, message) {
    event.preventDefault();
    event.stopPropagation();
    setMoveOpen(false);
    setMoreOpen(false);
    setFlagMenu({
      id: message.id,
      target: event.currentTarget,
      point: event.type === "contextmenu" && (event.clientX || event.clientY)
        ? { x: event.clientX, y: event.clientY } : null,
    });
  }

  function applyFlag(id, color) {
    setMessages(current => setMessageFlag(current, id, color));
    if (color) setLastFlag(color);
    closeFlagMenu();
    const leavesList = mailboxId === "flagged" && (!color || (flagFilter && color !== flagFilter));
    if (leavesList && id === selectedId) {
      const index = visibleMessages.findIndex(item => item.id === id);
      const next = visibleMessages[index + 1] ?? visibleMessages[index - 1];
      setSelectedId(next?.id ?? null);
      if (!next) setPane("list");
      if (!showDetail || !next) pendingFocus.current = ".mail__message.is-selected";
    } else if (leavesList) {
      pendingFocus.current = ".mail__messages";
    } else {
      flagMenu?.target.focus({ preventScroll: true });
    }
  }

  const moveSelected = (mailbox) => {
    if (!selectedId) return;
    setMessages((current) => moveMessage(current, selectedId, mailbox));
    clearSelection();
  };

  const setSelectedRead = (unread) => {
    updateSelected((current, id) => setMessageUnread(current, id, unread));
    setMoreOpen(false);
  };

  const openCompose = (mode = "new") => {
    setPane("detail");
    const message = selectedMessage;
    const prefix = mode === "reply" || mode === "reply-all" ? "Re: " : "Fwd: ";
    const senderAddress = message?.senderEmail
      || (message?.sender ? getSenderAddress(message.sender) : "sender@example.com");

    if (mode === "new") setPrivateDraft(null);
    edit({
      id: crypto.randomUUID?.() ?? `draft-${Date.now()}`,
      mode,
      private: mode !== "new" && importantMessageIds.includes(message?.id),
      to: mode === "new" || mode === "forward" ? "" : senderAddress,
      subject: mode === "new" ? "" : `${prefix}${message?.subject || ""}`,
      body: mode === "forward" ? `\n\n--- Forwarded message ---\n${message?.body || ""}` : "",
    });
    setSendError("");
    setMoreOpen(false);
    setMoveOpen(false);
  };

  useAppCommands("mail", {
    "New Message": () => openCompose(),
    Reply: selectedMessage && (() => openCompose("reply")),
    "Reply All": selectedMessage && (() => openCompose("reply-all")),
    Forward: selectedMessage && (() => openCompose("forward")),
  });

  const closeCompose = (discard = false) => {
    if (discard && selectedMessage) {
      finish(true);
      return;
    }
    setPane("list");
    if (privateDraft) setPrivateDraft(null);
    else selectMailbox("drafts", discard);
    setQuery("");
    clearSelection();
    pendingFocus.current = '[aria-label="Compose new message"]';
  };

  const handleSend = (event) => {
    event.preventDefault();
    if (!draft) return;

    const senderEmail = "user11201@gmail.com";
    const sentAt = new Date().toISOString();
    const message = {
      id: globalThis.crypto.randomUUID(),
      localSent: true,
      mailbox: "sent",
      category: "primary",
      sender: senderEmail,
      senderEmail,
      sentAt,
      subject: draft.subject.trim(),
      preview: draft.body.trim().replace(/\s+/g, " "),
      body: draft.body,
      to: draft.to.trim(),
      toName: draft.to.trim(),
      unread: false,
      flagged: false,
    };
    const sentMessages = [...messages.filter((item) => item.sentAt), message];

    if (!saveSentMessages(sentMessages, window.localStorage)) {
      setSendError("Could not save in this browser. No email was sent.");
      return;
    }

    selectMailbox("sent", true);
    setMessages((current) => [message, ...current]);
    setCategoryId("primary");
    setQuery("");
    setUnreadOnly(false);
    setSelectedId(message.id);
    setSendError("");
  };

  const handleMessageKeyDown = (event) => {
    if (!visibleMessages.length) return;

    if (event.key === "Enter") {
      const focusedRow = event.target.closest('[role="option"]');
      const focusedId = focusedRow?.dataset.messageId ?? selectedId;
      const focusedMessage = visibleMessages.find((message) => message.id === focusedId);
      if (focusedMessage) {
        event.preventDefault();
        selectMessage(focusedMessage.id);
      }
      return;
    }

    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

    event.preventDefault();
    const focusedRow = event.target.closest('[role="option"]');
    const activeId = focusedRow?.dataset.messageId ?? draft?.id ?? selectedId;
    const activeIndex = visibleMessages.findIndex((message) => message.id === activeId);
    const currentIndex = activeIndex === -1
      ? event.key === "ArrowDown" ? -1 : 0
      : activeIndex;
    const nextIndex = event.key === "ArrowDown"
      ? Math.min(visibleMessages.length - 1, currentIndex + 1)
      : Math.max(0, currentIndex - 1);
    const nextMessage = visibleMessages[nextIndex];

    selectMessage(nextMessage.id, !compact);
    event.currentTarget
      .querySelector(`[data-message-id="${nextMessage.id}"]`)
      ?.focus();
  };

  const handleMailClose = () => {
    lockImportant();
    onClose();
  };

  const handleMailMinimize = () => {
    lockImportant();
    onMinimize();
  };
  const searchField = (
    <label className="mail__search">
      <span className="mail__visually-hidden">Search Mail</span>
      <FiSearch aria-hidden="true" />
      <input
        type="search"
        name="search"
        autoComplete="off"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          clearSelection();
        }}
        placeholder="Search…"
        aria-label="Search Mail"
      />
    </label>
  );

  return (
    <div
      ref={mailRef}
      onKeyDown={handleEscape}
      className={[
        "mail",
        isNarrow ? "mail--narrow" : "",
        compact ? "mail--compact" : "",
        showDetail ? "mail--reading" : "",
        sidebarCollapsed ? "mail--sidebar-collapsed" : "",
        isMaximized ? "mail--maximized" : "",
      ].filter(Boolean).join(" ")}
    >
      <header
        className="mail__window-header"
        onPointerDown={(event) => {
          if (!event.target.closest(".mail__traffic-light")) onTitlePointerDown(event);
        }}
      >
        <div className="mail__traffic-lights">
          <button
            type="button"
            className="mail__traffic-light mail__traffic-light--close"
            onClick={handleMailClose}
            aria-label="Close Mail window"
            title="Close Mail window"
          />
          <button
            type="button"
            className="mail__traffic-light mail__traffic-light--minimize"
            onClick={handleMailMinimize}
            aria-label="Minimize Mail window"
            title="Minimize Mail window"
          />
          <button
            type="button"
            className="mail__traffic-light mail__traffic-light--maximize"
            onClick={() => {
              onMaximize();
            }}
            aria-label={maximizeLabel}
            title={maximizeLabel}
          />
        </div>
        <span className="mail__window-header__title">Mail</span>
      </header>

      {flagTarget && (
        <MailFlagMenu anchor={flagMenu} color={getFlagColor(flagTarget)}
          onChoose={color => applyFlag(flagTarget.id, color)} onClose={closeFlagMenu} />
      )}
      {showUnlockDialog && (
        <div className="mail__lock-backdrop">
          <section
            className="mail__lock-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mail-lock-title"
          >
            <FiLock className="mail__lock-icon" aria-hidden="true" />
            <h2 id="mail-lock-title">Important is locked</h2>
            <p>Enter the password to open this mailbox.</p>
            <form onSubmit={submitImportantUnlock}>
              <label htmlFor="mail-password">Mail password</label>
              <input
                id="mail-password"
                name="password"
                type="password"
                value={unlockPassword}
                onChange={(event) => {
                  setUnlockPassword(event.target.value);
                  setUnlockError("");
                }}
                autoFocus
                autoComplete="off"
              />
              {unlockError && <p className="mail__lock-error" role="alert">{unlockError}</p>}
              <div className="mail__lock-actions">
                <button
                  type="button"
                  className="mail__button"
                  onClick={clearUnlockDialog}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="mail__button mail__button--primary"
                  disabled={isUnlockBusy}
                >
                  {isUnlockBusy ? "Checking..." : "Unlock Important"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <div className="mail__layout">
        <aside className="mail__sidebar" aria-label="Mailboxes">
        <header
          className="mail__titlebar"
          onPointerDown={(event) => {
            if (!event.target.closest("button")) onTitlePointerDown(event);
          }}
        >
          <button
            type="button"
            className="mail__sidebar-toggle mail__icon-button"
            onClick={() => setSidebarCollapsed((current) => !current)}
            aria-label={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="mail-sidebar-content"
            title={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
          >
            <FiSidebar aria-hidden="true" />
          </button>
        </header>

        <div id="mail-sidebar-content" className="mail__sidebar-scroll">
          {MAILBOX_GROUPS.map((group) => (
            <section className="mail__group" key={group.label}>
              <h2 className="mail__group-label">
                <button aria-expanded={!collapsedGroups[group.label]}
                  onClick={() => setCollapsedGroups(groups => ({ ...groups, [group.label]: !groups[group.label] }))}>
                  {group.label}<FiChevronRight aria-hidden="true" />
                </button>
              </h2>
              {!collapsedGroups[group.label] && group.items.map((item) => {
                const Icon = MAILBOX_ICONS[item.icon] || FiFolder;
                const isSelected = item.id === mailboxId;
                const count = getMailboxCount(messages, item.id)
                  + (item.icon === "draft" ? drafts.length : 0);
                const showCount = count > 0 && (item.id !== "important" || importantUnlocked);

                return (
                  <button
                    type="button"
                    className={`mail__nav-item${isSelected ? " is-selected" : ""}`}
                    key={item.id}
                    onClick={() => selectMailbox(item.id)}
                    aria-current={isSelected ? "page" : undefined}
                    title={item.label}
                  >
                    <span className="mail__nav-caret" aria-hidden="true">
                      {item.disclosure && <FiChevronRight />}
                    </span>
                    <span className="mail__nav-icon" aria-hidden="true">
                      <Icon />
                    </span>
                    <span className="mail__nav-label">{item.label}</span>
                    {showCount && <span className="mail__nav-count">{count}</span>}
                  </button>
                );
              })}
            </section>
          ))}
        </div>

        </aside>

        <section className="mail__list-col" aria-label="Mail message list">
        <header className="mail__list-header" onPointerDown={onTitlePointerDown}>
          <div className="mail__list-heading">
            <div className="mail__list-title">{activeMailbox?.label}</div>
            <div className="mail__list-sub">
              {isDrafts ? "Local" : mailboxId === "flagged" ? flagFilter || "All Flags" : activeCategory?.label} · {visibleMessages.length} messages, {unreadCount} unread
            </div>
          </div>
          {compact && searchField}
          <div className="mail__list-actions">
            {compact && (
              <button type="button" className="mail__icon-button" aria-label="Compose new message" onClick={() => openCompose()}>
                <FiEdit3 aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="mail__sidebar-restore mail__icon-button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Show sidebar"
              aria-expanded={!sidebarCollapsed}
              aria-controls="mail-sidebar-content"
              title="Show sidebar"
            >
              <FiSidebar aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`mail__icon-button${unreadOnly ? " is-on" : ""}`}
              onClick={toggleUnreadOnly}
              disabled={isDrafts}
              aria-label="Show unread messages only"
              aria-pressed={unreadOnly}
              title="Show unread messages only"
            >
              <FiFilter aria-hidden="true" />
            </button>
            {mailboxId === "important" && importantUnlocked && (
              <button
                type="button"
                className="mail__icon-button"
                onClick={lockImportant}
                aria-label="Lock Important mailbox"
                title="Lock Important mailbox"
              >
                <FiLock aria-hidden="true" />
              </button>
            )}
            <div className="mail__menu-wrap">
              <button
                type="button"
                className="mail__icon-button"
                onClick={() => {
                  setMoreOpen((current) => !current);
                  setMoveOpen(false);
                }}
                aria-label="More list options"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                title="More list options"
              >
                <FiMoreHorizontal aria-hidden="true" />
              </button>
              {moreOpen && (
                <div className="mail__menu" role="menu" aria-label="More message actions">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!selectedMessage}
                    onClick={() => setSelectedRead(!selectedMessage?.unread)}
                  >
                    {selectedMessage?.unread ? "Mark as Read" : "Mark as Unread"}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPromoVisible((current) => !current);
                      setMoreOpen(false);
                    }}
                  >
                    {promoVisible ? "Hide Categories" : "Show Categories"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {mailboxId === "flagged" ? (
          <select className="mail__flag-filter" aria-label="Filter by flag color" value={flagFilter}
            onChange={event => setFlagFilter(event.target.value)}>
            <option value="">All Flags</option>
            {FLAG_COLORS.map(name => <option key={name}>{name}</option>)}
          </select>
        ) : !isDrafts && <div className="mail__pills" role="group" aria-label="Mail categories">
          {CATEGORIES.map((category) => {
            const Icon = CATEGORY_ICONS[category.icon] || FiTag;
            const isSelected = category.id === categoryId;

            return (
              <button
                type="button"
                className="mail__pill"
                key={category.id}
                onClick={() => selectCategory(category.id)}
                aria-label={category.label}
                aria-pressed={isSelected}
                title={category.label}
              >
                <Icon aria-hidden="true" />
                <span className="mail__pill-label">{category.label}</span>
              </button>
            );
          })}
        </div>}

        {!isDrafts && mailboxId !== "flagged" && promoVisible && (
          <aside className="mail__promo">
            <h2>Mail Categories</h2>
            <p>Find the messages that matter most in Primary and organize everything else.</p>
            <p className="mail__promo-muted">Turn this off anytime from the options menu.</p>
            <div className="mail__promo-actions">
              <button
                type="button"
                className="mail__button mail__button--primary"
                onClick={() => setPromoVisible(false)}
              >
                Try Categories
              </button>
              <button
                type="button"
                className="mail__button"
                onClick={() => setPromoVisible(false)}
              >
                Turn Off
              </button>
            </div>
          </aside>
        )}

        <div
          className="mail__messages"
          role="listbox"
          tabIndex={0}
          aria-label="Mail messages"
          onKeyDown={handleMessageKeyDown}
        >
          {visibleMessages.length ? visibleMessages.map((message) => {
            const isSelected = message.id === (draft?.id ?? selectedId);
            const isPreviewBlurred = Boolean(message.blurPreviewUntilOpened && !revealedPreviews[message.id]);

            return (
              <button
                type="button"
                className={`mail__message${message.unread ? " is-unread" : " is-read"}${isSelected ? " is-selected" : ""}`}
                key={message.id}
                role="option"
                aria-selected={isSelected}
                aria-label={`${message.sender}: ${message.subject}`}
                aria-description={message.flagged ? `${getFlagColor(message)} flag` : undefined}
                data-message-id={message.id}
                onContextMenu={isDrafts ? undefined : event => openFlags(event, message)}
                onKeyDown={event => {
                  if (!isDrafts && (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) {
                    openFlags(event, message);
                  }
                }}
                onClick={() => selectMessage(message.id)}
              >
                <span className="mail__message-dot" aria-hidden="true" />
                <span className="mail__message-content">
                  <span className="mail__message-top">
                    <span className="mail__message-sender">{message.sender}</span>
                    {message.flagged && (
                      <FiFlag className="mail__message-flag" data-flag-color={getFlagColor(message)} aria-hidden="true" />
                    )}
                    <span className="mail__message-time">{formatMessageListTime(message)}</span>
                  </span>
                  <span className="mail__message-subject">{message.subject}</span>
                  <span
                    className={`mail__message-preview${isPreviewBlurred ? " is-blurred" : ""}`}
                    aria-hidden={isPreviewBlurred ? "true" : undefined}
                  >
                    {message.preview}
                  </span>
                </span>
              </button>
            );
          }) : (
            <div className="mail__empty-list" role="status">
              {query.trim() ? "No messages match your search"
                : mailboxId === "flagged" && flagFilter ? `No messages flagged ${flagFilter}`
                : "No messages in this mailbox"}
            </div>
          )}
        </div>
        </section>

        <section className="mail__detail" aria-label="Mail message detail">
        <header className="mail__detail-toolbar" onPointerDown={onTitlePointerDown}>
          {compact && (
            <button type="button" className="mail__back" onClick={backToList} aria-label="Back to messages">
              <FiChevronLeft aria-hidden="true" /> Messages
            </button>
          )}
          <div className="mail__tool-group">
            <button
              type="button"
              className="mail__compose-button mail__icon-button"
              onClick={() => openCompose()}
              aria-label="Compose new message"
              title="Compose new message"
            >
              <FiEdit3 aria-hidden="true" />
            </button>
          </div>

          <div className="mail__tool-groups">
            <div className="mail__tool-group">
              <button
                type="button"
                className="mail__icon-button"
                disabled={!selectedMessage}
                onClick={() => openCompose("reply")}
                aria-label="Reply"
                title="Reply"
              >
                <FiCornerUpLeft aria-hidden="true" />
              </button>
              <button
                type="button"
                className="mail__icon-button"
                disabled={!selectedMessage}
                onClick={() => openCompose("reply-all")}
                aria-label="Reply all"
                title="Reply all"
              >
                <FiUsers aria-hidden="true" />
              </button>
              <button
                type="button"
                className="mail__icon-button"
                disabled={!selectedMessage}
                onClick={() => openCompose("forward")}
                aria-label="Forward"
                title="Forward"
              >
                <FiCornerUpRight aria-hidden="true" />
              </button>
            </div>
            <div className="mail__tool-group">
              <button
                type="button"
                className="mail__icon-button"
                disabled={!selectedMessage}
                onClick={() => moveSelected("archive")}
                aria-label="Archive"
                title="Archive"
              >
                <FiArchive aria-hidden="true" />
              </button>
              <button
                type="button"
                className="mail__icon-button"
                disabled={!selectedMessage}
                onClick={() => moveSelected("trash")}
                aria-label="Delete"
                title="Delete"
              >
                <FiTrash aria-hidden="true" />
              </button>
              <button
                type="button"
                className="mail__icon-button"
                disabled={!selectedMessage}
                onClick={() => moveSelected("junk")}
                aria-label="Move to junk"
                title="Move to junk"
              >
                <FiTrash2 aria-hidden="true" />
              </button>
            </div>
            <div className="mail__tool-group">
              <div className="mail__menu-wrap">
                <button
                  type="button"
                  className="mail__icon-button"
                  disabled={!selectedMessage}
                  onClick={() => {
                    setMoveOpen((current) => !current);
                    setMoreOpen(false);
                  }}
                  aria-label="Move message"
                  aria-expanded={moveOpen}
                  aria-haspopup="menu"
                  title="Move message"
                >
                  <FiMove aria-hidden="true" />
                  <FiChevronDown className="mail__tool-caret" aria-hidden="true" />
                </button>
                {moveOpen && (
                  <div className="mail__menu" role="menu" aria-label="Move message">
                    {MOVE_TARGETS.map((target) => (
                      <button
                        type="button"
                        role="menuitem"
                        key={target.id}
                        onClick={() => moveSelected(target.id)}
                      >
                        {target.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="mail__tool-group mail__flag-tools">
              <button type="button" className="mail__icon-button" disabled={!selectedMessage}
                onClick={() => applyFlag(selectedId, selectedMessage.flagged ? null : lastFlag)}
                aria-label={selectedMessage?.flagged ? "Unflag message" : "Flag message"}
                aria-pressed={Boolean(selectedMessage?.flagged)}
                title={selectedMessage?.flagged ? "Unflag message" : `Flag as ${lastFlag}`}>
                <FiFlag data-flag-color={getFlagColor(selectedMessage) ?? lastFlag} aria-hidden="true" />
              </button>
              <button type="button" className="mail__icon-button mail__flag-picker"
                disabled={!selectedMessage} aria-label="Flag color" title="Flag color"
                aria-haspopup="menu" aria-expanded={Boolean(flagMenu?.target.matches(".mail__flag-picker"))}
                onClick={event => flagMenu?.target === event.currentTarget
                  ? closeFlagMenu() : openFlags(event, selectedMessage)}>
                <FiChevronDown aria-hidden="true" />
              </button>
            </div>
          </div>

          {!compact && searchField}
        </header>

        <div className="mail__detail-body">
          {notice && <div role="status" className="mail__save-status">{notice}</div>}
          {draft ? (
            <form
              key={draft.id}
              className="mail__compose"
              onSubmit={(event) => {
                if (event.nativeEvent.submitter?.name === "sent") return handleSend(event);
                event.preventDefault();
                if (!privateDraft) closeCompose();
              }}
            >
              <div className="mail__compose-heading">
                <h2>{COMPOSE_LABELS[draft.mode]}</h2>
                <p>{privateDraft ? "Private draft · Cleared on lock" : "Local draft · Only in this tab"}. No email is sent.</p>
              </div>
              <label htmlFor="mail-compose-to">
                To
                <input
                  id="mail-compose-to"
                  name="to"
                  type="email"
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  value={draft.to}
                  required
                  onChange={(event) => edit({ ...draft, to: event.target.value })}
                />
              </label>
              <label htmlFor="mail-compose-subject">
                Subject
                <input
                  id="mail-compose-subject"
                  name="subject"
                  type="text"
                  autoComplete="off"
                  value={draft.subject}
                  onChange={(event) => edit({ ...draft, subject: event.target.value })}
                />
              </label>
              <label className="mail__compose-message" htmlFor="mail-compose-message">
                <span className="mail__visually-hidden">Message</span>
                <textarea
                  aria-label="Message"
                  id="mail-compose-message"
                  name="body"
                  autoComplete="off"
                  value={draft.body}
                  onChange={(event) => edit({ ...draft, body: event.target.value })}
                />
              </label>
              {sendError && <p className="mail__lock-error" role="alert">{sendError}</p>}
              <div className="mail__compose-actions">
                <button type="button" className="mail__button" onClick={() => draft.to || draft.subject || draft.body ? confirmDiscard.current.showModal() : closeCompose(true)}>Discard</button>
                {!privateDraft && <button type="submit" formNoValidate className="mail__button mail__button--primary" disabled={!draft.to && !draft.subject && !draft.body}>Save Draft</button>}
                <button type="submit" name="sent" className="mail__button mail__button--primary">Save to Sent</button>
                <dialog ref={confirmDiscard} className="mail__confirm" aria-label="Discard draft">
                  <h2>Discard this draft?</h2>
                  <p>This removes the local copy from Drafts.</p>
                  <button type="button" className="mail__button" onClick={() => confirmDiscard.current.close()}>Cancel</button>
                  <button type="button" className="mail__button mail__destructive" onClick={() => closeCompose(true)}>Discard Draft</button>
                </dialog>
              </div>
            </form>
          ) : selectedMessage ? (
            <article className="mail__reader">
              <header className="mail__reader-head">
                <div className="mail__avatar" aria-hidden="true">{getInitials(selectedMessage.sender)}</div>
                <div className="mail__reader-meta">
                  <div className="mail__reader-subject">{selectedMessage.subject}</div>
                  <div className="mail__reader-from">
                    {selectedMessage.sender} &lt;{selectedMessage.senderEmail || getSenderAddress(selectedMessage.sender)}&gt;
                  </div>
                  <div className="mail__reader-to">To: {selectedMessage.toName || "User"} &lt;{selectedMessage.to}&gt;</div>
                </div>
                <time className="mail__reader-date" dateTime={selectedMessage.sentAt || undefined}>
                  {formatMessageDetailTime(selectedMessage)}
                </time>
              </header>
              <div className="mail__reader-body">
                {selectedMessage.body.split(/\n\n+/).map((paragraph) => {
                  if (paragraph.startsWith("# ")) {
                    return (
                      <h1 key={paragraph}>
                        {renderFormattedInline(paragraph.slice(2))}
                      </h1>
                    );
                  }

                  return (
                    <p key={paragraph}>
                      {renderFormattedInline(paragraph)}
                    </p>
                  );
                })}
              </div>
              {(Array.isArray(selectedMessage.spoilerPhotos)
                ? selectedMessage.spoilerPhotos
                : selectedMessage.spoilerPhoto
                  ? [selectedMessage.spoilerPhoto]
                  : []
              ).map((photo) => {
                const revealKey = `${selectedMessage.id}:${photo.key}`;
                return (
                  <SpoilerPhoto
                    key={photo.key}
                    photo={photo}
                    isRevealed={Boolean(revealedSpoilerPhotos[revealKey])}
                    onReveal={() => {
                      setRevealedSpoilerPhotos((current) => ({ ...current, [revealKey]: true }));
                    }}
                  />
                );
              })}
              {selectedMessage.terminalSurprise && (
                <SurpriseCard
                  surprise={selectedMessage.terminalSurprise}
                  defaultLabel="Open Surprise"
                  isRevealed={Boolean(revealedSurprises[selectedMessage.id])}
                  onReveal={() => {
                    const messageId = selectedMessage.id;
                    setRevealedSurprises((current) => ({ ...current, [messageId]: true }));
                  }}
                  onLaunch={() => {
                    const runId = ++nextSurpriseRunId;
                    const songId = selectedMessage.terminalSurprise.songId || BONUS_SONG_ID;
                    prewarmBonusCatStory();
                    openApp?.("music", "Music", {
                      action: "bonus-play-from-start",
                      songId,
                      volume: BONUS_DEFAULT_VOLUME,
                      autoOpenTerminal: false,
                      armLyrics: true,
                      runId,
                    });
                    openApp?.("terminal", "Terminal", {
                      action: selectedMessage.terminalSurprise.action,
                      maximize: true,
                      syncWithMusic: true,
                      songId,
                      runId,
                    });
                  }}
                />
              )}
              {selectedMessage.photoAttachment && (
                <div className="mail__reader-attachment">
                  <span className="mail__reader-attachment-name">
                    {selectedMessage.photoAttachment}
                  </span>
                  <img
                    alt="Person holding a green dinosaur plush."
                    className="mail__reader-image"
                    height={1672}
                    src={messageForYouPhotoUrl}
                    width={941}
                  />
                </div>
              )}
            </article>
          ) : (
            <div className="mail__no-selection" role="status">No Message Selected</div>
          )}
        </div>
        </section>
      </div>
    </div>
  );
}
