import { useId } from "react";
import { icon, Line, Solid } from "@/ui/icons.jsx";

export const RadioIcon = icon(22, 16, (
  <>
    <circle cx="11" cy="8" r="1.5" />
    <Line width="1.25" d="M8.3 5.4a3.8 3.8 0 0 0 0 5.2M13.7 5.4a3.8 3.8 0 0 1 0 5.2M6.1 3.2a6.9 6.9 0 0 0 0 9.6M15.9 3.2a6.9 6.9 0 0 1 0 9.6M3.9 1.1a9.9 9.9 0 0 0 0 13.8M18.1 1.1a9.9 9.9 0 0 1 0 13.8" />
  </>
));

export const ClockIcon = icon(17, 17, (
  <>
    <circle cx="8.5" cy="8.5" r="7.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <Line d="M8.5 3.7V9H4.4" />
  </>
));

export const MicrophoneIcon = icon(17, 17, (
  <>
    <path d="M11 1.4a3.15 3.15 0 0 1 4.5 4.6z" />
    <path d="M9.9 2.4l4.7 4.6c-1 .9-2.2 1.2-3.6 1L9 6c-.2-1.4.1-2.6.9-3.6z" />
    <Line width="1.2" d="M9.2 6.3L2.1 13.4c-.5.7.3 1.7 1.1 1.3L10.8 8M2.2 14.6L.8 16" />
    <Line width="1.6" strokeLinecap="butt" d="M8.6 10v6.9" />
  </>
));

export const AlbumsIcon = icon(15, 19.4, (
  <>
    <rect x=".95" y="5.5" width="13.1" height="13.1" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <Line width="1.2" d="M2.6 2.9h9.8" />
    <Line width="1.1" d="M4.3.7h6.4" />
  </>
));

export const NoteIcon = icon(10, 16.5, (
  <path d="M4.3 1.8c0-.5.2-.8.7-.9L9.3 0c.4-.1.7.1.7.5v3.6c0 .3-.2.5-.5.6l-3.7.8v8c0 1.9-1.4 3-3.2 3-1.5 0-2.6-.9-2.6-2.2S.9 12.3 2.3 12l1.3-.3c.5-.1.7-.4.7-.8z" />
));

const cells = [0.75, 6.6, 12.45];
export const GridIcon = icon(16.6, 16.6, cells.flatMap(x => cells.map(y => (
  <rect key={`${x} ${y}`} x={x} y={y} width="3.4" height="3.4" rx=".7" fill="none" stroke="currentColor" strokeWidth="1.3" />
))));

export const PlaylistIcon = icon(18, 15, (
  <>
    <Line width="1.3" d="M.8 1.8h8.4M.8 6.3h8.4M.8 10.8h5" />
    <path d="M12.6 1.5c0-.4.2-.6.6-.7L17 0c.3-.1.6.1.6.4v2.5c0 .3-.2.4-.4.5l-3.4.7v7.7c0 1.6-1.2 2.6-2.7 2.6-1.3 0-2.1-.8-2.1-1.9s.8-1.7 2-1.9l1-.2c.4-.1.6-.3.6-.7z" />
  </>
));

export const SortedIcon = icon(8, 5, <Line width="1.2" d="M.9 4L4 .9 7.1 4" />);
export const CheckIcon = icon(15, 15, <Line width="1.8" d="M1.2 8.2l4.4 5.4L13.7 1.3" />);

export const ShuffleIcon = icon(13, 10.6, (
  <>
    <Line width="1.3" d="M.8 2.25h1.4c2.9 0 3.7 6.1 6.9 6.1h1.4M.8 8.35h1.4c2.9 0 3.7-6.1 6.9-6.1h1.4" />
    <Solid round=".6" d="M10.3.4l2.4 1.85-2.4 1.85zM10.3 6.5l2.4 1.85-2.4 1.85z" />
  </>
));

const back = "M11.2 5.6v.9c0 1.1-.7 1.75-1.8 1.75H4.5";
const backHead = "M4.8 6.4L2.4 8.25l2.4 1.85z";
export const RepeatIcon = icon(12, 10.5, (
  <>
    <Line width="1.4" d={`M.8 4.9V4c0-1.1.7-1.75 1.8-1.75h4.9${back}`} />
    <Solid round=".6" d={`M7.2.4l2.4 1.85-2.4 1.85z${backHead}`} />
  </>
));
export const RepeatOneIcon = icon(12, 10.5, (
  <>
    <Line width="1.4" d={`M.8 4.9V4c0-1.1.7-1.75 1.8-1.75h3.5${back}`} />
    <Solid round=".6" d={`M5.8.4l2.4 1.85-2.4 1.85z${backHead}`} />
    <Line width="1.2" d="M9.9 1.5l1.1-.7v3.6" />
  </>
));

