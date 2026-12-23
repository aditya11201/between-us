const MENU_HEIGHT = 28;
const DOCK_SPACE = 96;

// Minimum sizes apply to the content layout, capped by the available work area.
const minimums = {
  finder: [520, 320],
  safari: [560, 320],
  notes: [460, 260],
  terminal: [340, 220],
  settings: [520, 360],
  calendar: [760, 480],
  music: [700, 380],
  photos: [460, 320],
  preview: [460, 300],
  mail: [580, 460],
  calculator: [232, 410],
};

export const MINI_PLAYER = [320, 146];
const MINI_PLAYER_PANEL = 600;

export function readViewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}

export function fitWindow(win, viewport, resizing = false) {
  const mini = win.layout === "mini";
  const [minWidth, baseHeight] = mini ? MINI_PLAYER : minimums[win.id.split(":")[0]] ?? [320, 220];
  const minHeight = baseHeight + (mini && win.miniPanel ? MINI_PLAYER_PANEL : 0);
  const fixed = mini || win.id === "calculator";
  const right = viewport.width;
  const bottom = Math.max(MENU_HEIGHT + 1, viewport.height - (viewport.dockSpace ?? DOCK_SPACE));
  if (win.isMaximized) {
    const sides = win.layout?.split("-") ?? [];
    const horizontal = sides.includes("left") || sides.includes("right");
    const vertical = sides.includes("top") || sides.includes("bottom");
    const available = (win.layout === "full" ? viewport.height : bottom) - MENU_HEIGHT;
    const width = horizontal ? Math.max(Math.floor(right / 2), Math.min(minWidth, right)) : right;
    const height = vertical ? Math.max(Math.floor(available / 2), Math.min(minHeight, available)) : available;
    const x = sides.includes("right") ? right - width : 0;
    const y = sides.includes("bottom") ? bottom - height : MENU_HEIGHT;
    return { ...win, x, y, width, height };
  }

  const width = Math.min(mini ? minWidth : Math.max(minWidth, win.width), resizing ? right - win.x : right);
  const height = Math.min(fixed ? minHeight : Math.max(Math.min(minHeight, bottom - MENU_HEIGHT - 32), win.height), bottom - (resizing ? win.y : MENU_HEIGHT));
  const x = Math.max(0, Math.min(win.x, right - width));
  const y = Math.max(MENU_HEIGHT, Math.min(win.y, bottom - height));
  return { ...win, x, y, width, height };
}

export function resizeWindow(win, edge, dx, dy, viewport) {
  const [minWidth, minHeight] = minimums[win.id.split(":")[0]] ?? [320, 220];
  const right = win.x + win.width;
  const bottom = win.y + win.height;
  const x = edge.includes("w") ? Math.max(0, Math.min(win.x + dx, right - minWidth)) : win.x;
  const y = edge.includes("n") ? Math.max(MENU_HEIGHT, Math.min(win.y + dy, bottom - minHeight)) : win.y;
  const width = edge.includes("e") ? win.width + dx : right - x;
  const height = edge.includes("s") ? win.height + dy : bottom - y;
  return fitWindow({ ...win, x, y, width, height }, viewport, true);
}

export function centerWindow(win, viewport) {
  const layout = win.layout === "mini" ? "mini" : undefined;
  const normal = { ...win, layout, isMaximized: false };
  const { width, height } = fitWindow(normal, viewport);
  const bottom = viewport.height - (viewport.dockSpace ?? DOCK_SPACE);
  return {
    ...normal,
    x: Math.round((viewport.width - width) / 2),
    y: Math.max(MENU_HEIGHT, Math.round((bottom + MENU_HEIGHT - height) / 2)),
  };
}
