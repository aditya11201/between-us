import { windowLayouts } from "@/windows/AppWindow/windowLayouts";
import { FiSearch } from "react-icons/fi";
import { AppCommands } from "@/core/appCommands";
import { useMusic } from "@/features/music/MusicProvider";
import React, { useState, useEffect, useLayoutEffect, useRef, memo } from "react";
import { AppleIcon } from "@/ui";
import { useTheme, useDisplaySettings } from "@/core/providers";

import { MenuBarClock } from "./MenuBar/MenuBarClock";
import { ControlCenter } from "./MenuBar/ControlCenter";
import { APPLE_MENU_OPTIONS, MENU_OPTIONS } from "./MenuBar/constants";

import batteryIcon       from "./../../assets/icons/menuBar/battery_charge.png";
import wifiIcon          from "./../../assets/icons/menuBar/wi-fi.png";
import controlCenterIcon from "./../../assets/icons/menuBar/control_center.svg";

import AboutThisMac from "./AboutThisMac/ATM";

// ═══════════════════════════════════════════════════════════════════
export const MenuBar = memo(function MenuBar({ isLocked, onLockScreen, onSearch, onLayout, onQuitMusic, activeApp, windows = [], minimizedApps, openApp, onCloseWindow, onMinimizeWindow, onZoomWindow }) {
  // ─── Menu states ──────────────────────────────────────────────────
  const [activeMenu, setActiveMenu] = useState(null);
  const [showCC, setShowCC] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  
  // ─── Theme ────────────────────────────────────────────────────────
  const { isLightTheme, toggleTheme } = useTheme();

  // ─── Connectivity states ──────────────────────────────────────────
  const [wifi, setWifi] = useState(true);
  const [bluetooth, setBluetooth] = useState(true);
  const [airdrop, setAirdrop] = useState(false);
  
  // ─── Quick actions ────────────────────────────────────────────────
  const [focus, setFocus] = useState(false);
  const [stageManager, setStageManager] = useState(false);
  const [screenMirror, setScreenMirror] = useState(false);
  
  // ─── Sliders ──────────────────────────────────────────────────────
  const { brightness, setBrightness } = useDisplaySettings();
  const music = useMusic();

  // ─── Refs ─────────────────────────────────────────────────────────
  const barRef = useRef(null);
  const ccBtnRef = useRef(null);

  useEffect(() => {
    if (isLocked) {
      setShowCC(false);
      setShowAbout(false);
      setActiveMenu(null);
    }
  }, [isLocked]);
  const previousFocus = useRef(null);
  const baseAppId = (activeApp || "Finder").split(":")[0];
  const appName = baseAppId.charAt(0).toUpperCase() + baseAppId.slice(1);
  const menus = { ...MENU_OPTIONS };
  const registry = React.useContext(AppCommands);
  const appCommands = registry?.get(activeApp);
  const activeWindow = windows.find(win => win.id === activeApp);
  const layouts = windowLayouts(activeWindow, onLayout);
  if (layouts.length) {
    const [minimize, zoom, ...rest] = menus.Window;
    menus.Window = [minimize, zoom, { id: "layout-start", type: "divider" },
      ...layouts.map(item => item.label), { id: "layout-end", type: "divider" }, ...rest];
  }
  if (["finder", "safari"].includes(baseAppId)) menus.File = ["New Tab", ...menus.File];
  if (baseAppId === "safari") menus.View = ["Toggle Sidebar", "Tab Overview", "Toggle Bookmark"];
  if (baseAppId === "settings") menus.View = ["Back", "Forward", "Appearance", "Wallpaper", "Displays", "Desktop & Dock"];
  if (baseAppId === "mail") menus.Message = ["New Message", "Reply", "Reply All", "Forward"];
  const folderNames = ["Recents", "Applications", "Desktop", "Documents", "Downloads"];
  const playLabel = music?.playing ? "Pause" : "Play";
  if (baseAppId.toLowerCase() === "finder") menus.Go = folderNames;
  if (baseAppId === "music") {
    menus.Song = ["Find in Albums", "Songs", "Albums", "Artists", "Playing Next"];
    menus.Controls = [playLabel, "Next", "Previous"];
    menus.File = [...menus.File, "Quit Music"];
    const [minimize, zoom, ...rest] = menus.Window;
    menus.Window = [minimize, zoom,
      activeWindow?.layout === "mini" ? "Switch from MiniPlayer" : "Switch to MiniPlayer", ...rest];
  }
  const leftItems = ["Apple", appName, ...Object.keys(menus)];
  const about = () => setShowAbout(true);
  const commands = {
    ...appCommands,
    ...Object.fromEntries(layouts.map(item => [item.label, !item.disabled && item.action])),
    ...Object.fromEntries(folderNames.map(name => [name, () => openApp("finder", "Finder", { folder: name.toLowerCase() })])),
    [playLabel]: music?.hasSession && music.togglePlay,
    Next: music?.canNext && music.handleNext,
    Previous: music?.hasSession && music.handlePrevious,
    "Quit Music": onQuitMusic,
    lock: onLockScreen,
    about,
    settings: openApp && (() => openApp("settings")),
    "About This Mac": about,
    Minimize: activeApp && onMinimizeWindow,
    Zoom: activeApp && baseAppId !== "calculator" && activeWindow?.layout !== "mini" && onZoomWindow,
    "Close Window": activeApp && onCloseWindow,
  };

  const dismissMenus = () => { setActiveMenu(null); setShowCC(false); };
  const dismiss = () => {
    setActiveMenu(null);
    previousFocus.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!activeMenu) return;
    const outside = (e) => {
      if (!barRef.current?.contains(e.target)) setActiveMenu(null);
    };
    const close = () => setActiveMenu(null);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [activeMenu]);

  useLayoutEffect(() => {
    if (!activeMenu) return;
    const menu = barRef.current.querySelector('[role="menu"]');
    (menu.querySelector("button:enabled") || menu).focus();
  }, [activeMenu]);

  const toggleMenu = (item) => {
    setShowCC(false);
    if (activeMenu === item) return dismiss();
    if (!activeMenu) previousFocus.current = document.activeElement;
    setActiveMenu(item);
  };

  const navigateMenu = (event) => {
    if (event.nativeEvent.isComposing) return;
    const { key, currentTarget } = event;
    if (key === "Escape" || key === "Tab") {
      dismiss();
    } else if (key === "ArrowLeft" || key === "ArrowRight") {
      const available = leftItems.filter(name => name !== appName);
      const next = available.indexOf(activeMenu) + (key === "ArrowLeft" ? -1 : 1);
      setActiveMenu(available.at(next % available.length));
    } else if (key === "Home" || key === "End") {
      const items = [...currentTarget.querySelectorAll("button:enabled")];
      items.at(key === "Home" ? 0 : -1)?.focus();
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      const items = [...currentTarget.querySelectorAll("button:enabled")];
      const next = items.indexOf(document.activeElement) + (key === "ArrowDown" ? 1 : -1);
      items.at(next % items.length)?.focus();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <>
      <div ref={barRef} className="menuBar">
        <div className="menuBar__left">
          {leftItems.map((item, i) => {
            if (i === 1) return (
              <span key="app" className="menuBar__item isBold" role="heading" aria-level="1"
                aria-label={`Active application: ${appName}`}>{item}</span>
            );
            const isApple = i === 0;
            const isActive = activeMenu === item;
            const options = isApple ? APPLE_MENU_OPTIONS : menus[item];
            return (
              <div key={item} className="menuBar__itemWrapper"
                onMouseEnter={() => activeMenu && setActiveMenu(item)}>
                <button type="button" className={`menuBar__item isClickable${isActive ? " isActive" : ""}${isApple ? " isApple" : ""}`}
                  aria-label={item} aria-expanded={isActive} aria-haspopup="menu"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => toggleMenu(item)}
                  onKeyDown={e => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      toggleMenu(item);
                    }
                  }}>
                  {isApple ? <AppleIcon /> : item}
                </button>
                {isActive && (
                  <div role="menu" aria-label={item} tabIndex={-1} onKeyDown={navigateMenu}
                    className={`menuBar__dropdown${isApple ? " apple-menu" : ""}`}>
                    {options.map(opt => {
                      if (opt.type === "divider") return <div key={opt.id} role="separator" className="menuBar__dropdownDivider" />;
                      const id = opt.id ?? opt;
                      const command = commands[id];
                      return (
                        <button type="button" key={id} role="menuitem" disabled={!command}
                          className="menuBar__dropdownItem"
                          onMouseEnter={e => e.currentTarget.focus()}
                          onClick={() => { dismiss(); command(); }}>
                          <span className="menuBar__dropdownLabel">
                            {opt.dynamicApp ? `${opt.label} ${appName}…` : opt.label ?? opt}
                          </span>
                          {opt.shortcut && <span className="menuBar__dropdownShortcut">{opt.shortcut}</span>}
                          {opt.submenu && <span className="menuBar__dropdownIcon">›</span>}
                        </button>
                      );
                    })}
                    {item === "Window" && windows.length > 0 && (
                      <>
                        <div role="separator" className="menuBar__dropdownDivider" />
                        {windows.map(({ id, title, payload }) => (
                          <button key={id} type="button" role="menuitem" className="menuBar__dropdownItem"
                            onMouseEnter={e => e.currentTarget.focus()}
                            onClick={() => { dismiss(); openApp(id); }}>
                            <span className="menuBar__windowMark" aria-hidden="true">{minimizedApps?.has(id) ? "◆" : activeApp === id ? "✓" : ""}</span>
                            <span className="menuBar__dropdownLabel">{id.startsWith("preview:") ? `Preview ${payload?.name || id.slice(8)}` : title[0].toUpperCase() + title.slice(1)}</span>
                            {minimizedApps?.has(id) && <span className="menuBar__dropdownShortcut">Minimized</span>}
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="menuBar__right">
          <button type="button" className="spotlight-trigger" aria-label="Spotlight Search" aria-haspopup="dialog"
            onMouseDown={event => event.preventDefault()} onClick={() => { dismissMenus(); onSearch(); }}>
            <FiSearch size={16} strokeWidth={2.3} />
          </button>
          <button type="button" ref={ccBtnRef} className="menuBar__controlCenterBtn" aria-expanded={showCC}
            onClick={() => { setActiveMenu(null); setShowCC(!showCC); }}>
            <img src={controlCenterIcon} alt="Control Center" className="menuBar__iconImg"/>
          </button>
          <img src={batteryIcon} alt="Battery" className="menuBar__iconImg"/>
          <img src={wifiIcon} alt="Wi-Fi" className="menuBar__iconImg"/>
          <MenuBarClock dismissMenus={dismissMenus} onOpenCalendar={() => openApp("calendar")} />
        </div>
      </div>

      {showCC && (
        <ControlCenter
          wifi={wifi} setWifi={setWifi}
          bluetooth={bluetooth} setBluetooth={setBluetooth}
          airdrop={airdrop} setAirdrop={setAirdrop}
          focus={focus} setFocus={setFocus}
          stageManager={stageManager} setStageManager={setStageManager}
          screenMirror={screenMirror} setScreenMirror={setScreenMirror}
          brightness={brightness} setBrightness={setBrightness}
          onOpenCalculator={() => { setShowCC(false); openApp?.("calculator"); }}
          isLightTheme={isLightTheme}
          toggleTheme={toggleTheme}
          triggerRef={ccBtnRef}
          onClose={() => setShowCC(false)}
        />
      )}

      {showAbout && <AboutThisMac onClose={() => setShowAbout(false)} />}
    </>
  );
});

export default MenuBar;
