export function loadLayout(items, saved) {
  let positions;
  try { positions = JSON.parse(saved); } catch { positions = null; }
  return Object.fromEntries(items.map(({ path }) => {
    const pos = positions?.[path];
    const valid = [pos?.x, pos?.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1);
    return [path, valid ? { x: pos.x, y: pos.y } : null];
  }));
}

// Keep saved coordinates independent of viewport dimensions. Resolve collisions
// in display pixels, so even a small viewport still has distinct click targets.
export function placeIcons(positions, width, height) {
  const placed = {};
  const rows = Math.max(1, Math.floor(height / 100) + 1);
  const overlaps = (x, y) => Object.values(placed).some(p =>
    Math.abs(p.x - x) < 88 && Math.abs(p.y - y) < 88);
  for (const [id, pos] of Object.entries(positions)) {
    let x = Math.round((pos?.x ?? 1) * width);
    let y = Math.round((pos?.y ?? 0) * height);
    for (let i = 0; i < Object.keys(positions).length && overlaps(x, y); i++) {
      x = Math.max(0, width - Math.floor(i / rows) * 100);
      y = i % rows * 100;
    }
    placed[id] = { x, y };
  }
  return placed;
}

export function dropIcons(placed, moving, dx, dy, width, height) {
  const next = { ...placed };
  // Constrain the group once so icons keep their spacing at the edges.
  const points = moving.map(id => placed[id]);
  const offset = (axis, delta, limit) => {
    const values = points.map(point => point[axis]);
    return Math.max(-Math.min(...values), Math.min(delta, limit - Math.max(...values)));
  };
  dx = offset("x", dx, width);
  dy = offset("y", dy, height);
  for (const id of moving) {
    const start = placed[id];
    const x = start.x + dx;
    const y = start.y + dy;
    const swap = Object.keys(placed).find(other => !moving.includes(other) &&
      Math.abs(placed[other].x - x) < 88 && Math.abs(placed[other].y - y) < 88);
    if (swap) next[swap] = start;
    next[id] = { x, y };
  }
  return Object.fromEntries(Object.entries(next).map(([id, point]) =>
    [id, { x: point.x / Math.max(width, 1), y: point.y / Math.max(height, 1) }]));
}

export function selectIcon(order, selected, anchor, id, { shiftKey, metaKey, ctrlKey }) {
  if (shiftKey && order.includes(anchor)) {
    const a = order.indexOf(anchor);
    const b = order.indexOf(id);
    return order.slice(Math.min(a, b), Math.max(a, b) + 1);
  }
  if (!metaKey && !ctrlKey) return [id];
  return selected.includes(id) ? selected.filter(key => key !== id) : [...selected, id];
}
