// Drawn at the size they have in the apps of macOS, so one unit is one point.
export function icon(width, height, art) {
  return function MacIcon(props) {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="currentColor" aria-hidden="true" {...props}>
        {art}
      </svg>
    );
  };
}

export function Line({ width = 1.5, ...props }) {
  return <path fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" {...props} />;
}

// The outline rounds the corners.
export function Solid({ round, ...props }) {
  return <path stroke="currentColor" strokeWidth={round} strokeLinejoin="round" {...props} />;
}

export const SearchIcon = icon(17, 17, (
  <>
    <circle cx="7" cy="7" r="5.85" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <Line width="2" d="M11.6 11.6l4.1 4" />
  </>
));

export const ClearIcon = icon(14, 14, (
  <path fillRule="evenodd" d="M7 .3a6.7 6.7 0 1 1 0 13.4A6.7 6.7 0 0 1 7 .3zM4.3 5.2L6.1 7 4.3 8.8l.9.9L7 7.9l1.8 1.8.9-.9L7.9 7l1.8-1.8-.9-.9L7 6.1 5.2 4.3z" />
));

export const SortIcon = icon(17, 11, <Line width="1.4" d="M.8 1.2h15.4M2.5 5.4h12M4.3 9.6h8.4" />);
export const PlusIcon = icon(15, 15, <Line width="1.6" d="M7.5 1v13M1 7.5h13" />);
export const BackIcon = icon(9, 15, <Line width="1.9" d="M7.7 1.2L1.3 7.5l6.4 6.3" />);
export const ForwardIcon = icon(8, 13, <Line width="2" d="M1.3 1.3l5.2 5.2-5.2 5.2" />);
export const MoreIcon = icon(16, 4, <path d="M1.8 2h0M8 2h0M14.2 2h0" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />);
export const PlayIcon = icon(19, 21, <Solid round="3" d="M1.6 1.6v17.8l15.9-8.9z" />);
export const PauseIcon = icon(16, 21.4, <><rect width="6.5" height="21.4" rx="1.1" /><rect x="9.5" width="6.5" height="21.4" rx="1.1" /></>);
