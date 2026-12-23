const tiles = [
  ["Fill Desktop", "full"],
  ["Tile Left", "left"], ["Tile Right", "right"],
  ["Tile Top", "top"], ["Tile Bottom", "bottom"],
  ["Top Left", "top-left"], ["Top Right", "top-right"],
  ["Bottom Left", "bottom-left"], ["Bottom Right", "bottom-right"],
];

export function windowLayouts(win, layoutWindow, { includeRestore = true } = {}) {
  if (!win || !layoutWindow) return [];
  const fixed = win.id === "calculator" || win.layout === "mini";
  const items = [["Center", "center"]];
  if (!fixed) items.push(...tiles);
  if (!fixed && includeRestore) items.push(["Return to Previous Size", null]);
  return items.map(([label, mode]) => ({
    label,
    disabled: mode === null ? !win.isMaximized : win.layout === mode,
    action: () => layoutWindow(win.id, mode),
  }));
}
