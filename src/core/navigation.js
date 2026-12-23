export function historyFor(location) {
  return { entries: [location], index: 0 };
}

export function visit(history, location) {
  if (history.entries[history.index] === location) return history;
  const entries = [...history.entries.slice(0, history.index + 1), location];
  return { entries, index: entries.length - 1 };
}

export function step(history, direction) {
  const index = history.index + direction;
  return index < 0 || index >= history.entries.length ? history : { ...history, index };
}
