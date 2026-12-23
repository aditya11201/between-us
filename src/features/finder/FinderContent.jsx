import { useHistorySwipe } from "@/core/hooks/useHistorySwipe";
import { useAppCommands } from "@/core/appCommands";
import { visit, step } from "@/core/navigation";
import React, { useState, useEffect, useContext, memo, useCallback, useMemo, useRef } from "react";
import { AppIcon } from "@/ui/AppIcon";
import { createTab, emptySelection, kind, selectFile, sortFiles } from "./finderModel";
import { QuickLook } from "./QuickLook";
import { filesystem } from "./catalog";
import { SidebarIcon } from "./SidebarIcon";
import { WindowContext } from "@/windows";
import { useContextMenu } from "@/core/hooks/useContextMenu";
import { ContextMenu } from "@/ui";
import folderIconPng from "@/assets/icons/desktop/folder_icon.png";

const columns = { name: "Name", modified: "Date Modified", size: "Size", kind: "Kind" };

// Оптимизированный рендер SVG иконок
const FinderSVGFolder = memo(({ size = "100%" }) => (
  <img 
    src={folderIconPng} 
    alt="Folder" 
    style={{ width: size, height: size, objectFit: 'contain' }}
    draggable={false}
    loading="lazy"
  />
));

const FinderSVGFile = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 3.5C6 2.67157 6.67157 2 7.5 2H13.5L18 6.5V20.5C18 21.3284 17.3284 22 16.5 22H7.5C6.67157 22 6 21.3284 6 20.5V3.5Z" fill="#ffffff" fillOpacity="0.15" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
    <path d="M13.5 2V5.5C13.5 6.05228 13.9477 6.5 14.5 6.5H18" fill="rgba(255,255,255,0.3)" />
    <line x1="9" y1="11" x2="15" y2="11" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="9" y1="14" x2="15" y2="14" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="9" y1="17" x2="13" y2="17" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
));

const FinderSVGCodeFile = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 3.5C6 2.67157 6.67157 2 7.5 2H13.5L18 6.5V20.5C18 21.3284 17.3284 22 16.5 22H7.5C6.67157 22 6 21.3284 6 20.5V3.5Z" fill="#3a3a3c" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
    <path d="M13.5 2V5.5C13.5 6.05228 13.9477 6.5 14.5 6.5H18" fill="rgba(255,255,255,0.3)" />
    <path d="M8.5 12L7 13.5L8.5 15" stroke="#0a84ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.5 12L15 13.5L13.5 15" stroke="#0a84ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="11.832" y1="11.5" x2="10.168" y2="15.5" stroke="#0a84ff" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
));

const FinderSVGDrive = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="14" width="18" height="6" rx="1.5" fill="#a2a2a7" />
    <circle cx="17.5" cy="17" r="1" fill="#34c759" />
    <path d="M5 14L7.5 5.5C7.75 4.5 8.5 4 9.5 4H14.5C15.5 4 16.25 4.5 16.5 5.5L19 14H5Z" fill="rgba(255,255,255,0.15)" stroke="#a2a2a7" strokeWidth="1" />
  </svg>
));

const FinderSVGImage = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="4" y="4" width="16" height="16" rx="3" fill="#34c759" fillOpacity="0.2" stroke="#34c759" strokeWidth="1.5" />
    <circle cx="8.5" cy="8.5" r="1.5" fill="#34c759" />
    <path d="M4.5 18.5L9 13L13.5 17.5L16.5 14.5L19.5 17.5V18.5H4.5Z" fill="#34c759" />
  </svg>
));

const FinderSGVArchive = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 3.5C6 2.67157 6.67157 2 7.5 2H16.5C17.3284 2 18 2.67157 18 3.5V20.5C18 21.3284 17.3284 22 16.5 22H7.5C6.67157 22 6 21.3284 6 20.5V3.5Z" fill="#ff9f0a" fillOpacity="0.2" stroke="#ff9f0a" strokeWidth="1.5" />
    <rect x="10" y="5" width="4" height="10" rx="0.5" fill="#ff9f0a" />
    <line x1="10" y1="7" x2="14" y2="7" stroke="#ffffff" strokeWidth="1" />
    <line x1="10" y1="10" x2="14" y2="10" stroke="#ffffff" strokeWidth="1" />
    <line x1="10" y1="13" x2="14" y2="13" stroke="#ffffff" strokeWidth="1" />
  </svg>
));

