import React, { memo } from "react";
import { MenuItemIcon } from "./MenuItemIcon";

export const TabsList = memo(({ sections, activeTab, onTabClick }) => (
  <div className="tabs-list" role="tablist" aria-label="Settings" aria-orientation="vertical"
    onKeyDown={event => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const tabs = [...event.currentTarget.querySelectorAll('[role="tab"]')];
      const index = tabs.indexOf(event.target);
      const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      tabs[next]?.focus();
    }}>
    {sections.map((section, idx) => (
      <div key={section.id} className="menu-section">
        {idx > 0 && <div className="section-divider" />}
        {section.items.map(item => (
          <button
            key={item.id} 
            className={`tab-item${activeTab === item.id ? " active" : ""}`} 
            onClick={() => onTabClick(item.id)} 
            role="tab" 
            aria-selected={activeTab === item.id} 
          >
            <MenuItemIcon item={item} />
            <span className="tab-label">{item.label}</span>
            {item.badge && <span className="tab-badge">{item.badge}</span>}
          </button>
        ))}
      </div>
    ))}
  </div>
));
