import React, { memo, useContext, useCallback } from "react";
import { WindowContext } from "@/windows";
import { TrafficLights } from "./TrafficLights";
import { SearchBar } from "./SearchBar";
import { AppleIdSection } from "./AppleIdSection";
import { TabsList } from "./TabsList";

export const SettingsSidebar = memo(({ 
  searchQuery, 
  setSearchQuery, 
  activeTab, 
  onTabClick,
  filteredSections 
}) => {
  const { onClose, onMinimize, onZoom, onTitlePointerDown } = useContext(WindowContext);

  const handleAppleIdClick = useCallback(() => {
    onTabClick("appleid");
  }, [onTabClick]);

  return (
    <div className="settings-sidebar">
      <div className="sidebar-drag-handle" onPointerDown={(e) => { if (e.target.closest('button, input')) return; onTitlePointerDown(e); }}>
        <TrafficLights onClose={onClose} onMinimize={onMinimize} onZoom={onZoom} />
      </div>

      <SearchBar value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
        onKeyDown={event => {
          const first = filteredSections[0]?.items[0];
          if (event.key === "Escape") {
            event.stopPropagation();
            setSearchQuery("");
          } else if (first && ["ArrowDown", "Enter"].includes(event.key)) {
            event.preventDefault();
            if (event.key === "Enter") onTabClick(first.id);
            else event.currentTarget.closest(".settings-sidebar").querySelector('[role="tab"]').focus();
          }
        }} />

      <AppleIdSection isActive={activeTab === "about"} onClick={handleAppleIdClick} />

      <div className="sidebar-divider" />

      {!filteredSections.length && <div className="settings-empty" role="status">No results</div>}
      <TabsList sections={filteredSections} activeTab={activeTab} onTabClick={onTabClick} />
    </div>
  );
});
