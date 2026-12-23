import { Suspense, memo, useCallback, useMemo } from "react";
import { useWindowManager } from "@/core/providers";
import { AppWindow } from "./AppWindow/AppWindow";
import { renderAppContent } from "@/utils/renderAppContent";
import { WindowLoading } from "@/ui";

const WindowItem = memo(function WindowItem({ win, isActive, isMinimized, onSizeMenu, setWallpaper }) {
  const { dockSpace, closeWindow, minimizeWindow, maximizeWindow, focusWindow, updateWindowRect, openApp } = useWindowManager();
  const winId = win.id;
  const handleRect = useCallback(rect => updateWindowRect(winId, rect), [winId, updateWindowRect]);
  const handleClose =useCallback(() => closeWindow(winId), [closeWindow, winId]);
  const handleMinimize = useCallback(() => minimizeWindow(winId), [minimizeWindow, winId]);
  const handleFocus = useCallback(() => focusWindow(winId), [focusWindow, winId]);
  const handleZoom = useCallback(() => maximizeWindow(winId), [maximizeWindow, winId]);

  const appContent = useMemo(() => (
    <Suspense fallback={<WindowLoading />}>
      {renderAppContent(winId, {
        closeWindow: handleClose,
        minimizeWindow: handleMinimize,
        maximizeWindow: handleZoom,
        onResize: handleRect,
        setWallpaper,
        openApp,
        payload: win.payload,
      })}
    </Suspense>
  ), [winId, handleClose, handleMinimize, handleZoom, handleRect, setWallpaper, openApp, win.payload]);

  return (
    <AppWindow
      win={win}
      dockSpace={dockSpace}
      onSizeMenu={onSizeMenu}
      isActive={isActive}
      isMinimized={isMinimized}
      onClose={handleClose}
      onMinimize={handleMinimize}
      onFocus={handleFocus}
      onZoom={handleZoom}
      onRectChange={handleRect}
      allowResize={winId !== "calculator" && win.layout !== "mini"}
    >
      {appContent}
    </AppWindow>
  );
});

export const WindowList = memo(function WindowList({ setWallpaper, onSizeMenu }) {
  const { windows, activeWin, minimizedApps } = useWindowManager();
  return windows.map(win => (
    <WindowItem
      key={win.id}
      win={win}
      onSizeMenu={onSizeMenu}
      setWallpaper={setWallpaper}
      isActive={activeWin === win.id}
      isMinimized={minimizedApps.has(win.id)}
    />
  ));
});
