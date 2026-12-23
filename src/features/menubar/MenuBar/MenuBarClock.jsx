import { useEffect, useState, useRef, memo } from "react";
import { CalendarWidget } from "@/ui/CalendarWidget/CalendarWidget";

function ClockFace() {
  const [date, setDate] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setDate(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const minute = date.getMinutes() + date.getSeconds() / 60;
  return (
    <svg viewBox="0 0 160 160" className="clock-face" aria-label={date.toLocaleTimeString()} role="img">
      <circle cx="80" cy="80" r="78" fill="#fafafa" />
      {Array.from({ length: 60 }, (_, i) => (
        <path key={i} transform={`rotate(${6 * i} 80 80)`}
          d={i % 5 ? "M80 6v4" : "M80 6v9"} stroke={i % 5 ? "#aaa" : "#222"} strokeWidth={i % 5 ? 1 : 2} />
      ))}
      {[12,3,6,9].map((n,i) => (
        <text key={n} x={[80,133,80,27][i]} y={[33,86,139,86][i]} textAnchor="middle" fill="#161616" fontSize="18">{n}</text>
      ))}
      <g stroke="#111" strokeWidth="5" strokeLinecap="round">
        <path d="M80 80V41" transform={`rotate(${date.getHours() * 30 + minute / 2} 80 80)`} />
        <path d="M80 80V22" transform={`rotate(${minute * 6} 80 80)`} />
        <path d="M80 98V11" transform={`rotate(${date.getSeconds() * 6} 80 80)`} strokeWidth="1.6" stroke="#ff9500" />
      </g>
      <circle cx="80" cy="80" r="3" fill="#ff9500" />
    </svg>
  );
}

export const MenuBarClock = memo(function MenuBarClock({ onOpenCalendar, dismissMenus }) {
  const [time, setTime] = useState(() => new Date());
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const timer = setTimeout(() => setTime(new Date()), 60000 - time.getTime() % 60000);
    return () => clearTimeout(timer);
  }, [time]);
  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!ref.current.contains(event.target)) setOpen(false); };
    const close = () => setOpen(false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("between-us:lock", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("between-us:lock", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="menu-clock" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={event => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        ref.current.querySelector("button").focus();
        event.stopPropagation();
      }
    }}>
      <button type="button" aria-label="Clock and Calendar" aria-expanded={open}
        onClick={() => { dismissMenus?.(); setOpen(!open); }}>
        <span className="menuBar__date">{time.toLocaleDateString("en-US", {weekday:"short", month:"short", day:"numeric"})}</span>
        <span className="menuBar__time">{time.toLocaleTimeString("en-US", {hour:"numeric", minute:"2-digit", hour12:true})}</span>
      </button>
      {open && <div className="clock-panel">
        <ClockFace />
        <button type="button" aria-label="Open Calendar" onClick={() => { setOpen(false); onOpenCalendar(); }}>
          <CalendarWidget />
        </button>
      </div>}
    </div>
  );
});
