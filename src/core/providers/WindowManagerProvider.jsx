import { createContext, useContext, useMemo, useState, useReducer, useLayoutEffect } from "react";
import { MINI_PLAYER, readViewport, fitWindow, centerWindow } from "@/windows/AppWindow/windowGeometry";
import { getInitialWindowBounds } from "@/core/constants/positions";

const WindowManagerContext = createContext(null);

// Reserve the layer above app windows for the fixed brightness overlay and system UI.
const APP_WINDOW_Z_INDEX_MIN = 100;
export const APP_WINDOW_Z_INDEX_MAX = 9499;

export function getNextWindowZIndexState(windows, zCounter) {
  if (zCounter < APP_WINDOW_Z_INDEX_MAX) {
    return { windows, zIndex: zCounter + 1 };
  }

  const normalizedZIndexes = new Map(
    [...windows]
      .sort((a, b) => a.zIndex - b.zIndex)
      .map((window, index) => [window.id, APP_WINDOW_Z_INDEX_MIN + index])
  );
  const normalizedWindows = windows.map(window => ({
    ...window,
    zIndex: normalizedZIndexes.get(window.id),
  }));

  return {
    windows: normalizedWindows,
    zIndex: APP_WINDOW_Z_INDEX_MIN + normalizedWindows.length,
  };
}

function nextActive(state, removedId) {
  if (state.activeWin !== removedId) return state.activeWin;
  let next = null;
  for (const candidate of state.windows) {
    if (candidate.id === removedId || state.minimizedApps.has(candidate.id)) continue;
    if (!next || candidate.zIndex > next.zIndex) next = candidate;
  }
  return next?.id ?? null;
}

export function windowReducer(state, action) {
  const { appId } = action.payload;
  switch (action.type) {
    case "OPEN": {
      const { appName, position, payload, viewport } = action.payload;
      const existing = state.windows.some(win => win.id === appId);
      const { windows, zIndex } = getNextWindowZIndexState(state.windows, state.zCounter);
      const minimizedApps = new Set(state.minimizedApps);
      minimizedApps.delete(appId);
      const updates = payload === undefined ? { zIndex } : { zIndex, payload };
      if (payload?.maximize) Object.assign(updates, { isMaximized: true, layout: undefined });
      const p = position || getInitialWindowBounds(appId, viewport?.width, viewport?.height);
      return {
        ...state,
        windows: existing
          ? windows.map(win => win.id === appId ? { ...win, ...updates } : win)
          : [...windows, {
              id: appId, title: appName || appId,
              x: p.x, y: p.y, width: p.w, height: p.h,
              isMaximized: false, ...updates,
            }],
        openApps: existing ? state.openApps : [...state.openApps, appId],
        minimizedApps,
        activeWin: appId,
        zCounter: zIndex,
      };
    }

    case "CLOSE": {
      const minimizedApps = new Set(state.minimizedApps);
      minimizedApps.delete(appId);
      return {
        ...state,
        windows: state.windows.filter(win => win.id !== appId),
        openApps: state.openApps.filter(id => id !== appId),
        minimizedApps,
        activeWin: nextActive(state, appId),
      };
    }

    case "MINIMIZE":
      if (!state.openApps.includes(appId)) return state;
      return {
        ...state,
        minimizedApps: new Set(state.minimizedApps).add(appId),
        activeWin: nextActive(state, appId),
      };

    case "CENTER":
      return {
        ...state,
        windows: state.windows.map(win => win.id === appId ? centerWindow(win, action.payload.viewport) : win),
      };

    case "LAYOUT":
    case "MAXIMIZE":
      if (appId === "calculator") return state;
      return {
        ...state,
        windows: state.windows.map(win => {
          if (win.id !== appId) return win;
          const layout = action.payload.layout;
          if (appId === "music" && layout === "mini") {
            if (win.layout === "mini") return win;
            const { x, y, isMaximized } = win;
            const [width, height] = MINI_PLAYER;
            const { viewport } = action.payload;
            const shown = viewport ? fitWindow(win, viewport) : win;
            const miniAt = win.miniAt ?? {
              x: Math.round(shown.x + (shown.width - width) / 2),
              y: Math.round(shown.y + (shown.height - height) / 4),
            };
            return { ...win, ...miniAt, layout, isMaximized: false, restore: { x, y, isMaximized, layout: win.layout } };
          }
          if (win.layout === "mini") {
            const { restore, ...current } = win;
            const full = { ...current, ...restore, miniAt: { x: win.x, y: win.y } };
            return layout ? { ...full, layout, isMaximized: true } : full;
          }
          return { ...win, layout,
            isMaximized: action.type === "LAYOUT" ? Boolean(layout) : !win.isMaximized };
        }),
      };

    // A function gets the remembered window, which the screen may show smaller.
    case "UPDATE_RECT": {
      const { rect } = action.payload;
      return {
        ...state,
        windows: state.windows.map(win => win.id === appId && !win.isMaximized
          ? { ...win, ...(typeof rect === "function" ? rect(win) : rect) }
          : win),
      };
    }

    case "DESKTOP":
      return { ...state, activeWin: null };

    case "FOCUS": {
      if (state.activeWin === appId || state.minimizedApps.has(appId) || !state.openApps.includes(appId)) return state;
      const { windows, zIndex } = getNextWindowZIndexState(state.windows, state.zCounter);
      return {
        ...state,
        windows: windows.map(win => win.id === appId ? { ...win, zIndex } : win),
        activeWin: appId,
        zCounter: zIndex,
      };
    }

    default:
      return state;
  }
}

