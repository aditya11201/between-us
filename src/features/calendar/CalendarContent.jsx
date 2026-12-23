import React, { useState, useContext, useMemo, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FiHeart } from "react-icons/fi";
import { WindowContext } from "@/windows";
import {
  BIRTHDAY_EVENT, calendarDays, stepPeriod, searchEvents,
  dateFromKey, dateKey,
  editEvent, parseQuickEvent, removeEvent, saveEvent,
  getEventsForDate as getEventsForDateKey,
  restoreEvents,
  restoreHiddenEventIds,
} from "./calendarModel";

// Списки календарей
const ICLOUD_CALENDARS = [
  { id: "home", name: "Home", color: "#a855f7", checked: true },
  { id: "calendar", name: "Calendar", color: "#f97316", checked: true },
  { id: "work", name: "Work", color: "#a855f7", checked: true },
];

const OTHER_CALENDARS = [
  { id: "birthdays", name: "Birthdays", color: "#6b7280", checked: true },
  { id: "siri", name: "Siri Suggestions", color: "#eab308", checked: true },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EVENT_COLORS = { Red: "#ff453a", Orange: "#ff9f0a", Green: "#30d158", Blue: "#0a84ff", Purple: "#bf5af2" };
const BIRTHDAY_COLOR = "#7fd7a5";
const HOUR_HEIGHT = 35;

const hours = Array.from({ length: 24 }, (_, i) => i);
const hourLabel = hour => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
const isTimed = event => !event.allDay && hours.includes(event.hour);
const formatDay = date => date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const isCalendar = (calendar) => (
  calendar &&
  typeof calendar === "object" &&
  typeof calendar.id === "string" &&
  typeof calendar.name === "string" &&
  typeof calendar.color === "string" &&
  typeof calendar.checked === "boolean"
);

function Chevron({ left }) {
  return (
    <svg width="7" height="12" viewBox="0 0 7 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={left ? "M6 1 1 6l5 5" : "m1 1 5 5-5 5"} />
    </svg>
  );
}

function CalendarGlyph() {
  return (
    <svg viewBox="0 0 20 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="1" y="1" width="18" height="16" rx="3.5" />
      <path d="M1.5 4.5h17" strokeWidth="2.4" />
      <path d="M5 9h10M5 12.5h10" strokeWidth="1.8" strokeDasharray="1.8 2.3" />
    </svg>
  );
}

function MiniMonth({ month, selectedKey, onSelect }) {
  const todayKey = dateKey(new Date());
  return (
    <div className="calendar-mini-grid">
      {[..."SMTWTFS"].map((letter, index) => (
        <span key={index} className="calendar-mini-day-name" aria-hidden="true">{letter}</span>
      ))}
      {calendarDays(month, "Month").map(date => {
        const key = dateKey(date);
        const otherMonth = date.getMonth() !== month.getMonth();
        return (
          <button key={key} type="button" aria-label={formatDay(date)}
            className={`calendar-mini-day ${otherMonth ? "other-month" : ""} ${key === todayKey && !otherMonth ? "today" : ""} ${key === selectedKey ? "selected" : ""}`}
            onClick={() => onSelect(date)}>
            <span className="calendar-mini-day-num">{date.getDate()}</span>
          </button>
        );
      })}
    </div>
  );
}

function EventEditor({ ref, className, style, event, draft, date, isNew, onChange, onSave, onRemove, onChooseColor }) {
  const [editingWhen, setEditingWhen] = useState(false);
  const [choosingColor, setChoosingColor] = useState(false);
  const title = useRef(null);
  const lastHour = useRef(9);
  const readOnly = event.type === "birthday";

  useEffect(() => {
    (isNew ? title : ref).current?.focus({ preventScroll: true });
  }, [isNew, ref]);

  const when = <>
    <span>
      <span className="calendar-event-detail-date">{date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
      {draft.hour !== null && <span className="calendar-event-detail-time">{hourLabel(draft.hour)} – {hourLabel((draft.hour + 1) % 24)}</span>}
    </span>
    {draft.repeatYearly && <span className="calendar-event-detail-repeat">Repeats yearly</span>}
  </>;

  return (
    <section
      ref={ref}
      className={`calendar-event-detail calendar-event-detail--open ${className}`}
      style={style}
      role="dialog"
      tabIndex={-1}
      aria-label={event.text}
      onKeyDown={e => {
        if (e.key !== "Enter" || e.nativeEvent.isComposing || e.target.closest("button")) return;
        e.preventDefault();
        onSave();
      }}
    >
      <div className="calendar-event-detail-section calendar-event-detail-header">
        {readOnly ? <h2 className="calendar-event-detail-title">{event.text}</h2> : (
          <input ref={title} type="text" className="calendar-event-detail-title" aria-label="Title" placeholder="New Event"
            value={draft.text} onChange={e => onChange({ text: e.target.value })} />
        )}
        <button type="button" className="calendar-event-detail-color" aria-label="Change event color" aria-expanded={choosingColor} onClick={() => {
          setChoosingColor(!choosingColor);
          if (!choosingColor) onChooseColor();
        }}>
          <span className="calendar-event-detail-dot" aria-hidden="true" />
          <svg width="7" height="11" viewBox="0 0 7 11" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 4 2.5-3L6 4M1 7l2.5 3L6 7" /></svg>
        </button>
        {choosingColor && <div className="calendar-colors">
          {Object.entries(EVENT_COLORS).map(([name, color]) => (
            <button key={name} type="button" aria-label={name} aria-pressed={draft.color === color} style={{ backgroundColor: color }} onClick={() => onChange({ color })} />
          ))}
        </div>}
      </div>

      {readOnly ? <div className="calendar-event-detail-section calendar-event-detail-when">{when}</div> : (
        <div className="calendar-event-detail-section">
          <button type="button" className="calendar-event-detail-when" aria-expanded={editingWhen} onClick={() => setEditingWhen(!editingWhen)}>{when}</button>
          {editingWhen && <div className="calendar-event-detail-fields">
            <label>All-day
              <input type="checkbox" name="all-day" checked={draft.hour === null}
                onChange={e => {
                  if (e.target.checked) lastHour.current = draft.hour;
                  onChange({ hour: e.target.checked ? null : lastHour.current });
                }} />
            </label>
            <label>Date
              <input type="date" name="date" min="1900-01-01" max="9999-12-31" value={draft.dateKey} onChange={e => onChange({ dateKey: e.target.value })} />
            </label>
            {draft.hour !== null && <label>Starts
              <select name="hour" value={draft.hour} onChange={e => onChange({ hour: Number(e.target.value) })}>
                {hours.map(hour => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
              </select>
            </label>}
            <label>Repeat yearly
              <input type="checkbox" name="repeat-yearly" checked={draft.repeatYearly} onChange={e => onChange({ repeatYearly: e.target.checked })} />
            </label>
          </div>}
        </div>
      )}

      {!isNew && <div className="calendar-event-detail-footer">
        <button type="button" className="calendar-event-detail-unsubscribe" onClick={onRemove}>{readOnly ? "Unsubscribe" : "Delete Event"}</button>
      </div>}
    </section>
  );
}

export function CalendarContent() {
  const { onClose, onMinimize, onZoom, onTitlePointerDown } = useContext(WindowContext);

  const [selectedDate, setSelectedDate] = useState(() => new Date());
  // The period in view. It stays when the user selects a dim day of the next month.
  const [viewDate, setViewDate] = useState(selectedDate);
  const [showCalendars, setShowCalendars] = useState(true);
  const [view, setView] = useState("Month");
  const [searchQuery, setSearchQuery] = useState("");

  // Календари (состояние чекбоксов)
  const [calendars, setCalendars] = useState(() => {
    try {
      const saved = localStorage.getItem("calendar-lists");
      const parsed = saved ? JSON.parse(saved) : null;
      if (parsed && Array.isArray(parsed.icloud) && Array.isArray(parsed.other)) {
        return {
          icloud: parsed.icloud.filter(isCalendar),
          other: parsed.other.filter(isCalendar),
        };
      }
    } catch {
      // Fall through to the default calendar lists.
    }

    return {
      icloud: ICLOUD_CALENDARS,
      other: OTHER_CALENDARS,
    };
  });

  // События (хранятся в localStorage)
  const [hiddenEventIds, setHiddenEventIds] = useState(() => {
    try {
      return restoreHiddenEventIds(localStorage.getItem("calendar-hidden-events"));
    } catch {
      return restoreHiddenEventIds(null);
    }
  });
  const [events, setEvents] = useState(() => {
    try {
      return restoreEvents(
        localStorage.getItem("calendar-events"),
        restoreHiddenEventIds(localStorage.getItem("calendar-hidden-events")),
      );
    } catch {
      return restoreEvents(null);
    }
  });

  // Сохранение при изменении
  React.useEffect(() => {
    try {
      localStorage.setItem("calendar-events", JSON.stringify(events));
    } catch {
      // ponytail: events still work for the open session if storage is unavailable.
    }
  }, [events]);

  React.useEffect(() => {
    try {
      localStorage.setItem("calendar-hidden-events", JSON.stringify(hiddenEventIds));
    } catch {
      // ponytail: a dismissed event stays dismissed for the open session.
    }
  }, [hiddenEventIds]);

  React.useEffect(() => {
    try {
      localStorage.setItem("calendar-lists", JSON.stringify(calendars));
    } catch {
      // ponytail: calendar list changes remain in memory if storage is unavailable.
    }
  }, [calendars]);

  const currentYear = viewDate.getFullYear();
  const currentMonth = viewDate.getMonth();
  const days = calendarDays(viewDate, view);
  const todayKey = dateKey(new Date());
  const selectedKey = dateKey(selectedDate);

  const visibleEvents = useMemo(() => {
    const disabled = new Set([...calendars.icloud, ...calendars.other].filter(c => !c.checked).map(c => c.id));
    return Object.fromEntries(Object.entries(events).map(([key, items]) => [
      key, items.filter(item => !disabled.has(item.type === "birthday" ? "birthdays" : "calendar")),
    ]));
  }, [events, calendars]);

  function showDate(date) {
    setSelectedDate(date);
    setViewDate(date);
  }

  function selectDay(date) {
    setSelectedDate(date);
    if (date.getMonth() === currentMonth) setViewDate(date);
  }

  function changeView(name) {
    setView(name);
    setViewDate(selectedDate);
  }

  function navigate(direction, period = view) {
    showDate(stepPeriod(viewDate, period, direction));
  }

  function goToToday() {
    showDate(new Date());
    setSearchQuery("");
  }

  // Переключение календарей
  const toggleCalendar = useCallback((calendarId) => {
    setCalendars(prev => {
      const newCalendars = { ...prev };
      ['icloud', 'other'].forEach(section => {
        newCalendars[section] = newCalendars[section].map(cal =>
          cal.id === calendarId ? { ...cal, checked: !cal.checked } : cal
        );
      });
      return newCalendars;
    });
  }, []);

  // Управление событиями
  const [editor, setEditor] = useState(null);
  const [editorPosition, setEditorPosition] = useState(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [monthLines, setMonthLines] = useState(3);
  const addButton = useRef(null);
  const quickRef = useRef(null);
  const editorRef = useRef(null);
  const pressedInside = useRef(false);
  const returnFocus = useRef(null);
  const toastTimerRef = useRef(null);
  const positionFrameRef = useRef(null);
  const pendingResult = useRef(null);
  const search = useRef(null);
  const grid = useRef(null);
  const hoursRef = useRef(null);

  const editing = useMemo(() => {
    if (!editor) return null;
    const { original, initial, draft, isNew } = editor;
    // A half-typed year must not move the event out of sight.
    const key = draft.dateKey >= "1900" ? draft.dateKey : initial.dateKey;
    const changed = isNew || Object.keys(initial).some(name => (name === "dateKey" ? key : draft[name]) !== initial[name]);
    return { key, changed, event: changed ? editEvent(original, draft) : original };
  }, [editor]);
  const applyEditor = items => saveEvent(items, editing.event, editing.key, editor.original, editor.initial.dateKey);
  const shownEvents = editing?.changed ? applyEditor(visibleEvents) : visibleEvents;
  const occurrences = days.map(date => getEventsForDateKey(shownEvents, dateKey(date)));

  const ownColor = [...calendars.icloud, ...ICLOUD_CALENDARS].find(cal => cal.id === "calendar").color;
  const colorOf = event => event.color ?? (event.type === "birthday" ? BIRTHDAY_COLOR : ownColor);

  function openEditor(original, date, trigger, isNew = false) {
    const initial = {
      text: original.text,
      hour: isTimed(original) ? original.hour : null,
      repeatYearly: Boolean(original.repeatYearly),
      color: original.color,
      dateKey: dateKey(date),
    };
    returnFocus.current = trigger;
    setEditorPosition(null);
    setEditor({ original, initial, draft: initial, isNew });
  }

  function closeEditor(restoreFocus) {
    returnFocus.current = restoreFocus && { trigger: returnFocus.current, key: editing.key };
    setEditor(null);
  }

  function saveEditor(restoreFocus) {
    if (!editor) return;
    if (editing.changed) {
      if (editor.isNew) showOwnCalendar();
      setEvents(applyEditor);
    }
    closeEditor(restoreFocus);
  }

  useLayoutEffect(() => {
    if (editor || !returnFocus.current) return;
    const { trigger, key } = returnFocus.current;
    returnFocus.current = null;
    const target = trigger?.isConnected ? trigger : grid.current?.querySelector(`.calendar-day[data-date="${key}"]`);
    target?.focus({ preventScroll: true });
  }, [editor]);

  const showToast = useCallback((message) => {
    setToastMessage(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(""), 1800);
  }, []);

  const createEvent = () => ({ id: Date.now(), text: "", createdAt: new Date().toISOString() });

  function showOwnCalendar() {
    setCalendars(prev => ({ ...prev, icloud: prev.icloud.map(item => item.id === "calendar" ? { ...item, checked: true } : item) }));
  }

  function newEvent(date, trigger, hour = null) {
    setSelectedDate(date);
    openEditor({ ...createEvent(), allDay: hour === null, hour }, date, trigger, true);
  }

  function newEventFromBox() {
    setQuickOpen(false);
    // Year has no place that can show the editor.
    if (view === "Year") changeView("Day");
    newEvent(selectedDate, addButton.current);
  }

  function createQuickEvent(text) {
    if (!text.trim()) return;
    const quick = parseQuickEvent(text, new Date());
    const date = quick.date ?? selectedDate;
    const event = editEvent(createEvent(), { ...quick, repeatYearly: false });
    showOwnCalendar();
    setEvents(prev => saveEvent(prev, event, dateKey(date)));
    showDate(date);
    closeQuickEvent();
  }

  function closeQuickEvent() {
    setQuickOpen(false);
    addButton.current?.focus();
  }

  function handleUnsubscribe() {
    const { original } = editor;
    if (original.id === BIRTHDAY_EVENT.id) {
      setHiddenEventIds((ids) => ids.includes(original.id) ? ids : [...ids, original.id]);
    }
    setEvents(prev => removeEvent(prev, original));
    showToast(original.type === "birthday" ? `Berhenti berlangganan: ${original.text}` : "Event deleted");
    returnFocus.current = null;
    closeEditor(true);
  }

  const updateEditorPosition = useCallback(() => {
    if (!editing || view === "Day" || !editorRef.current) return;
    const anchor = grid.current?.querySelector(".calendar-day-event.selected")
      ?? grid.current?.querySelector(`.calendar-day[data-date="${editing.key}"]`);
    if (!anchor) return;

    const chipRect = anchor.getBoundingClientRect();
    const popover = editorRef.current;
    const viewportWidth = window.innerWidth || 1024;
    const viewportHeight = window.innerHeight || 768;
    const popoverWidth = popover.offsetWidth || 298;
    const popoverHeight = popover.offsetHeight || 200;
    const centerY = chipRect.top + chipRect.height / 2;
    const gap = 12;
    let left = chipRect.right + gap;
    let flip = false;

    if (left + popoverWidth > viewportWidth - 8) {
      left = chipRect.left - gap - popoverWidth;
      flip = true;
    }

    if (left < 8) {
      left = Math.min(chipRect.right + gap, viewportWidth - popoverWidth - 8);
      flip = false;
    }
    left = Math.max(8, left);
    const top = Math.max(8, Math.min(centerY - popoverHeight / 2, viewportHeight - popoverHeight - 8));
    const arrowTop = Math.max(24, Math.min(centerY - top, popoverHeight - 24));

    setEditorPosition((previous) => {
      if (
        previous?.left === left &&
        previous?.top === top &&
        previous?.arrowTop === arrowTop &&
        previous?.flip === flip
      ) {
        return previous;
      }

      return { left, top, arrowTop, flip };
    });
  }, [editing, view]);

  useLayoutEffect(() => {
    updateEditorPosition();
  }, [updateEditorPosition]);

  useEffect(() => {
    if (!editor) return undefined;

    // Selecting text can end outside the editor. That is not a click outside.
    const isInside = event => event.composedPath().includes(editorRef.current);
    const press = event => { pressedInside.current = isInside(event); };
    const click = (event) => {
      if (isInside(event) || (event.detail && pressedInside.current) || event.target.closest(".calendar-day-event.selected")) return;
      saveEditor(false);
    };
    const escape = (event) => {
      const focused = document.activeElement;
      if (event.key !== "Escape" || event.isComposing ||
        !(focused === document.body || editorRef.current?.contains(focused))) return;
      closeEditor(true);
    };

    // Capture the click, so the draft is saved before the clicked control acts.
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("click", click, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("keydown", escape);
    };
  });

  useEffect(() => {
    if (!quickOpen) return undefined;
    const click = (event) => {
      if (![quickRef.current, addButton.current].some(el => event.composedPath().includes(el))) setQuickOpen(false);
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [quickOpen]);

  useEffect(() => {
    if (!editor) return undefined;

    const schedulePositionUpdate = () => {
      if (positionFrameRef.current !== null) return;
      const requestFrame = window.requestAnimationFrame
        ? window.requestAnimationFrame.bind(window)
        : window.setTimeout.bind(window);
      positionFrameRef.current = requestFrame(() => {
        positionFrameRef.current = null;
        updateEditorPosition();
      });
    };

    const size = new window.ResizeObserver(schedulePositionUpdate);
    size.observe(editorRef.current);
    window.addEventListener("scroll", schedulePositionUpdate, true);
    window.addEventListener("mousemove", schedulePositionUpdate);
    window.addEventListener("resize", schedulePositionUpdate);

    return () => {
      size.disconnect();
      window.removeEventListener("scroll", schedulePositionUpdate, true);
      window.removeEventListener("mousemove", schedulePositionUpdate);
      window.removeEventListener("resize", schedulePositionUpdate);
      if (positionFrameRef.current !== null) {
        window.cancelAnimationFrame?.(positionFrameRef.current);
        window.clearTimeout(positionFrameRef.current);
        positionFrameRef.current = null;
      }
    };
  }, [editor, updateEditorPosition]);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  const schedule = view === "Day" || view === "Week";

  useLayoutEffect(() => {
    // Leave room above the line for the label of 8 AM.
    if (schedule) hoursRef.current.scrollTop = 8 * HOUR_HEIGHT;
  }, [schedule, view]);

  useLayoutEffect(() => {
    if (view !== "Month") return undefined;
    // A cell has 32 px for its number, then 17 px for each event.
    const size = new window.ResizeObserver(([entry]) => {
      setMonthLines(Math.max(1, Math.floor((entry.contentRect.height / 6 - 32) / 17)));
    });
    size.observe(grid.current);
    return () => size.disconnect();
  }, [view]);

  const results = useMemo(() => searchEvents(visibleEvents, searchQuery, currentYear), [visibleEvents, searchQuery, currentYear]);
  function chooseResult(result) {
    pendingResult.current = result;
    showDate(result.date);
    setView("Day");
    setSearchQuery("");
  }

  useLayoutEffect(() => {
    const result = pendingResult.current;
    if (!result) return;
    pendingResult.current = null;
    const index = occurrences[0].indexOf(result.event);
    const chip = grid.current?.querySelector(`[data-event-index="${index}"]`);
    if (chip) {
      chip.scrollIntoView?.({ block: "nearest" });
      openEditor(result.event, result.date, chip);
    }
  }, [viewDate]);

  function eventChip(evt, date, i) {
    const timed = isTimed(evt);
    return (
    <button
      key={`${evt.id}-${i}`}
      data-event-index={i}
      type="button"
      className={`calendar-day-event ${timed ? "timed" : ""} ${evt.type === "birthday" ? "birthday" : ""} ${evt === editing?.event ? "selected" : ""}`}
      aria-label={`Open ${evt.text}`}
      title={evt.text}
      style={{ "--event-color": colorOf(evt) }}
      onClick={(event) => {
        event.stopPropagation();
        if (evt !== editing?.event) openEditor(evt, date, event.currentTarget);
      }}
    >
      {!timed && <span className="calendar-event-indicator" aria-hidden="true">
        {evt.type === "birthday" ? (
          <FiHeart data-calendar-icon="heart" aria-hidden="true" />
        ) : (
          <CalendarGlyph />
        )}
      </span>}
      {timed && schedule && <span className="calendar-event-time">{hourLabel(evt.hour)} </span>}
      <span className="calendar-event-title">{evt.text}</span>
    </button>
    );
  }

  function calendarList(title, items) {
    return (
      <div className="calendar-section">
        <span className="calendar-section-title">{title}</span>
        {items.map(cal => (
          <label key={cal.id} className="calendar-list-item">
            <input
              type="checkbox"
              disabled={!["calendar", "birthdays"].includes(cal.id)}
              checked={cal.checked}
              onChange={() => toggleCalendar(cal.id)}
              style={{ "--list-color": cal.color }}
            />
            <span className="calendar-list-name">{cal.name}</span>
          </label>
        ))}
      </div>
    );
  }

  const inPanel = view === "Day";
  const eventEditor = editor && (
    <EventEditor
      key={`${editor.original.id}-${editor.original.text}-${editor.initial.dateKey}`}
      ref={editorRef}
      className={inPanel ? "calendar-event-detail--panel" : editorPosition?.flip ? "calendar-event-detail--flip" : ""}
      style={{
        "--event-color": colorOf(editing.event),
        ...(inPanel ? {} : {
          top: `${editorPosition?.top ?? 8}px`,
          left: `${editorPosition?.left ?? 8}px`,
          "--calendar-event-arrow-top": `${editorPosition?.arrowTop ?? 32}px`,
        }),
      }}
      event={editing.event}
      draft={editor.draft}
      date={dateFromKey(editing.key)}
      isNew={editor.isNew}
      onChange={changes => setEditor(prev => ({ ...prev, draft: { ...prev.draft, ...changes } }))}
      onSave={() => saveEditor(true)}
      onRemove={handleUnsubscribe}
      onChooseColor={() => showToast("Pemilih warna")}
    />
  );

  return (
    <div className={`calendar ${showCalendars ? "" : "calendar--wide"}`}>
      {/* ── Title Bar ── */}
      <div className="calendar-titlebar" onPointerDown={(e) => !e.target.closest('.calendar-traffic-light') && onTitlePointerDown(e)}>
        <div className="calendar-traffic-lights">
          <button aria-label="Close" className="calendar-traffic-light calendar-traffic-light--close" onClick={onClose} />
          <button aria-label="Minimize" className="calendar-traffic-light calendar-traffic-light--minimize" onClick={onMinimize} />
          <button aria-label="Zoom" className="calendar-traffic-light calendar-traffic-light--zoom" onClick={onZoom} />
        </div>
        <button className="calendar-toolbar-btn" aria-label="Calendars" title="Calendars"
          aria-expanded={showCalendars} onClick={() => setShowCalendars(open => !open)}>
          <CalendarGlyph />
        </button>
        {/* Create Event Button */}
        <button ref={addButton} className="calendar-create-btn" aria-label="Add event" aria-expanded={quickOpen} onClick={() => setQuickOpen(open => !open)}>
          <svg width="15" height="15" viewBox="0 0 15 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M7.5 1v13M1 7.5h13" />
          </svg>
        </button>
        <div className="calendar-view-switcher">
          {['Day', 'Week', 'Month', 'Year'].map(v => (
            <button
              key={v}
              className={`calendar-view-btn ${view === v ? 'active' : ''}`}
              aria-pressed={view === v}
              onClick={() => changeView(v)}
            >
              {v}
            </button>
          ))}
        </div>
        <div className="calendar-search" onBlur={e => {
          if (!e.currentTarget.contains(e.relatedTarget)) setSearchQuery("");
        }} onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            setSearchQuery("");
            search.current.focus();
          } else if (e.key === "Enter" && e.target === search.current && results.length) {
            saveEditor(false);
            chooseResult(results[0]);
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const items = [...e.currentTarget.querySelectorAll("input, button")];
            items.at((items.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1)) % items.length).focus();
          }
        }}>
          <svg className="calendar-search-icon" viewBox="0 0 17 17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="6" /><path d="m11.5 11.5 4.5 4.5" />
          </svg>
          <input
            type="text"
            className="calendar-search-input" ref={search} aria-label="Search events"
            placeholder="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery.trim() && <div className="calendar-results" role="group" aria-label="Search results">
            {!results.length && <p role="status">No events found</p>}
            {results.map((result, index) => (
              <button key={index} onMouseDown={e => e.preventDefault()} onClick={e => { e.stopPropagation(); chooseResult(result); }}>
                <strong>{result.event.text}</strong>
                <span>{formatDay(result.date)}</span>
              </button>
            ))}
          </div>}
        </div>
      </div>

      {quickOpen && (
        <div ref={quickRef} className="calendar-event-popup" role="dialog" aria-label="Add event" tabIndex={-1}
          onKeyDown={e => {
            if (e.key === "Escape" && !e.nativeEvent.isComposing) closeQuickEvent();
          }}>
          <button type="button" className="calendar-popup-new" onClick={newEventFromBox}>
            <span aria-hidden="true"><CalendarGlyph /></span>
            New Event
          </button>
          <label className="calendar-popup-label">
            Create Quick Event
            <input
              type="text"
              className="calendar-popup-input"
              placeholder="Movie at 7pm on Friday"
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.key !== "Enter") return;
                // The focus moves to the + button, and the same key press would click it.
                e.preventDefault();
                createQuickEvent(e.currentTarget.value);
              }}
              autoFocus
            />
          </label>
        </div>
      )}

      {/* Sidebar */}
      <div className="calendar-sidebar" hidden={!showCalendars}>
        <div className="calendar-lists">
          {calendarList("iCloud", calendars.icloud)}
          {calendarList("Other", calendars.other)}
        </div>
        <div className="calendar-mini-wrapper">
          <div className="calendar-mini-header">
            <button className="calendar-mini-nav" aria-label="Previous month" onClick={() => navigate(-1, "Month")}><Chevron left /></button>
            <span className="calendar-mini-title">{MONTHS[currentMonth]} {currentYear}</span>
            <button className="calendar-mini-nav" aria-label="Next month" onClick={() => navigate(1, "Month")}><Chevron /></button>
          </div>
          <MiniMonth month={viewDate} selectedKey={selectedKey} onSelect={showDate} />
        </div>
      </div>

      {/* Main Calendar Grid */}
      <div className={`calendar-main calendar-main--${view}`}>
        <div className="calendar-main-header">
          <h1 className="calendar-main-title">
            {view !== "Year" && <strong>{view === "Day" && `${viewDate.getDate()} `}{MONTHS[currentMonth]} </strong>}{currentYear}
          </h1>
          <div className="calendar-main-nav">
            <button className="calendar-nav-btn" aria-label={`Previous ${view}`} onClick={() => navigate(-1)}><Chevron left /></button>
            <button className="calendar-today-btn" onClick={goToToday}>Today</button>
            <button className="calendar-nav-btn" aria-label={`Next ${view}`} onClick={() => navigate(1)}><Chevron /></button>
          </div>
        </div>

        {view === "Year" ? (
          <div className="calendar-year">
            {MONTHS.map((month, index) => (
              <section className="calendar-year-month" key={month}>
                <button className="calendar-year-title" onClick={() => {
                  showDate(new Date(currentYear, index, 1));
                  setView("Month");
                }}>{month}</button>
                <MiniMonth month={new Date(currentYear, index, 1)} onSelect={date => {
                  showDate(date);
                  setView("Day");
                }} />
              </section>
            ))}
          </div>
        ) : <>
          <div className={`calendar-weekdays calendar-weekdays--${view}`}>
            {days.slice(0, 7).map(date => (
              <div key={dateKey(date)} className="calendar-weekday">
                <span className="calendar-weekday-name">{view === "Day" ? DAYS[date.getDay()] : DAYS[date.getDay()].slice(0, 3)}</span>
                {view === "Week" && <> <span className={`calendar-weekday-num ${dateKey(date) === todayKey ? "today" : ""}`}>{date.getDate()}</span></>}
              </div>
            ))}
          </div>

          <div className={schedule ? "calendar-schedule" : "calendar-month"} ref={grid}>
            <div className={`calendar-grid calendar-grid--${view}`}>
              {days.map((date, index) => {
                const key = dateKey(date);
                const allEvents = occurrences[index];
                const dayEvents = schedule ? allEvents.filter(evt => !isTimed(evt)) : allEvents;
                const hidden = view === "Month" && dayEvents.length > monthLines ? dayEvents.length - monthLines + 1 : 0;

                return (
                  <div
                    key={index}
                    data-date={key}
                    tabIndex={0}
                    aria-label={formatDay(date)}
                    onKeyDown={e => {
                      if (e.key !== "Enter" || e.target !== e.currentTarget) return;
                      e.preventDefault();
                      saveEditor(false);
                      newEvent(date, e.currentTarget);
                    }}
                    className={`calendar-day ${view === "Month" && date.getMonth() !== currentMonth ? "other-month" : ""} ${key === todayKey ? "today" : ""} ${key === selectedKey ? "selected" : ""}`}
                    onClick={() => selectDay(date)}
                    onDoubleClick={e => {
                      if (!e.target.closest("button")) newEvent(date, e.currentTarget);
                    }}
                  >
                    {view === "Month" && <span className="calendar-day-num">{date.getDate()}{date.getDate() === 1 && ` ${MONTHS[date.getMonth()].slice(0, 3)}`}</span>}
                    {dayEvents.length > 0 && (
                      <div className="calendar-day-events">
                        {dayEvents.slice(0, dayEvents.length - hidden).map(evt => eventChip(evt, date, allEvents.indexOf(evt)))}
                        {hidden > 0 && (
                          <button className="calendar-day-more" onClick={e => {
                            e.stopPropagation();
                            showDate(date);
                            setView("Day");
                          }}>+{hidden} more</button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {schedule && <div ref={hoursRef} className={`calendar-hours calendar-hours--${view}`}>
              {hours.map(hour => (
                <React.Fragment key={hour}>
                  <span className="calendar-hour-label">{hourLabel(hour)}</span>
                  {days.map((date, index) => (
                    <div className="calendar-slot" key={index}>
                      <button className="calendar-hour-add" aria-label={`Add event ${formatDay(date)} ${hourLabel(hour)}`}
                        onClick={e => e.detail === 0 ? newEvent(date, e.currentTarget, hour) : selectDay(date)}
                        onDoubleClick={e => newEvent(date, e.currentTarget, hour)} />
                      {occurrences[index].map((evt, i) => isTimed(evt) && evt.hour === hour && eventChip(evt, date, i))}
                    </div>
                  ))}
                </React.Fragment>
              ))}
            </div>}
          </div>
        </>}

        {inPanel && <aside className="calendar-inspector" aria-label="Event details">
          <MiniMonth month={viewDate} selectedKey={selectedKey} onSelect={showDate} />
          {eventEditor || <p className="calendar-inspector-empty">No Event Selected</p>}
        </aside>}
        {!inPanel && eventEditor && createPortal(eventEditor, document.querySelector(".desktop") || document.body)}
        {toastMessage && createPortal(
          <div className="calendar-toast calendar-toast--show">{toastMessage}</div>,
          document.querySelector(".desktop") || document.body,
        )}
      </div>
    </div>
  );
}
