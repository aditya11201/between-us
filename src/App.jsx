import { windowLayouts } from "@/windows/AppWindow/windowLayouts";
import { AppCommands } from "@/core/appCommands";
import { MusicProvider, useMusic } from "@/features/music/MusicProvider";
import React, { useState, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useMobileCheck, useContextMenu } from "@/core/hooks";
import {
  WindowManagerProvider,
  useWindowManager,
  ThemeProvider,
  useTheme,
  DisplaySettingsProvider,
} from "@/core/providers";
// UI компоненты
import { BootScreen, IntroScreen, MobileNotSupported, ContextMenu, LockScreen } from "@/ui";
// Layout компоненты
import { DesktopIcons } from "@/windows/DesktopIcons";
import { Spotlight } from "@/windows/Spotlight";
import { Desktop, Dock, WindowList } from "@/windows";
import { MenuBar } from "@/features/menubar/MenuBar";
import { GalleryAmbientAudio } from "@/features/music/GalleryAmbientAudio";
import { DesktopLyricOverlay } from "@/features/music/DesktopLyricOverlay";

export function AppContent() {
  return <MusicProvider><DesktopContent /></MusicProvider>;
}

function DesktopContent() {
  const [searching, setSearching] = useState(false);
  const [registry] = useState(() => new Map());
  const windowManager = useWindowManager();
  const music = useMusic();
  const quitMusic = () => {
    music.quit();
    windowManager.closeWindow("music");
  };
  const { wallpaper, setWallpaper, dock, reduceMotion } = useTheme();
  const fillsDesktop = windowManager.windows.some(win =>
    win.id === windowManager.activeWin && win.layout === "full");
  const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu();
  const [isLocked, setIsLocked] = useState(true);

  const lockScreen = useCallback(() => {
    window.dispatchEvent(new Event("between-us:lock"));
    setSearching(false);
    closeContextMenu();
    setIsLocked(true);
  }, [closeContextMenu]);

  const unlockScreen = useCallback(() => {
    setIsLocked(false);
  }, []);

  useEffect(() => {
    if (isLocked) return undefined;

    const handleKeyDown = (event) => {
      if (!event.ctrlKey || !event.metaKey || event.key.toLowerCase() !== "q") return;

      event.preventDefault();
      lockScreen();
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isLocked, lockScreen]);

  const handleDesktopContextMenu = (event, cleanUp) => {
    openContextMenu(event, [
      { label: "Search Between Us…", action: () => setSearching(true) },
      { type: "divider" },
      { label: "Change Wallpaper...", action: () => windowManager.openApp("settings", "Settings", { panel: "wallpaper" }) },
      { label: "Desktop & Dock...", action: () => windowManager.openApp("settings", "Settings", { panel: "desktopdock" }) },
      ...(cleanUp ? [{ type: "divider" }, { label: "Clean Up", action: cleanUp }] : []),
    ]);
  };

  const sizeMenu = (event, win) => {
    windowManager.focusWindow(win.id);
    openContextMenu(event, [
      { label: win.isMaximized ? "Restore" : "Zoom", action: () => windowManager.maximizeWindow(win.id) },
      { type: "divider" },
      ...windowLayouts(win, windowManager.layoutWindow, { includeRestore: false }),
    ]);
  };

  return (
    <>
    <Desktop reduceMotion={reduceMotion} isLocked={isLocked} wallpaper={wallpaper.image} onContextMenu={handleDesktopContextMenu}>
      <DesktopIcons openMenu={openContextMenu} onBackgroundMenu={handleDesktopContextMenu} />
      {searching && <Spotlight openApp={windowManager.openApp} close={() => setSearching(false)} />}
      <AppCommands.Provider value={registry}>
        <MenuBar isLocked={isLocked} onLockScreen={lockScreen}
          onSearch={() => setSearching(true)}
          onLayout={windowManager.layoutWindow}
          onQuitMusic={quitMusic}
          activeApp={windowManager.activeWin}
          openApp={windowManager.openApp}
          windows={windowManager.windows}
          minimizedApps={windowManager.minimizedApps}
          onCloseWindow={() => windowManager.closeWindow(windowManager.activeWin)}
          onMinimizeWindow={() => windowManager.minimizeWindow(windowManager.activeWin)}
          onZoomWindow={() => windowManager.maximizeWindow(windowManager.activeWin)}
        />

        <WindowList onSizeMenu={sizeMenu} setWallpaper={setWallpaper} />

      </AppCommands.Provider>
      <Dock preferences={dock} fillsDesktop={fillsDesktop}
        musicRunning={music.hasSession}
        windows={windowManager.windows}
        onMenu={(event, app) => {
          event.stopPropagation();
          const items = windowManager.windows.filter(win => win.id.split(":")[0] === app.id)
            .map(win => ({
              label: win.payload?.name || app.name,
              shortcut: windowManager.minimizedApps.has(win.id) ? "Minimized" : win.id === windowManager.activeWin ? "✓" : "",
              action: () => windowManager.openApp(win.id),
            }));
          if (!items.length) items.push({ label: "Open", action: () => windowManager.openApp(app.id) });
          if (windowManager.openApps.includes(app.id)) {
            const minimized = windowManager.minimizedApps.has(app.id);
            items.push({ type: "divider" });
            if (!minimized) items.push({ label: "Minimize", action: () => windowManager.minimizeWindow(app.id) });
            items.push({ label: "Close Window", action: () => windowManager.closeWindow(app.id) });
          }
          if (app.id === "music" && (music.hasSession || windowManager.openApps.includes("music"))) {
            items.push({ type: "divider" }, { label: "Quit Music", action: quitMusic });
          }
          openContextMenu(event, items);
        }}
        onOpen={windowManager.openApp}
        openApps={windowManager.openApps}
        minimizedApps={windowManager.minimizedApps}
      />

      <GalleryAmbientAudio />
      <DesktopLyricOverlay />

      {contextMenu && (
        <ContextMenu 
          x={contextMenu.x} 
          y={contextMenu.y} 
          items={contextMenu.items} 
          onClose={closeContextMenu} 
        />
      )}
      </Desktop>
      <LockScreen isLocked={isLocked} onUnlock={unlockScreen} />
    </>
  );
}

function DesktopWindows({ children }) {
  const { dock } = useTheme();
  return <WindowManagerProvider dockSpace={dock.autoHide ? 4 : dock.size + 38}>{children}</WindowManagerProvider>;
}

function AppInner() {
  const isMobile = useMobileCheck();
  const [introComplete, setIntroComplete] = useState(false);
  const [bootComplete, setBootComplete] = useState(false);
  
  const desktop = useRef(null);
  const previousFocus = useRef(null);
  useLayoutEffect(() => {
    if (isMobile) {
      if (desktop.current?.contains(document.activeElement)) previousFocus.current = document.activeElement;
    } else {
      previousFocus.current?.focus({ preventScroll: true });
      previousFocus.current = null;
    }
  }, [isMobile]);

  const completeBoot = useCallback(() => setBootComplete(true), []);
  if (isMobile && !bootComplete) return <MobileNotSupported />;
  if (!introComplete) return <IntroScreen onComplete={() => setIntroComplete(true)} />;
  if (!bootComplete) return <BootScreen autoStart onComplete={completeBoot} />;

  return (
    <ThemeProvider>
      <DisplaySettingsProvider>
        <DesktopWindows>
            <main ref={desktop} hidden={isMobile} inert={isMobile} role="main" aria-label="macOS Desktop Environment">
              <AppContent />
            </main>
          {isMobile && <MobileNotSupported />}
        </DesktopWindows>
      </DisplaySettingsProvider>
    </ThemeProvider>
  );
}

export default AppInner;