export function WindowManagerProvider({ children, dockSpace = 80 }) {
  const [state, dispatch] = useReducer(windowReducer, {
    windows: [],
    openApps: [],
    activeWin: null,
    minimizedApps: new Set(),
    zCounter: APP_WINDOW_Z_INDEX_MIN,
  });
  const [viewport, setViewport] = useState(readViewport);
  useLayoutEffect(() => {
    const resize = () => setViewport(readViewport());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  // Zoom and temporary viewport constraints never overwrite the user's rectangle.
  const windows = useMemo(() =>
    state.windows.map(win => fitWindow(win, { ...viewport, dockSpace })),
    [state.windows, viewport, dockSpace],
  );
  const actions = useMemo(() => ({
    openApp: (appId, appName, payload) => {
      const viewport = readViewport();
      setViewport(viewport);
      dispatch({ type: "OPEN", payload: { appId, appName, payload, viewport } });
    },
    closeWindow: appId => dispatch({ type: "CLOSE", payload: { appId } }),
    minimizeWindow: appId => dispatch({ type: "MINIMIZE", payload: { appId } }),
    layoutWindow: (appId, layout) => dispatch({
      type: layout === "center" ? "CENTER" : "LAYOUT",
      payload: { appId, layout, viewport: { ...readViewport(), dockSpace } },
    }),
    maximizeWindow: appId => dispatch({ type: "MAXIMIZE", payload: { appId } }),
    focusDesktop: () => dispatch({ type: "DESKTOP", payload: {} }),
    focusWindow: appId => dispatch({ type: "FOCUS", payload: { appId } }),
    updateWindowRect: (appId, rect) => dispatch({ type: "UPDATE_RECT", payload: { appId, rect } }),
  }), [dockSpace]);
  const value = useMemo(() => ({
    windows, dockSpace,
    openApps: state.openApps,
    activeWin: state.activeWin,
    minimizedApps: state.minimizedApps,
    ...actions,
  }), [windows, state, actions, dockSpace]);

  return (
    <WindowManagerContext.Provider value={value}>
      {children}
    </WindowManagerContext.Provider>
  );
}

export const useWindowManager = () => {
  const context = useContext(WindowManagerContext);
  if (!context) {
    throw new Error('useWindowManager must be used within WindowManagerProvider');
  }
  return context;
};