export const PreviousIcon = icon(19.5, 11.2, <Solid round="1.7" d="M1 5.6L8.9 1v9.2zM10.7 5.6L18.6 1v9.2z" />);
export const NextIcon = icon(19.5, 11.2, <Solid round="1.7" d="M18.5 5.6L10.6 1v9.2zM8.8 5.6L.9 1v9.2z" />);

export const LyricsIcon = icon(18.7, 17.7, (
  <>
    <Line d="M3.7.75H15a2.95 2.95 0 0 1 2.95 2.95v7.1A2.95 2.95 0 0 1 15 13.75H9L5.4 16.9v-3.15H3.7A2.95 2.95 0 0 1 .75 10.8V3.7A2.95 2.95 0 0 1 3.7.75z" />
    <circle cx="6.95" cy="6.3" r="1.75" />
    <circle cx="11.55" cy="6.3" r="1.75" />
    <Line width=".9" d="M8.25 6.3c0 1.6-.7 2.6-2 3.1M12.85 6.3c0 1.6-.7 2.6-2 3.1" />
  </>
));

export const QueueIcon = icon(17.3, 12.6, (
  <>
    <circle cx="1.25" cy="1.3" r="1.25" /><circle cx="1.25" cy="6.3" r="1.25" /><circle cx="1.25" cy="11.3" r="1.25" />
    <Line width="1.6" d="M5 1.3h11.5M5 6.3h11.5M5 11.3h11.5" />
  </>
));

// Both arrows point inwards, because the button opens the smaller window.
export const ShrinkIcon = icon(18, 18, <Line width="2" d="M10.7 2.3v5h5M10.9 7.1l5.7-5.7M7.3 15.7v-5h-5M7.1 10.9l-5.7 5.7" />);

export const NotesIcon = icon(70.3, 89.3, (
  <path d="M20.7 13.5q0-3.7 3.6-4.6L66 .1q4.3-.6 4.3 3.9v63c0 8.5-6.8 13.3-13.3 13.3-7.5 0-12.5-4.3-12.5-10.4 0-6.4 4.5-10.1 12-11.6l5.5-1.2q3.3-.8 3.3-4.1V24.8q0-3.6-3.5-2.9l-32.8 6.9q-3.2.7-3.2 4v42.7C25.8 84 19 89.3 11 89.3 4.5 89.3 0 84.8 0 79.2c0-6.4 4.5-10.2 12-11.8l5.3-1.1q3.4-.8 3.4-4.3z" />
));

const waves = ["M13.1 4.4c1.5 1.9 1.5 4.3 0 6.2", "M16.3 2.1c2.7 3.2 2.7 7.6 0 10.8", "M19.5-.1c3.6 4.5 3.6 10.7 0 15.2"];

// `level` lights that many waves. The others are faint, or left out with `plain`.
export function SpeakerIcon({ level = 0, muted, plain, ...props }) {
  const mask = useId();
  const width = plain ? [10.5, 15, 19][level] : 23;
  return (
    <svg width={width} height="16" viewBox={`0 -.5 ${width} 16`} fill="currentColor" aria-hidden="true" {...props}>
      {muted && (
        <mask id={mask} maskUnits="userSpaceOnUse" x="-1" y="-1" width="26" height="18">
          <path fill="#fff" d="M-1-1h26v18H-1z" />
          <path stroke="#000" strokeWidth="4.5" d="M.5.5l14 14" />
        </mask>
      )}
      <path mask={muted ? `url(#${mask})` : undefined} d="M1.3 3.6h2.5c.4 0 .7-.1 1-.4L8.7.3c.9-.7 1.8-.3 1.8.8v12.8c0 1.1-.9 1.5-1.8.8l-3.9-2.9c-.3-.3-.6-.4-1-.4H1.3c-.9 0-1.3-.4-1.3-1.3V4.9c0-.9.4-1.3 1.3-1.3z" />
      {muted
        ? <Line width="1.6" d="M1 1l13.5 13.5" />
        : waves.slice(0, plain ? level : 3).map((wave, index) => <Line key={wave} d={wave} opacity={index < level ? 1 : 0.3} />)}
    </svg>
  );
}
