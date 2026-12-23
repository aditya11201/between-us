import React, { memo } from "react";

export const SearchBar = memo(({ value, onChange, onKeyDown }) => (
  <div className="sidebar-search">
    <input 
      type="search"
      onKeyDown={onKeyDown}
      placeholder="Search" 
      value={value} 
      onChange={onChange} 
      aria-label="Search settings" 
    />
  </div>
));