const FinderSVGSystem = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 5.5C4 4.67157 4.67157 4 5.5 4H9.58579C9.98361 4 10.3652 4.15804 10.6464 4.43934L12.5607 6.35355C12.842 6.63485 13.2236 6.79289 13.6214 6.79289H18.5C19.3284 6.79289 20 7.46447 20 8.29289V18.5C20 19.3284 19.3284 20 18.5 20H5.5C4.67157 20 4 19.3284 4 18.5V5.5Z" fill="#ff453a" fillOpacity="0.2" stroke="#ff453a" strokeWidth="1.5" />
    <circle cx="12" cy="13" r="2.5" stroke="#ff453a" strokeWidth="1.5" />
  </svg>
));

const FinderSVGUsers = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 5.5C4 4.67157 4.67157 4 5.5 4H9.58579C9.98361 4 10.3652 4.15804 10.6464 4.43934L12.5607 6.35355C12.842 6.63485 13.2236 6.79289 13.6214 6.79289H18.5C19.3284 6.79289 20 7.46447 20 8.29289V18.5C20 19.3284 19.3284 20 18.5 20H5.5C4.67157 20 4 19.3284 4 18.5V5.5Z" fill="#bf5af2" fillOpacity="0.2" stroke="#bf5af2" strokeWidth="1.5" />
    <circle cx="12" cy="11" r="2" fill="#bf5af2" />
    <path d="M8 16.5C8 14.5 10 14 12 14C14 14 16 14.5 16 16.5V17H8V16.5Z" fill="#bf5af2" />
  </svg>
));

const FinderSVGComputer = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="4" width="18" height="11" rx="1.5" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" />
    <path d="M9 19H15L14 15H10L9 19Z" fill="rgba(255,255,255,0.4)" />
    <line x1="7" y1="21" x2="17" y2="21" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
));

const FinderSVGEmptyFolder = memo(() => (
  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 6C4 4.89543 4.89543 4 6 4H10L12 6H18C19.1046 6 20 6.89543 20 8V18C20 19.1046 19.1046 20 18 20H6C4.89543 20 4 19.1046 4 18V6Z" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" strokeDasharray="3 3"/>
  </svg>
));

// Объект-обёртка для иконок
const FinderSVG = {
  Folder: FinderSVGFolder,
  File: FinderSVGFile,
  CodeFile: FinderSVGCodeFile,
  Drive: FinderSVGDrive,
  Image: FinderSVGImage,
  Archive: FinderSGVArchive,
  System: FinderSVGSystem,
  Users: FinderSVGUsers,
  Computer: FinderSVGComputer,
  EmptyFolder: FinderSVGEmptyFolder
};

