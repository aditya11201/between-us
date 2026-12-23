import { icon, Line, Solid } from "@/ui/icons.jsx";

// ─── Sidebar ──────────────────────────────────────────────────────
export const LibraryIcon = icon(20.5, 16.75, (
  <>
    <Line width="1.4" d="M2.9 12.4A2.15 2.15 0 0 1 .7 10.25v-7.4A2.15 2.15 0 0 1 2.85.7h10.8a2.15 2.15 0 0 1 2.15 2.1" />
    <rect x="4.75" y="4.45" width="15" height="11.55" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="10" cy="8.4" r="1.9" />
    <path d="M4.9 13.5l2.7-2.1c.4-.3.9-.3 1.3 0l1.5 1.3 3.5-3.2c.5-.4 1.1-.4 1.6 0l4.1 3.8v1.4c0 .8-.6 1.3-1.4 1.3H6.3c-.8 0-1.4-.5-1.4-1.3z" />
  </>
));

export const StackIcon = icon(17.5, 18.75, (
  <>
    <Line width="1.15" d="M4.2.6h9.1M2.5 2.95h12.5" />
    <rect x=".75" y="5.35" width="16" height="12.65" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </>
));

const heart = "M8.25 14.4C4.1 11.6.75 8.4.75 5 .75 2.5 2.5.75 4.75.75c1.5 0 2.75.8 3.5 2.2.75-1.4 2-2.2 3.5-2.2 2.25 0 4 1.75 4 4.25 0 3.4-3.35 6.6-7.5 9.4z";
export const HeartIcon = icon(16.5, 15.2, <Line d={heart} />);
export const HeartFillIcon = icon(16.5, 15.2, <Solid round="1.5" d={heart} />);

export const SavedIcon = icon(18.5, 19, (
  <>
    <Line width="1.4" d="M4.6 4.7H3.2A2.5 2.5 0 0 0 .7 7.2v7a2.5 2.5 0 0 0 2.5 2.5h5.6M10.4 4.7h1.4a2.5 2.5 0 0 1 2.5 2.5v1.9" />
    <Line width="1.3" d="M7.5.7v10.9M4.4 8.7l3.1 3.1 3.1-3.1" />
    <path fillRule="evenodd" d="M14.3 10.5a4.15 4.15 0 1 1 0 8.3 4.15 4.15 0 0 1 0-8.3zm.1 1.7v2.2h-2.2v1.1h3.3v-3.3z" />
  </>
));

export const MapIcon = icon(17, 16, (
  <Line width="1.3" d="M.7 3.7v11l5-2.4 5.5 2.9 5.1-2.6V1.7a.6.6 0 0 0-.9-.6l-4.2 2.3L5.7.8 1.2 3a.9.9 0 0 0-.5.7zM5.7.8v11.5M11.2 3.4v11.8" />
));

export const VideoIcon = icon(20.5, 13.5, (
  <>
    <rect x=".75" y=".75" width="13.6" height="12" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <Line width="1.4" d="M14.6 5.6l4.2-3.5c.4-.3.9-.1.9.4v8.5c0 .5-.5.7-.9.4l-4.2-3.5" />
  </>
));

export const ScreenshotIcon = icon(16.1, 16.1, (
  <>
    <Line width="1.4" d="M.7 4.7V3A2.3 2.3 0 0 1 3 .7h1.7M11.4.7h1.7A2.3 2.3 0 0 1 15.4 3v1.7M15.4 11.4v1.7a2.3 2.3 0 0 1-2.3 2.3h-1.7M4.7 15.4H3a2.3 2.3 0 0 1-2.3-2.3v-1.7" />
    <path fillRule="evenodd" d="M4.2 4.9h1.4l.5-.7c.2-.2.4-.3.6-.3h2.7c.2 0 .4.1.6.3l.5.7h1.4c.7 0 1.2.5 1.2 1.2v4.3c0 .7-.5 1.2-1.2 1.2H4.2c-.7 0-1.2-.5-1.2-1.2V6.1c0-.7.5-1.2 1.2-1.2zM8.05 5.8a2.45 2.45 0 1 0 0 4.9 2.45 2.45 0 0 0 0-4.9zm0 .7a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5zm3.4-.6a.55.55 0 1 0 0 1.1.55.55 0 0 0 0-1.1z" />
  </>
));

export const PeopleIcon = icon(17, 17, (
  <>
    <circle cx="8.5" cy="8.5" r="7.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <ellipse cx="8.5" cy="6.8" rx="2.8" ry="3.1" />
    <path d="M2.9 14.2c1.2-1.7 3.2-2.7 5.6-2.7s4.4 1 5.6 2.7a7.9 7.9 0 0 1-11.2 0z" />
  </>
));

