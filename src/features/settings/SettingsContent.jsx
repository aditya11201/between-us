import { useHistorySwipe } from "@/core/hooks/useHistorySwipe";
import { useAppCommands } from "@/core/appCommands";
import { historyFor, visit, step } from "@/core/navigation";
import { useTheme } from "@/core/providers";
import React, { useState, useContext, useMemo, useCallback, memo } from "react";
import { WindowContext } from "@/windows";
import { matchesQuery } from "@/utils/search.js";
import { MENU_SECTIONS, PANELS } from "./SettingsContent/constants.jsx";
import { SettingsSidebar } from "./SettingsContent/components";
import { AboutPanel } from "./SettingsContent/panels/AboutPanel";
import { WallpaperPanel } from "./SettingsContent/panels/WallpaperPanel";

const titles = Object.fromEntries(MENU_SECTIONS.flatMap(section => section.items.map(item => [item.id, item.label])));
titles.about = "About";
titles.storage = "Storage";
titles.region = "Language & Region";
titles.time = "Date & Time";

const SettingsContent = memo(function SettingsContent({ destination, onWallpaperChange }) {
  const { wallpaperId: currentWallpaper } = useTheme();
  const [history, setHistory] = useState(() => historyFor(destination?.panel || "general"));
  const activeTab = history.entries[history.index];
  const content = React.useRef(null);
  React.useEffect(() => {
    if (destination?.panel) {
      setHistory(h => visit(h, destination.panel));
      setSearchQuery("");
    }
  }, [destination]);

  const [searchQuery, setSearchQuery] = useState("");
  const { isActive, isMaximized, onTitlePointerDown } = useContext(WindowContext);

  const filteredSections = useMemo(() =>
    MENU_SECTIONS
      .map(section => ({ ...section, items: section.items.filter(item => matchesQuery(item.label + " " + (item.keywords || ""), searchQuery)) }))
      .filter(section => section.items.length > 0),
    [searchQuery]
  );

  React.useLayoutEffect(() => {
    content.current.scrollTop = 0;
  }, [activeTab]);
  React.useLayoutEffect(() => {
    if (!searchQuery) {
      const current = content.current.parentElement.querySelector('.tab-item[aria-selected="true"]');
      current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [activeTab, searchQuery]);

  const handleTabClick = useCallback(id => {
    setSearchQuery("");
    setHistory(h => visit(h, id === "appleid" ? "about" : id));
  }, []);
  const navigate = direction => {
    setSearchQuery("");
    setHistory(h => step(h, direction));
  };
  const swipe = useHistorySwipe(isActive, "settings", direction => navigate(direction === "back" ? -1 : 1));
  useAppCommands("settings", {
    Back: history.index > 0 && (() => navigate(-1)),
    Forward: history.index < history.entries.length - 1 && (() => navigate(1)),
    Appearance: () => handleTabClick("appearance"),
    Wallpaper: () => handleTabClick("wallpaper"),
    Displays: () => handleTabClick("displays"),
    "Desktop & Dock": () => handleTabClick("desktopdock"),
  });
  const handleWallpaperChange = useCallback((wp) => onWallpaperChange?.(wp), [onWallpaperChange]);

  const tabContent = useMemo(() => {
    if (activeTab === "wallpaper") return <WallpaperPanel currentWallpaper={currentWallpaper} onWallpaperChange={handleWallpaperChange} />;
    if (activeTab === "about" || activeTab === "appleid") return <AboutPanel />;
    if (activeTab === "storage") return <AboutPanel storageOnly />;
    if (["general", "time", "region"].includes(activeTab)) {
      const General = PANELS.general;
      return <General panel={activeTab} onNavigate={handleTabClick} />;
    }
    const PanelComponent = PANELS[activeTab];
    return PanelComponent ? <PanelComponent /> : null;
  }, [activeTab, currentWallpaper, handleWallpaperChange, handleTabClick]);

  return (
    <div className="settings-container" ref={swipe} onKeyDown={event => {
      if (!event.metaKey && !event.ctrlKey) return;
      if (event.key === "f") {
        event.preventDefault();
        event.currentTarget.querySelector(".sidebar-search input").select();
      } else if (event.key === "[" || event.key === "]") {
        event.preventDefault();
        navigate(event.key === "[" ? -1 : 1);
      }
    }}>
      <SettingsSidebar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        activeTab={["time", "region", "storage"].includes(activeTab) ? "general" : activeTab}
        onTabClick={handleTabClick}
        filteredSections={filteredSections}
      />

      <div ref={content} className={`settings-content${isMaximized ? " settings-content--expanded" : ""}`} role="tabpanel" aria-label={titles[activeTab]}>
        <nav className="settings-history" aria-label="Panel history" onPointerDown={event => { if (!event.target.closest("button")) onTitlePointerDown(event); }}>
          <button aria-label="Back" disabled={!history.index} onClick={() => navigate(-1)}>‹</button>
          <button aria-label="Forward" disabled={history.index === history.entries.length - 1} onClick={() => navigate(1)}>›</button>
          <h2>{titles[activeTab]}</h2>
        </nav>
        {tabContent}
      </div>
    </div>
  );
});
export default SettingsContent;