const FinderContent = memo(function FinderContent({ destination, openApp, onClose, onMinimize, onMaximize }) {
  const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu();
  const [quickLook, setQuickLook] = useState(null);
  const [activeTab, setActiveTab] = useState(0);
  const { onTitlePointerDown, isActive } = useContext(WindowContext);
  const [tabs, setTabs] = useState(() => [createTab(0)]);
  const nextId = useRef(1);
  const { history, query: searchQuery, selection, sort, viewMode, info } = tabs.find(tab => tab.id === activeTab);
  const selectedFiles = selection.names;
  const currentFolder = history.entries[history.index];
  const updateTab = useCallback(patch => {
    setTabs(items => items.map(tab => tab.id === activeTab ? { ...tab, ...patch } : tab));
  }, [activeTab]);
  const changeFolder = useCallback((update, name) => {
    updateTab({
      history: update(history), query: "", info: false,
      selection: name ? selectFile(emptySelection, [name], name) : emptySelection,
    });
    setQuickLook(null);
  }, [history, updateTab]);

  const lastDestination = useRef(null);
  React.useLayoutEffect(() => {
    if (destination && lastDestination.current !== destination) {
      lastDestination.current = destination;
      changeFolder(previous => visit(previous, destination.folder), destination.selection);
    }
  }, [destination, changeFolder]);

  // Selection box state - оптимизировано
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectionStart, setSelectionStart] = useState(null);
  const selectionEndRef = useRef(null);
  const fileAreaRef = useRef(null);
  const fileItemsRef = useRef({});
  const rAFRef = useRef(null);
  const focusRequested = useRef(false);
  React.useLayoutEffect(() => {
    if (!focusRequested.current || quickLook) return;
    focusRequested.current = false;
    const item = fileItemsRef.current[selection.focus] || fileAreaRef.current;
    item.focus({ preventScroll: true });
    item.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  });

  const handleFileAreaMouseDown = useCallback((e) => {
    if (e.button !== 0 || e.target.closest('[role="option"], button, .finder-preview-panel, .finder-preview-column')) return;
    if (!e.ctrlKey && !e.metaKey) updateTab({ selection: emptySelection, info: false });
    setIsSelecting(true);
    setSelectionStart({ x: e.clientX, y: e.clientY });
    selectionEndRef.current = { x: e.clientX, y: e.clientY };
  }, [updateTab]);

  const handleFileAreaMouseMove = useCallback((e) => {
    if (!isSelecting) return;
    
    selectionEndRef.current = { x: e.clientX, y: e.clientY };
    
    if (rAFRef.current) return;
    
    rAFRef.current = requestAnimationFrame(() => {
      rAFRef.current = null;
      
      const start = selectionStart;
      const end = selectionEndRef.current;
      
      if (!start || !end) return;
      
      const box = {
        left: Math.min(start.x, end.x),
        right: Math.max(start.x, end.x),
        top: Math.min(start.y, end.y),
        bottom: Math.max(start.y, end.y)
      };
      
      const selectedItems = [];
      
      Object.entries(fileItemsRef.current).forEach(([filename, item]) => {
        if (item) {
          const rect = item.getBoundingClientRect();
          
          const intersects = !(
            rect.right < box.left ||
            rect.left > box.right ||
            rect.bottom < box.top ||
            rect.top > box.bottom
          );
          
          if (intersects) {
            selectedItems.push(filename);
          }
        }
      });
      
      updateTab({ selection: selectedItems.length
        ? { names: selectedItems, anchor: selectedItems[0], focus: selectedItems.at(-1) }
        : emptySelection, info: false });
    });
  }, [isSelecting, selectionStart, updateTab]);

  // Register file item refs
  const registerFileItem = useCallback((filename, element) => {
    if (element) {
      fileItemsRef.current[filename] = element;
    } else {
      delete fileItemsRef.current[filename];
    }
  }, []);

  // Global mouse up to catch selection end outside the area
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isSelecting) {
        setIsSelecting(false);
        setSelectionStart(null);
        selectionEndRef.current = null;
      }
    };
    
    document.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      document.removeEventListener('mouseup', handleGlobalMouseUp);
      if (rAFRef.current) {
        cancelAnimationFrame(rAFRef.current);
        rAFRef.current = null;
      }
    };
  }, [isSelecting]);

  const sidebar = useMemo(() => ({
    favourites: [
      { name: "AirDrop", action: "airdrop" },
      { name: "Recents", action: "recents" },
      { name: "Desktop", action: "desktop" },
      { name: "Documents", action: "documents" },
      { name: "Downloads", action: "downloads" },
      { name: "Applications", action: "applications" },
    ],
    icloud: [
      { name: "iCloud Drive", action: "icloud" },
      { name: "Shared", action: "shared" },
    ],
    locations: [
      { name: "macOS", action: "macos" },
      { name: "Network", action: "network" },
    ],
    tags: [
      { name: "Red", color: "#ff5a5a", action: "red" },
      { name: "Orange", color: "#ff9f4a", action: "orange" },
      { name: "Yellow", color: "#ffd64a", action: "yellow" },
      { name: "Green", color: "#4cd964", action: "green" },
      { name: "Blue", color: "#5ac8fa", action: "blue" },
      { name: "Purple", color: "#bf5af2", action: "purple" },
    ],
  }), []);

  const currentFiles = useMemo(() => {
    const files = currentFolder === "recents"
      ? [filesystem.macos, filesystem.applications, filesystem.documents, filesystem.downloads]
        .flat().filter(file => ["Today", "Just now"].includes(file.modified))
        .filter((file, index, all) => all.findIndex(item => item.name === file.name) === index)
        .slice(0, 10)
      : filesystem[currentFolder] || [];
    const term = searchQuery.trim().toLowerCase();
    return sortFiles(files.filter(file => file.name.toLowerCase().includes(term)), sort);
  }, [currentFolder, searchQuery, sort]);
  const orderedNames = currentFiles.map(file => file.name);
  const selectedItem = currentFiles.find(file => file.name === selection.focus);
  const isGridView = viewMode === "grid";
  const isColumnView = viewMode === "columns";

  const getFolderDisplayName = useCallback((folder = currentFolder) => {
    const map = {
      macos: "Macintosh HD",
      applications: "Applications",
      desktop: "Desktop",
      documents: "Documents",
      downloads: "Downloads",
      recents: "Recents",
      airdrop: "AirDrop",
      network: "Network",
      icloud: "iCloud Drive",
      shared: "Shared",
    };
    return map[folder] || (folder === "projects" ? "Projects" : folder);
  }, [currentFolder]);

  const navigateToFolder = useCallback((folderName, targetPath) => {
    const folderMap = {
      "Macintosh HD": "macos", "macOS": "macos",
      "Applications": "applications", "Documents": "documents",
      "Downloads": "downloads", "Desktop": "desktop",
      "Projects": "projects", "Network": "network",
      "Recents": "recents", "AirDrop": "airdrop",
      "iCloud Drive": "icloud", "Shared": "shared",
    };
    const folder = targetPath?.replace(/^\//, "").toLowerCase() || folderMap[folderName] || (filesystem[folderName] && folderName);
    if (folder) changeFolder(previous => visit(previous, folder));
  }, [changeFolder]);

  const formatDate = useCallback((dateStr) => {
    if (dateStr === "Today") return new Date().toLocaleDateString();
    if (dateStr === "Yesterday") return new Date(Date.now() - 86400000).toLocaleDateString();
    if (dateStr === "Just now") return new Date().toLocaleTimeString();
    return dateStr;
  }, []);

  const renderIcon = useCallback((file, sizeOverride = null) => {
    if (file.app) return <AppIcon app={file.app} size={sizeOverride || (isGridView ? 48 : 18)} />;

    const sizeStyle = sizeOverride ? { width: sizeOverride, height: sizeOverride } : {};

    switch (file.iconType) {
      case "folder": return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.Folder /></div>;
      case "system": return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.System /></div>;
      case "users": return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.Users /></div>;
      case "drive": return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.Drive /></div>;
      case "archive": return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.Archive /></div>;
      case "image": return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.Image /></div>;
      case "code": return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.CodeFile /></div>;
      case "computer": return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.Computer /></div>;
      default: return <div className="finder-svg-wrapper" style={sizeStyle}><FinderSVG.File /></div>;
    }
  }, [isGridView]);

  const addTab = useCallback(() => {
    const newId = nextId.current++;
    setTabs(prev => [...prev, createTab(newId, currentFolder)]);
    setActiveTab(newId);
  }, [currentFolder]);

  useAppCommands("finder", { "New Tab": addTab });
  const closeTab = useCallback((id, e) => {
    e.stopPropagation();
    if (tabs.length === 1) return;
    const idx = tabs.findIndex(t => t.id === id);
    const newTabs = tabs.filter(t => t.id !== id);
    setTabs(newTabs);
    if (activeTab === id) {
      const newActive = newTabs[Math.max(0, idx - 1)];
      setActiveTab(newActive.id);

    }
  }, [tabs, activeTab]);

  function showQuickLook(target = selection) {
    const files = currentFiles.filter(file => target.names.includes(file.name));
    if (!files.length) return;
    setQuickLook({ files, initialName: target.names.includes(target.anchor) ? target.anchor : target.focus });
  }

  function handleFileDoubleClick(file) {
    if (file.type === "folder") {
      navigateToFolder(file.name, file.path);
    } else if (file.type === "alias") {
      navigateToFolder(file.name, file.target);
    } else if (file.type === "app") {
      requestAnimationFrame(() => openApp?.(file.exec));
    } else {
      showQuickLook(selectFile(emptySelection, orderedNames, file.name));
    }
  }

  function handleContextMenu(e, file) {
    e.stopPropagation();
    const single = selectFile(emptySelection, orderedNames, file.name);
    const target = selectedFiles.includes(file.name) ? selection : single;
    updateTab({ selection: target, info: false });
    openContextMenu(e, [
      { label: "Open", action: () => handleFileDoubleClick(file) },
      { type: "divider" },
      { label: "Get Info", action: () => updateTab({
        viewMode: isGridView ? "list" : viewMode, selection: single, info: true,
      }) },
      { label: "Quick Look", action: () => showQuickLook(target) },
    ]);
  }

  function applySelection(next) {
    focusRequested.current = true;
    updateTab({ selection: next, info: false });
  }

  function handleKeyDown(e) {
    if (quickLook || contextMenu || e.target.closest("input, button, .finder-tab")) return;
    const index = orderedNames.indexOf(selection.focus);
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      if (orderedNames.length) applySelection({ names: orderedNames, anchor: orderedNames[0], focus: orderedNames.at(-1) });
    } else if (e.key === " " && selectedItem) {
      e.preventDefault();
      showQuickLook();
    } else if (e.key === "Enter" && selectedItem) {
      e.preventDefault();
      handleFileDoubleClick(selectedItem);
    } else if (["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      let stride = 1;
      if (isGridView && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const first = fileItemsRef.current[orderedNames[0]];
        const nextRow = orderedNames.findIndex(name => fileItemsRef.current[name].offsetTop !== first.offsetTop);
        if (nextRow > 0) stride = nextRow;
      }
      const delta = e.key === "ArrowDown" || e.key === "ArrowRight" ? stride : -stride;
      const next = index < 0 ? 0 : Math.min(orderedNames.length - 1, Math.max(0, index + delta));
      if (orderedNames[next]) applySelection(selectFile(selection, orderedNames, orderedNames[next], { shiftKey: e.shiftKey }));
    }
  }

  const listProps = { role: "listbox", "aria-label": getFolderDisplayName(), "aria-multiselectable": true };
  function optionProps(file) {
    return {
      role: "option",
      "aria-selected": selectedFiles.includes(file.name),
      "aria-label": file.name,
      tabIndex: file.name === (selection.focus || orderedNames[0]) ? 0 : -1,
      ref: el => registerFileItem(file.name, el),
      "data-filename": file.name,
      onClick: e => applySelection(selectFile(selection, orderedNames, file.name, e)),
      onDoubleClick: () => handleFileDoubleClick(file),
      onContextMenu: e => handleContextMenu(e, file),
    };
  }

  const swipeRef = useHistorySwipe(isActive && !contextMenu && !quickLook, activeTab, direction => {
    const offset = direction === "back" ? -1 : 1;
    const next = step(history, offset);
    if (next !== history) changeFolder(() => next);
  });

  return (
    <div className="finder" ref={swipeRef} onKeyDown={handleKeyDown}>
      <div className="finder-layout" inert={!!quickLook}>

        {/* ── SIDEBAR ── */}
        <div className="finder-sidebar">
          <div className="finder-traffic-lights" onPointerDown={(e) => !e.target.closest('.finder-traffic-light') && onTitlePointerDown(e)}>
            <button className="finder-traffic-light finder-traffic-light--close" onClick={onClose} title="Close" />
            <button className="finder-traffic-light finder-traffic-light--minimize" onClick={onMinimize} title="Minimize" />
            <button className="finder-traffic-light finder-traffic-light--maximize" onClick={onMaximize} title="Maximize" />
          </div>

          <div className="finder-sidebar-inner">
            <div className="finder-sidebar-section">
              <div className="finder-sidebar-title">Favourites</div>
              {sidebar.favourites.map(item => (
                <button key={item.name} aria-current={currentFolder === item.action ? "location" : undefined} className={`finder-sidebar-item ${currentFolder === item.action ? "active" : ""}`} onClick={() => navigateToFolder(item.name)}>
                  <span className="finder-sidebar-icon"><SidebarIcon name={item.action} /></span>
                  <span>{item.name}</span>
                </button>
              ))}
            </div>

            <div className="finder-sidebar-section">
              <div className="finder-sidebar-title">iCloud</div>
              {sidebar.icloud.map(item => (
                <button key={item.name} aria-current={currentFolder === item.action ? "location" : undefined} className={`finder-sidebar-item ${currentFolder === item.action ? "active" : ""}`} onClick={() => navigateToFolder(item.name)}>
                  <span className="finder-sidebar-icon"><SidebarIcon name={item.action} /></span>
                  <span>{item.name}</span>
                </button>
              ))}
            </div>

            <div className="finder-sidebar-section">
              <div className="finder-sidebar-title">Locations</div>
              {sidebar.locations.map(item => (
                <button key={item.name} aria-current={currentFolder === item.action ? "location" : undefined} className={`finder-sidebar-item ${currentFolder === item.action ? "active" : ""}`} onClick={() => navigateToFolder(item.name)}>
                  <span className="finder-sidebar-icon"><SidebarIcon name={item.action} /></span>
                  <span>{item.name}</span>
                </button>
              ))}
            </div>

            <div className="finder-sidebar-section">
              <div className="finder-sidebar-title">Tags</div>
              {sidebar.tags.map(tag => (
                <div key={tag.name} className="finder-sidebar-item">
                  <span className="finder-tag-dot" style={{ backgroundColor: tag.color }} />
                  <span>{tag.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── RIGHT PANEL ── */}
        <div className="finder-right">
          <div className="finder-toolbar" onPointerDown={(e) => !e.target.closest('button, input, .finder-tab, .finder-tab-add') && onTitlePointerDown(e)}>
            <div className="finder-toolbar-nav">
              <button className="finder-toolbar-button" aria-label="Back" disabled={!history.index} onClick={() => changeFolder(h => step(h, -1))}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M15 19l-7-7 7-7"/></svg>
              </button>
              <button className="finder-toolbar-button" aria-label="Forward" onClick={() => changeFolder(h => step(h, 1))} disabled={history.index === history.entries.length - 1}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 5l7 7-7 7"/></svg>
              </button>
            </div>

            <div className="finder-toolbar-title">{getFolderDisplayName()}</div>

            <div className="finder-toolbar-actions">
              <div className="finder-view-controls">
                <button aria-label="List view" aria-pressed={viewMode === "list"} className={`finder-view-button ${viewMode === "list" ? "active" : ""}`} onClick={() => updateTab({ viewMode: "list", info: false })}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z"/></svg>
                </button>
                <button aria-label="Icons view" aria-pressed={viewMode === "grid"} className={`finder-view-button ${viewMode === "grid" ? "active" : ""}`} onClick={() => updateTab({ viewMode: "grid", info: false })}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h7v7H4zm9 0h7v7h-7zm0 9h7v7h-7zm-9 0h7v7H4z"/></svg>
                </button>
                <button aria-label="Columns view" aria-pressed={viewMode === "columns"} className={`finder-view-button ${viewMode === "columns" ? "active" : ""}`} onClick={() => updateTab({ viewMode: "columns", info: false })}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h4v16H4zm6 0h4v16h-4zm6 0h4v16h-4z"/></svg>
                </button>
              </div>
              <button className="finder-toolbar-button" aria-label="Quick Look" title="Quick Look (Space)" disabled={!selectedItem} onClick={() => showQuickLook()}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M2 12Q12 -2 22 12Q12 26 2 12Z" /><circle cx="12" cy="12" r="3"/>
                </svg>
              </button>
              <div className="finder-search-container">
                <input type="text" aria-label="Search Finder" placeholder="Search" className="finder-search-input" value={searchQuery} onChange={e => {
                  const query = e.target.value;
                  updateTab({ query, selection: emptySelection, info: false });
                }} />
              </div>
            </div>
          </div>

          {/* Нативные вкладки */}
          <div className="finder-tabs">
            {tabs.map(tab => (
              <div key={tab.id} className={`finder-tab ${activeTab === tab.id ? "active" : ""}`} onClick={() => setActiveTab(tab.id)}>
                <button className="finder-tab-label" aria-pressed={activeTab === tab.id}>{getFolderDisplayName(tab.history.entries[tab.history.index])}</button>
                {tabs.length > 1 && (
                  <button className="finder-tab-close" aria-label="Close Tab" onClick={(e) => closeTab(tab.id, e)}>
                    <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M18 6L6 18M6 6l12 12"/></svg>
                  </button>
                )}
              </div>
            ))}
            <button className="finder-tab-add" onClick={addTab} title="New Tab">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14"/></svg>
            </button>
          </div>

          <div className="finder-file-area" 
               ref={fileAreaRef}
               onMouseDown={handleFileAreaMouseDown}
               onMouseMove={handleFileAreaMouseMove}
               tabIndex={-1}>
            
            {/* Selection Box Overlay (оптимизировано) */}
            {isSelecting && selectionStart && (
              <div 
                className="finder-selection-box"
                style={{
                  left: Math.min(selectionStart.x, selectionEndRef.current?.x || selectionStart.x) - (fileAreaRef.current?.getBoundingClientRect().left || 0),
                  top: Math.min(selectionStart.y, selectionEndRef.current?.y || selectionStart.y) - (fileAreaRef.current?.getBoundingClientRect().top || 0),
                  width: Math.abs((selectionEndRef.current?.x || selectionStart.x) - selectionStart.x),
                  height: Math.abs((selectionEndRef.current?.y || selectionStart.y) - selectionStart.y)
                }}
              />
            )}
            <div className="finder-path-bar">
              <span className="finder-path-item">{getFolderDisplayName()}</span>
            </div>

            {!isGridView && !isColumnView && (
              <div className="finder-column-headers">
                {Object.entries(columns).map(([key, label]) => (
                  <button key={key} className="finder-column-header" aria-pressed={sort?.key === key}
                    onClick={() => {
                      focusRequested.current = !!selection.focus;
                      updateTab({ sort: { key, descending: sort?.key === key ? !sort.descending : key === "modified" } });
                    }}>
                    {label}
                    {sort?.key === key && <span aria-hidden="true">{sort.descending ? " ﹀" : " ︿"}</span>}
                  </button>
                ))}
              </div>
            )}

            {/* Сетка */}
            {isGridView && (
              <div className="finder-grid-container" {...listProps}>
                {currentFiles.length === 0 ? (
                  <div className="finder-empty-state">
                    <div className="finder-empty-icon"><FinderSVG.EmptyFolder /></div>
                    <span>This folder is empty.</span>
                  </div>
                ) : (
                  currentFiles.map(file => (
                    <div 
                      key={file.name} 
                      {...optionProps(file)}
                      className={`finder-grid-item ${selectedFiles.includes(file.name) ? "selected" : ""}`}>
                      <div className="finder-grid-icon">{renderIcon(file)}</div>
                      <span className="finder-grid-name">{file.name}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Колонки */}
            {isColumnView && (
              <div className="finder-column-container">
                <div className="finder-column-list" {...listProps}>
                  {currentFiles.map(file => (
                    <div 
                      key={file.name} 
                      {...optionProps(file)}
                      className={`finder-column-item ${selectedFiles.includes(file.name) ? "selected" : ""}`}>
                      <span className="finder-column-item-icon">{renderIcon(file, 16)}</span>
                      <span>{file.name}</span>
                    </div>
                  ))}
                </div>
                {selectedItem && (
                  <div className="finder-preview-column">
                    <div className="finder-preview-header">
                      <div className="finder-preview-icon">{renderIcon(selectedItem, 64)}</div>
                      <div>
                        <div className="finder-preview-title">{selectedItem.name}</div>
                        <div className="finder-preview-type">{selectedItem.type.toUpperCase()}</div>
                      </div>
                    </div>
                    <div className="finder-preview-info">
                      <div><strong>Size:</strong> {selectedItem.size}</div>
                      <div><strong>Modified:</strong> {formatDate(selectedItem.modified)}</div>
                      <div><strong>Kind:</strong> {selectedItem.type === "folder" ? "Folder" : selectedItem.type === "app" ? "Application" : "Document"}</div>
                    </div>
                    {selectedItem.preview && <div className="finder-preview-content">{selectedItem.preview}</div>}
                  </div>
                )}
              </div>
            )}

            {/* Список */}
            {!isGridView && !isColumnView && (
              <div className="finder-list-wrapper">
                <div className="finder-list-container" {...listProps}>
                  {currentFiles.length === 0 ? (
                    <div className="finder-empty-state">
                      <div className="finder-empty-icon"><FinderSVG.EmptyFolder /></div>
                      <span>This folder is empty.</span>
                    </div>
                  ) : (
                    currentFiles.map(file => (
                      <div 
                        key={file.name} 
                        {...optionProps(file)}
                        className={`finder-list-item ${selectedFiles.includes(file.name) ? "selected" : ""}`}>
                        <span className="finder-list-icon">
                          <span className="finder-list-icon-wrapper">{renderIcon(file)}</span>
                          <span className="finder-list-text-name">{file.name}</span>
                        </span>
                        <span className="finder-list-modified">{formatDate(file.modified)}</span>
                        <span className="finder-list-size">{file.size}</span>
                        <span className="finder-list-kind">{kind(file)}</span>
                      </div>
                    ))
                  )}
                </div>

                {selectedItem && info && (
                  <div className="finder-preview-panel">
                    <div className="finder-preview-header">
                      <div className="finder-preview-icon">{renderIcon(selectedItem, 64)}</div>
                      <div>
                        <div className="finder-preview-title">{selectedItem.name}</div>
                        <div className="finder-preview-type">{selectedItem.type.toUpperCase()}</div>
                      </div>
                    </div>
                    <div className="finder-preview-info">
                      <div><strong>Size:</strong> {selectedItem.size}</div>
                      <div><strong>Modified:</strong> {formatDate(selectedItem.modified)}</div>
                      <div><strong>Kind:</strong> {selectedItem.type === "folder" ? "Folder" : selectedItem.type === "app" ? "Application" : "Document"}</div>
                    </div>
                    {selectedItem.preview && <div className="finder-preview-content">{selectedItem.preview}</div>}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="finder-status-bar">
            {selectedFiles.length ? `${selectedFiles.length} of ${currentFiles.length} selected`
              : `${currentFiles.length} item${currentFiles.length !== 1 ? "s" : ""}`}
          </div>
        </div>

        {contextMenu && (
          <ContextMenu x={contextMenu.x} y={contextMenu.y} items={contextMenu.items} onClose={closeContextMenu} />
        )}
      </div>
      {quickLook && (
        <QuickLook files={quickLook.files} initialName={quickLook.initialName} renderIcon={renderIcon}
          onClose={() => {
            focusRequested.current = true;
            setQuickLook(null);
          }} />
      )}
    </div>
  );
});

export default FinderContent;