export const PersonIcon = icon(30, 32, (
  <>
    <ellipse cx="15" cy="7.9" rx="7.2" ry="7.9" />
    <path d="M15 18.6c8.2 0 14.9 4.3 14.9 9.6 0 2-1.3 3.4-3.5 3.4H3.6C1.4 31.6.1 30.2.1 28.2c0-5.3 6.7-9.6 14.9-9.6z" />
  </>
));

export const TrashIcon = icon(16, 18.6, (
  <>
    <Line width="1.25" d="M.65 4.1h14.7M4.9 4V2.3A1.65 1.65 0 0 1 6.55.65h2.9a1.65 1.65 0 0 1 1.65 1.65V4" />
    <Line width="1.35" d="M2.15 4.3l.75 12a1.75 1.75 0 0 0 1.75 1.65h6.7a1.75 1.75 0 0 0 1.75-1.65l.75-12" />
    <Line width=".95" d="M5.4 6.6l.25 9M8 6.6v9M10.6 6.6l-.25 9" />
  </>
));

export const LockIcon = icon(8.6, 12.6, (
  <>
    <rect y="5.1" width="8.6" height="7.5" rx="1.3" />
    <Line width="1.1" d="M1.6 5.4V3.3a2.7 2.7 0 0 1 5.4 0v2.1" />
  </>
));

export const ShareAlbumIcon = icon(18, 16, (
  <>
    <rect x=".7" y=".7" width="12.4" height="10.9" rx="2.1" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="12.9" cy="9" r="2.2" />
    <path d="M8.3 15.7c0-2 2-3.5 4.6-3.5s4.6 1.5 4.6 3.5z" />
  </>
));

export const ActivityIcon = icon(17, 17, (
  <>
    <circle cx="8.5" cy="8.5" r="7.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <Line width="1.4" d="M8.5 4v4.7l3 1.8" />
  </>
));

export const MoreCircleIcon = icon(13, 13, (
  <>
    <circle cx="6.5" cy="6.5" r="5.95" fill="none" stroke="currentColor" strokeWidth="1.1" />
    <path d="M3.5 6.5h0M6.5 6.5h0M9.5 6.5h0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </>
));

export const SidebarIcon = icon(19.5, 15.4, (
  <>
    <rect x=".75" y=".75" width="18" height="13.9" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <Line width="1.2" strokeLinecap="butt" d="M7.1 1v13.4" />
    <Line width=".95" d="M3 4.2h1.9M3 6.35h1.9M3 8.5h1.9" />
  </>
));

// ─── Toolbar ──────────────────────────────────────────────────────
export const MinusIcon = icon(15, 15, <Line width="1.6" d="M1 7.5h13" />);

export const AspectIcon = icon(15.75, 21.4, (
  <>
    <rect x=".75" y="6" width="14.25" height="9.4" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <Solid round=".6" d="M7.87.5l1.95 3.4h-3.9zM7.87 20.9l1.95-3.4h-3.9z" />
  </>
));

export const InfoIcon = icon(17, 17, (
  <>
    <circle cx="8.5" cy="8.5" r="7.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="8.35" cy="4.75" r="1.05" />
    <Line width="1.15" d="M6.9 7.5h1.9v5M6.6 12.6h4.2" />
  </>
));

export const InfoFillIcon = icon(17, 17, (
  <path fillRule="evenodd" d="M8.5 0a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zm-.15 3.7a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1zM6.6 6.95v1.15h1.6V12H6.3v1.15h4.8V12H9.4V6.95z" />
));

export const ShareIcon = icon(14.75, 18.6, (
  <>
    <Line width="1.4" d="M5 6.1H3.1A2.4 2.4 0 0 0 .7 8.5v7a2.4 2.4 0 0 0 2.4 2.4h8.55a2.4 2.4 0 0 0 2.4-2.4v-7a2.4 2.4 0 0 0-2.4-2.4h-1.9" />
    <Line width="1.4" d="M7.37 1v10.8M4.2 4L7.37.8 10.55 4" />
  </>
));

export const RotateIcon = icon(16.6, 18.1, (
  <>
    <rect x=".7" y="6.3" width="11.1" height="11.1" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <Line width="1.3" strokeLinecap="butt" d="M11.6 2.15c2.8 0 4.35 1.6 4.35 4.4v.9" />
    <Solid round=".7" d="M9.2 2.15L12 .4v3.5z" />
  </>
));

export const PopUpIcon = icon(7.5, 10.8, <Line width="1.4" d="M.8 3.7L3.75.8 6.7 3.7M.8 7.1L3.75 10 6.7 7.1" />);
export const OverflowIcon = icon(15.6, 14, <Line width="1.5" d="M.8.8L7 7 .8 13.2M8.4.8L14.6 7l-6.2 6.2" />);
export const DownIcon = icon(9.1, 5.5, <Line width="1.7" d="M.9.9l3.65 3.7L8.2.9" />);
export const CloseIcon = icon(10, 10, <Line width="1.5" d="M1 1l8 8M9 1L1 9" />);
