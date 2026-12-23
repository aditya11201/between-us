import React, { useState, useContext, useMemo, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FiHeart } from "react-icons/fi";
import { WindowContext } from "@/windows";
import {
  BIRTHDAY_EVENT, calendarDays, stepPeriod, searchEvents,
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

const hours = Array.from({ length: 24 }, (_, i) => i);
const hourLabel = hour => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
const isTimed = event => !event.allDay && hours.includes(event.hour);

const isCalendar = (calendar) => (
  calendar &&
  typeof calendar === "object" &&
  typeof calendar.id === "string" &&
  typeof calendar.name === "string" &&
  typeof calendar.color === "string" &&
  typeof calendar.checked === "boolean"
);

export function CalendarContent() {
  const { onClose, onMinimize, onZoom, onTitlePointerDown } = useContext(WindowContext);

  const today = new Date();
  const [selectedDate, setSelectedDate] = useState(today);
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

  const currentYear = selectedDate.getFullYear();
  const currentMonth = selectedDate.getMonth();

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const dayNamesShort = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
  const dayNamesFull = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const days = calendarDays(selectedDate, view);
  const formatDay = date => date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const miniCalendarDays = calendarDays(selectedDate, "Month");

  const isToday = useCallback((date) => {
    if (!date) return false;
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  }, [today]);

  const isSelected = useCallback((date) => {
    if (!date) return false;
    return (
      date.getDate() === selectedDate.getDate() &&
      date.getMonth() === selectedDate.getMonth() &&
      date.getFullYear() === selectedDate.getFullYear()
    );
  }, [selectedDate]);

  const visibleEvents = useMemo(() => {
    const disabled = new Set([...calendars.icloud, ...calendars.other].filter(c => !c.checked).map(c => c.id));
    return Object.fromEntries(Object.entries(events).map(([key, items]) => [
      key, items.filter(item => !disabled.has(item.type === "birthday" ? "birthdays" : "calendar")),
    ]));
  }, [events, calendars]);

  const getEventsForDate = date => getEventsForDateKey(visibleEvents, formatDateKey(date));

  const formatDateKey = useCallback((date) => {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }, []);

  const formatMonthYear = useCallback((date) => {
    return date.toLocaleDateString("en-US", { month: 'long', year: 'numeric' });
  }, []);

  const title = {
    Day: formatDay(selectedDate),
    Week: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).formatRange(days[0], days[6] || days[0]),
    Month: formatMonthYear(selectedDate),
    Year: currentYear,
  }[view];

  function navigate(direction, period = view) {
    setSelectedDate(date => stepPeriod(date, period, direction));
  }

  function goToToday() {
    setSelectedDate(new Date());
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
  const [showEventInput, setShowEventInput] = useState(false);
  const [newEventText, setNewEventText] = useState("");
  const [newEventRepeatsYearly, setNewEventRepeatsYearly] = useState(false);
  const [eventForDate, setEventForDate] = useState(null);
  const [eventHour, setEventHour] = useState(null);
  const [eventDetail, setEventDetail] = useState(null);
  const [eventDetailPosition, setEventDetailPosition] = useState(null);
  const [toastMessage, setToastMessage] = useState("");
  const inputTrigger = useRef(null);
  const eventDetailRef = useRef(null);
  const eventDetailTriggerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const positionFrameRef = useRef(null);

  const closeEventDetail = useCallback((restoreFocus = true) => {
    setChoosingColor(false);
    setEventDetail(null);
    setEventDetailPosition(null);
    if (restoreFocus) eventDetailTriggerRef.current?.focus();
  }, []);

  const openEventDetail = useCallback((event, date, trigger) => {
    eventDetailTriggerRef.current = trigger;
    setEventDetailPosition(null);
    setEventDetail({ event, date });
  }, []);

  const showToast = useCallback((message) => {
    setToastMessage(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(""), 1800);
  }, []);

  const openEventInput = useCallback((date, hour = null) => {
    setEventHour(hour);
    inputTrigger.current = document.activeElement;
    setSelectedDate(date);
    setEventForDate(date);
    setShowEventInput(true);
    setNewEventText("");
    setNewEventRepeatsYearly(false);
  }, []);

  const handleDateClick = useCallback((date) => {
    if (eventDetail) {
      closeEventDetail();
      return;
    }
    openEventInput(date);
  }, [closeEventDetail, eventDetail, openEventInput]);

  const addEvent = useCallback(() => {
    if (!newEventText.trim() || !eventForDate) return;
    const key = formatDateKey(eventForDate);
    const newEvent = {
      id: Date.now(),
      text: newEventText.trim(),
      createdAt: new Date().toISOString(),
      allDay: eventHour === null,
      ...(eventHour === null ? {} : { hour: eventHour }),
      repeatYearly: newEventRepeatsYearly,
    };
    setCalendars(prev => ({ ...prev, icloud: prev.icloud.map(item => item.id === "calendar" ? { ...item, checked: true } : item) }));
    setEvents(prev => ({
      ...prev,
      [key]: [...(prev[key] || []), newEvent]
    }));
    setNewEventText("");
    setNewEventRepeatsYearly(false);
    setShowEventInput(false);
  }, [newEventText, newEventRepeatsYearly, eventForDate, eventHour, formatDateKey]);

  const deleteEvent = useCallback((eventId, date) => {
    if (eventId === BIRTHDAY_EVENT.id) {
      setHiddenEventIds((ids) => ids.includes(eventId) ? ids : [...ids, eventId]);
    }
    setEvents(prev => Object.fromEntries(
      Object.entries(prev)
        .map(([key, dateEvents]) => [key, dateEvents.filter((event) => event.id !== eventId)])
        .filter(([, dateEvents]) => dateEvents.length > 0),
    ));
  }, []);

  const handleUnsubscribe = useCallback(() => {
    if (!eventDetail) return;
    const trigger = eventDetailTriggerRef.current;
    deleteEvent(eventDetail.event.id, eventDetail.date);
    showToast(eventDetail.event.type === "birthday" ? `Berhenti berlangganan: ${eventDetail.event.text}` : "Event deleted");
    closeEventDetail(false);
    trigger?.closest(".calendar-day")?.focus();
  }, [closeEventDetail, deleteEvent, eventDetail, showToast]);

  const [choosingColor, setChoosingColor] = useState(false);
  function changeColor(color) {
    const id = eventDetail.event.id;
    setEvents(prev => Object.fromEntries(Object.entries(prev).map(([key, items]) => [
      key, items.map(item => item.id === id ? { ...item, color } : item),
    ])));
    setEventDetail(prev => ({ ...prev, event: { ...prev.event, color } }));
    setChoosingColor(false);
  }

  const updateEventDetailPosition = useCallback(() => {
    if (!eventDetail || !eventDetailRef.current || !eventDetailTriggerRef.current) return;

    const chipRect = eventDetailTriggerRef.current.getBoundingClientRect();
    const popover = eventDetailRef.current;
    const viewportWidth = window.innerWidth || 1024;
    const viewportHeight = window.innerHeight || 768;
    const popoverWidth = popover.offsetWidth || Math.min(520, viewportWidth - 20);
    const popoverHeight = popover.offsetHeight || 320;
    const centerY = chipRect.top + chipRect.height / 2;
    const gap = 14;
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

    setEventDetailPosition((previous) => {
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
  }, [eventDetail]);

  useLayoutEffect(() => {
    updateEventDetailPosition();
  }, [updateEventDetailPosition]);

  useEffect(() => {
    if (!eventDetail) return undefined;

    eventDetailRef.current?.focus();

    const dismissEventDetail = (event) => {
      if (event.type === "keydown" && (event.key !== "Escape" || event.isComposing ||
        !eventDetailRef.current?.contains(document.activeElement))) return;
      if (event.type === "click" && event.target.closest(".calendar-event-detail, .calendar-day-event")) return;
      closeEventDetail(event.type === "keydown");
    };

    document.addEventListener("click", dismissEventDetail);
    document.addEventListener("keydown", dismissEventDetail);
    window.addEventListener("resize", dismissEventDetail);
    return () => {
      document.removeEventListener("click", dismissEventDetail);
      document.removeEventListener("keydown", dismissEventDetail);
      window.removeEventListener("resize", dismissEventDetail);
    };
  }, [closeEventDetail, eventDetail, updateEventDetailPosition]);

  useEffect(() => {
    if (!eventDetail) return undefined;

    const schedulePositionUpdate = () => {
      if (positionFrameRef.current !== null) return;
      const requestFrame = window.requestAnimationFrame
        ? window.requestAnimationFrame.bind(window)
        : window.setTimeout.bind(window);
      positionFrameRef.current = requestFrame(() => {
        positionFrameRef.current = null;
        updateEventDetailPosition();
      });
    };

    window.addEventListener("scroll", schedulePositionUpdate, true);
    window.addEventListener("mousemove", schedulePositionUpdate);

    return () => {
      window.removeEventListener("scroll", schedulePositionUpdate, true);
      window.removeEventListener("mousemove", schedulePositionUpdate);
      if (positionFrameRef.current !== null) {
        window.cancelAnimationFrame?.(positionFrameRef.current);
        window.clearTimeout(positionFrameRef.current);
        positionFrameRef.current = null;
      }
    };
  }, [eventDetail, updateEventDetailPosition]);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  const results = useMemo(() => searchEvents(visibleEvents, searchQuery, currentYear), [visibleEvents, searchQuery, currentYear]);
  const pendingResult = useRef(null);
  const search = useRef(null);
  const grid = useRef(null);
  function chooseResult(result) {
    pendingResult.current = result;
    setSelectedDate(result.date);
    setView("Day");
    setSearchQuery("");
  }

  useLayoutEffect(() => {
    const result = pendingResult.current;
    if (!result) return;
    pendingResult.current = null;
    const index = getEventsForDate(result.date).indexOf(result.event);
    const chip = grid.current?.querySelector(`[data-event-index="${index}"]`);
    if (chip) {
      chip.scrollIntoView?.({ block: "nearest" });
      openEventDetail(result.event, result.date, chip);
    }
  }, [selectedDate]);

  function eventChip(evt, date, i) {
    return (
    <button
      key={`${evt.id}-${i}`}
      data-event-index={i}
      type="button"
      className={`calendar-day-event ${evt.type === "birthday" ? "birthday" : ""}`}
      aria-label={`Open ${evt.text}`}
      title={evt.text}
      style={evt.color ? { borderLeft: `3px solid ${evt.color}` } : undefined}
      onClick={(event) => {
        event.stopPropagation();
        openEventDetail(evt, date, event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          openEventDetail(evt, date, event.currentTarget);
        }
      }}
    >
      <span className="calendar-event-indicator" aria-hidden="true">
        {evt.type === "birthday" ? (
          <FiHeart data-calendar-icon="heart" aria-hidden="true" />
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm-3 8v10h16V10H4z" /></svg>
        )}
      </span>
      <span className="calendar-event-title">{isTimed(evt) && `${hourLabel(evt.hour)} `}{evt.text}</span>
    </button>
    );
  }

  const schedule = view === "Day" || view === "Week";
  const occurrences = days.map(getEventsForDate);
  return (
    <div className="calendar">
      {/* ── Title Bar ── */}
      <div className="calendar-titlebar" onPointerDown={(e) => !e.target.closest('.calendar-traffic-light') && onTitlePointerDown(e)}>
        <div className="calendar-traffic-lights">
          <button aria-label="Close" className="calendar-traffic-light calendar-traffic-light--close" onClick={onClose} />
          <button aria-label="Minimize" className="calendar-traffic-light calendar-traffic-light--minimize" onClick={onMinimize} />
          <button aria-label="Zoom" className="calendar-traffic-light calendar-traffic-light--zoom" onClick={onZoom} />
        </div>
        <div className="calendar-toolbar">
          <button className="calendar-toolbar-btn" aria-label="Calendars" title="Calendars"
            aria-expanded={showCalendars} onClick={() => setShowCalendars(open => !open)}>
            <svg width="17" height="15" viewBox="0 0 18 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="1" y="1" width="16" height="14" rx="3"/><path d="M7 1v14"/>
            </svg>
          </button>
          {/* Create Event Button */}
          <button className="calendar-create-btn" aria-label="Add event" onClick={() => openEventInput(selectedDate)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 0a1 1 0 0 1 1 1v6h6a1 1 0 0 1 0 2H9v6a1 1 0 0 1-2 0V9H1a1 1 0 0 1 0-2h6V1a1 1 0 0 1 1-1z"/>
            </svg>
          </button>
          <div className="calendar-view-switcher">
            {['Day', 'Week', 'Month', 'Year'].map(v => (
              <button
                key={v}
                className={`calendar-view-btn ${view === v ? 'active' : ''}`}
                aria-pressed={view === v}
                onClick={() => setView(v)}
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
              chooseResult(results[0]);
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const items = [...e.currentTarget.querySelectorAll("input, button")];
              items.at((items.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1)) % items.length).focus();
            }
          }}>
            <svg className="calendar-search-icon" viewBox="0 0 16 16" fill="currentColor">
              <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z"/>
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
      </div>

      {/* ── Main Content ── */}
      <div className="calendar-body">
        {/* Sidebar */}
        <div className="calendar-sidebar" hidden={!showCalendars}>
          {/* Calendars List */}
          <div className="calendar-section">
            <span className="calendar-section-title">iCloud</span>
            {calendars.icloud.map(cal => (
              <label key={cal.id} className="calendar-list-item">
                <input
                  type="checkbox"
                  disabled={!["calendar", "birthdays"].includes(cal.id)}
                  checked={cal.checked}
                  onChange={() => toggleCalendar(cal.id)}
                  style={{ accentColor: cal.color }}
                />
                <span className="calendar-list-color" style={{ backgroundColor: cal.color }} />
                <span className="calendar-list-name">{cal.name}</span>
              </label>
            ))}
          </div>

          <div className="calendar-section">
            <span className="calendar-section-title">Other</span>
            {calendars.other.map(cal => (
              <label key={cal.id} className="calendar-list-item">
                <input
                  type="checkbox"
                  disabled={!["calendar", "birthdays"].includes(cal.id)}
                  checked={cal.checked}
                  onChange={() => toggleCalendar(cal.id)}
                  style={{ accentColor: cal.color }}
                />
                <span className="calendar-list-color" style={{ backgroundColor: cal.color }} />
                <span className="calendar-list-name">{cal.name}</span>
              </label>
            ))}
          </div>

          {/* Mini Calendar */}
          <div className="calendar-mini-wrapper">
            <div className="calendar-mini-header">
              <button className="calendar-mini-nav" aria-label="Previous month" onClick={() => navigate(-1, "Month")}>‹</button>
              <span className="calendar-mini-title">{monthNames[currentMonth]} {currentYear}</span>
              <button className="calendar-mini-nav" aria-label="Next month" onClick={() => navigate(1, "Month")}>›</button>
            </div>
            <div className="calendar-mini-grid">
              {dayNamesShort.map(day => (
                <div key={day} className="calendar-mini-day-name">{day}</div>
              ))}
              {miniCalendarDays.map((date, index) => {
                if (date.getMonth() !== currentMonth) return <span key={index} />;
                const hasEvents = getEventsForDate(date).length > 0;
                return (
                  <button aria-label={formatDay(date)}
                    key={index}
                    className={`calendar-mini-day ${!date ? 'empty' : ''} ${isToday(date) ? 'today' : ''} ${isSelected(date) ? 'selected' : ''}`}
                    onClick={() => setSelectedDate(date)}
                  >
                    <span className="calendar-mini-day-num">{date?.getDate()}</span>
                    {hasEvents && <span className="calendar-mini-dot" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main Calendar Grid */}
        <div className="calendar-main">
          {/* Header */}
          <div className="calendar-main-header">
            <h1 className="calendar-main-title">{title}</h1>
            <div className="calendar-main-nav">
              <button className="calendar-nav-btn" aria-label={`Previous ${view}`} onClick={() => navigate(-1)}>‹</button>
              <button className="calendar-today-btn" onClick={goToToday}>Today</button>
              <button className="calendar-nav-btn" aria-label={`Next ${view}`} onClick={() => navigate(1)}>›</button>
            </div>
          </div>

          {view === "Year" ? (
            <div className="calendar-year">
              {monthNames.map((month, index) => (
                <section className="calendar-year-month" key={month}>
                  <button className="calendar-year-title" onClick={() => {
                    setSelectedDate(new Date(currentYear, index, 1));
                    setView("Month");
                  }}>{month}</button>
                  <div className="calendar-mini-grid">
                    {dayNamesShort.map(day => <span key={day}>{day}</span>)}
                    {calendarDays(new Date(currentYear, index, 1), "Month").map((date, i) =>
                      date.getMonth() !== index ? <span key={i} /> :
                      <button key={i} className={`calendar-mini-day ${isToday(date) ? "today" : ""} ${isSelected(date) ? "selected" : ""}`}
                        aria-label={formatDay(date)} onClick={() => {
                          setSelectedDate(date);
                          setView("Day");
                        }}>
                        {date.getDate()}
                        {getEventsForDate(date).length > 0 && <span className="calendar-mini-dot" />}
                      </button>
                    )}
                  </div>
                </section>
              ))}
            </div>
          ) : <>
          <div className={`calendar-weekdays calendar-weekdays--${view}`}>
            {days.slice(0, 7).map(date => (
              <div key={formatDateKey(date)} className="calendar-weekday">
                <span className="calendar-weekday-name">{dayNamesFull[date.getDay()].slice(0, view === "Day" ? 9 : 3)}</span>
              </div>
            ))}
          </div>

          <div className={schedule ? "calendar-schedule" : "calendar-month"} ref={grid}>
          <div className={`calendar-grid calendar-grid--${view}`}>
            {days.map((date, index) => {
              const isCurrentMonth = view !== "Month" || date.getMonth() === currentMonth;
              const allEvents = occurrences[index];
              const dayEvents = schedule ? allEvents.filter(evt => !isTimed(evt)) : allEvents;
              const eventCount = dayEvents.length;
              const hasEvents = eventCount > 0;
              const limit = view === "Month" ? 3 : eventCount;

              return (
                <div
                  key={index}
                  data-date={formatDateKey(date)}
                  tabIndex={0}
                  aria-label={formatDay(date)}
                  onKeyDown={e => {
                    if (e.key === "Enter" && e.target === e.currentTarget) handleDateClick(date);
                  }}
                  className={`calendar-day ${!isCurrentMonth ? 'other-month' : ''} ${isToday(date) ? 'today' : ''} ${isSelected(date) ? 'selected' : ''}`}
                  onClick={() => handleDateClick(date)}
                >
                  <span className="calendar-day-num">{date.getDate()}</span>
                  {hasEvents && (
                    <div className="calendar-day-events">
                      {dayEvents.slice(0, limit).map(evt => eventChip(evt, date, allEvents.indexOf(evt)))}
                      {eventCount > limit && (
                        <button className="calendar-day-more" onClick={e => {
                          e.stopPropagation();
                          setSelectedDate(date);
                          setView("Day");
                        }}>+{eventCount - limit} more</button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {schedule && <div className="calendar-hours" style={{ gridTemplateColumns: `54px repeat(${days.length}, minmax(0, 1fr))` }}>
            {hours.map(hour => (
              <React.Fragment key={hour}>
                <span className="calendar-hour-label">{hourLabel(hour)}</span>
                {days.map((date, index) => (
                  <div className="calendar-slot" key={index}>
                    <button className="calendar-hour-add" aria-label={`Add event ${formatDay(date)} ${hourLabel(hour)}`}
                      onClick={() => openEventInput(date, hour)} />
                    {occurrences[index].map((evt, i) => isTimed(evt) && evt.hour === hour && eventChip(evt, date, i))}
                  </div>
                ))}
              </React.Fragment>
            ))}
          </div>}
          </div>
          </>}

          {/* Event Input Popup */}
          {showEventInput && eventForDate && (
            <div className="calendar-event-popup" role="dialog" aria-label="Add event"
              onKeyDown={e => {
                if (e.key === "Escape" && !e.nativeEvent.isComposing) {
                  setShowEventInput(false);
                  inputTrigger.current?.focus();
                }
              }}>
              <div className="calendar-event-popup-header">
                <span className="calendar-popup-title">
                  {formatDay(eventForDate)} · {eventHour === null ? "All-day" : hourLabel(eventHour)}
                </span>
                <button className="calendar-popup-close" onClick={() => setShowEventInput(false)}>×</button>
              </div>
              <input
                type="text"
                className="calendar-popup-input"
                placeholder="Add event..."
                value={newEventText}
                onChange={(e) => setNewEventText(e.target.value)}
                onKeyDown={(e) => !e.nativeEvent.isComposing && e.key === 'Enter' && addEvent()}
                autoFocus
              />
              <label className="calendar-popup-repeat">
                <input
                  type="checkbox"
                  name="repeat-yearly"
                  checked={newEventRepeatsYearly}
                  onChange={(event) => setNewEventRepeatsYearly(event.target.checked)}
                />
                Repeat yearly
              </label>
              <button className="calendar-popup-add" onClick={addEvent}>Add</button>
            </div>
          )}
          {eventDetail && createPortal(
            <section
              ref={eventDetailRef}
              className={`calendar-event-detail calendar-event-detail--open ${eventDetailPosition?.flip ? "calendar-event-detail--flip" : ""}`}
              role="dialog"
              tabIndex={-1}
              aria-labelledby="calendar-event-detail-title"
              style={{
                top: `${eventDetailPosition?.top ?? 8}px`,
                left: `${eventDetailPosition?.left ?? 8}px`,
                "--calendar-event-arrow-top": `${eventDetailPosition?.arrowTop ?? 32}px`,
              }}
            >
              <div className="calendar-event-detail-section calendar-event-detail-header">
                <h2 id="calendar-event-detail-title">{eventDetail.event.text}</h2>
                <button type="button" className="calendar-event-detail-color" aria-label="Change event color" aria-expanded={choosingColor} disabled={eventDetail.event.id == null} onClick={() => {
                  setChoosingColor(!choosingColor);
                  if (!choosingColor) showToast("Pemilih warna");
                }}>
                  <span style={{ backgroundColor: eventDetail.event.color }} className={`calendar-event-detail-dot ${eventDetail.event.type === "birthday" ? "birthday" : ""}`} aria-hidden="true" />
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 5l4 4H8l4-4zm0 14l-4-4h8l-4 4z" /></svg>
                </button>
              </div>

              {choosingColor && <div className="calendar-colors">
                {Object.entries({ Red: "#ff453a", Orange: "#ff9f0a", Green: "#30d158", Blue: "#0a84ff", Purple: "#bf5af2" }).map(([name, color]) => (
                  <button key={name} aria-label={name} style={{ backgroundColor: color }} onClick={() => changeColor(color)} />
                ))}
              </div>}
              <div className="calendar-event-detail-section calendar-event-detail-when">
                <div className="calendar-event-detail-when-text">
                  <span className="calendar-event-detail-date">{eventDetail.date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                  {isTimed(eventDetail.event) && <span>{hourLabel(eventDetail.event.hour)}</span>}
                  {eventDetail.event.repeatYearly && <span className="calendar-event-detail-repeat">Repeats yearly</span>}
                </div>
                <button type="button" className="calendar-event-detail-repeat-settings" aria-label="Repeat settings" disabled>
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" /></svg>
                </button>
              </div>

              <div className="calendar-event-detail-footer">
                <button type="button" className="calendar-event-detail-unsubscribe" disabled={eventDetail.event.id == null} onClick={handleUnsubscribe}>{eventDetail.event.type === "birthday" ? "Unsubscribe" : "Delete Event"}</button>
              </div>
            </section>,
            document.querySelector(".desktop") || document.body,
          )}
          {toastMessage && createPortal(
            <div className="calendar-toast calendar-toast--show">{toastMessage}</div>,
            document.querySelector(".desktop") || document.body,
          )}
        </div>
      </div>
    </div>
  );
}
