import { PanImage } from "./PanImage";
import { ContextMenu } from "@/ui/ContextMenu/ContextMenu";
import { useContextMenu } from "@/core/hooks/useContextMenu";
import { WindowContext } from "@/windows/AppWindow/AppWindow";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FiActivity,
  FiMaximize,
  FiPlay,
  FiPause,
  FiMinus,
  FiPlus,
  FiChevronRight,
  FiChevronLeft,
  FiExternalLink,
  FiClock,
  FiRefreshCw,
  FiFolder,
  FiHeart,
  FiImage,
  FiLayers,
  FiLock,
  FiMap,
  FiSearch,
  FiShare2,
  FiSidebar,
  FiTrash2,
  FiUsers,
  FiVideo,
} from "react-icons/fi";
import { usePhotoLibrary } from "./usePhotoLibrary.js";
import { MediaVideo } from "./MediaVideo";
import {
  clearPhotoSelection,
  updatePhotoSelection,
} from "./photoSelectionModel.js";
import { getPhotoPreviewWindowId } from "./photoPreviewModel.js";
import {
  getPhotoSectionId,
  getVisiblePhotoSections,
} from "./photosViewModel.js";
import { PhotoSection } from "./PhotoSection";
import { PhotosStatusBar } from "./PhotosStatusBar";
import { PhotosIcon } from "./PhotosIcon";

const VIEW_LABELS = {
  library: "Library",
  collections: "Collections",
  favorites: "Favorites",
  "recently-saved": "Recently Saved",
  map: "Map",
  videos: "Videos",
  screenshots: "Screenshots",
  people: "People & Pets",
  "recently-deleted": "Recently Deleted",
  "shared-albums": "Shared Albums",
  activity: "Activity",
  "shared:family": "Family",
  "shared:trip-bali": "Trip to Bali",
};

const PINNED_ITEMS = [
  { id: "favorites", label: "Favorites", Icon: FiHeart },
  { id: "recently-saved", label: "Recently Saved", Icon: FiClock },
  { id: "map", label: "Map", Icon: FiMap },
  { id: "videos", label: "Videos", Icon: FiVideo },
  { id: "screenshots", label: "Screenshots", Icon: FiImage },
  { id: "people", label: "People & Pets", Icon: FiUsers },
  {
    id: "recently-deleted",
    label: "Recently Deleted",
    Icon: FiTrash2,
    TrailingIcon: FiLock,
  },
];

const SHARED_ALBUM_ITEMS = [
  { id: "shared:family", label: "Family", Icon: FiFolder },
  { id: "shared:trip-bali", label: "Trip to Bali", Icon: FiFolder },
];

function PhotosNavItem({
  item,
  activeView,
  expanded,
  child = false,
  onSelect,
  onToggleDisclosure,
}) {
  const Icon = item.Icon;
  const TrailingIcon = item.TrailingIcon;
  const selected = activeView === item.id;

  return (
    <button
      type="button"
      className={`photos-sidebar__item${selected ? " photos-sidebar__item--selected" : ""}${child ? " photos-sidebar__item--child" : ""}`}
      aria-current={selected ? "page" : undefined}
      aria-expanded={item.children ? expanded : undefined}
      aria-controls={item.children && expanded ? `photos-subnav-${item.id}` : undefined}
      onClick={() => {
        if (item.children) onToggleDisclosure();
        onSelect(item.id);
      }}
    >
      <span className="photos-sidebar__disclosure" aria-hidden="true">
        {item.children && <FiChevronRight />}
      </span>
      <span className="photos-sidebar__nav-icon" aria-hidden="true">
        <Icon />
      </span>
      <span className="photos-sidebar__label">{item.label}</span>
      <span className="photos-sidebar__trailing" aria-hidden="true">
        {TrailingIcon && <TrailingIcon />}
      </span>
    </button>
  );
}

function clampZoom(value) {
  return Math.min(4, Math.max(1, Number(value.toFixed(2))));
}

export function PhotosContent(props) {
  const library = usePhotoLibrary();
  return <PhotosLibrary {...props} library={library} />;
}

export function PhotosLibrary({ onClose, onMinimize, onMaximize, openApp, library }) {
  const { catalog: photoCatalog, sections: photoSections, status: driveStatus, refresh, favoriteIds, toggleFavorite } = library;
  const formats = [...new Set(photoCatalog.map(photo => photo.name.split(".").pop().toLowerCase()))];
  const { onTitlePointerDown, isActive } = useContext(WindowContext);
  const photosAppRef = useRef(null);
  const showSidebarButtonRef = useRef(null);
  const wasCompact = useRef(false);
  const [query, setQuery] = useState("");
  const [activeView, setActiveView] = useState("library");
  const [timelineView, setTimelineView] = useState("all");
  const [sharedAlbumsOpen, setSharedAlbumsOpen] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState(() => new Set());

  const [format, setFormat] = useState("");
  const [fit, setFit] = useState(false);
  const [size, setSize] = useState(120);
  const [detailId, setDetailId] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(1);
  const pinch = useCallback(factor => setZoom(value => clampZoom(value * factor)), []);
  const [failed, setFailed] = useState(false);
  const anchor = useRef(null);
  const detailRef = useRef(null);
  const returnId = useRef(null);
  const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu();

  const visibleSections = getVisiblePhotoSections(activeView, photoSections, query, timelineView, format);
  const ordered = [...new Map(visibleSections.flatMap(section => section.photos.map(photo => [photo.id, photo]))).values()];
  const index = ordered.findIndex(photo => photo.id === detailId);
  const detail = ordered[index];
  const nextId = detail && ordered[(index + 1) % ordered.length].id;

  useEffect(() => {
    if (!playing) return;
    if (isActive === false || !nextId) {
      setPlaying(false);
      return;
    }
    const stop = () => setPlaying(false);
    const resize = () => { if (window.innerWidth <= 1024) stop(); };
    const timer = setTimeout(() => {
      setDetailId(nextId);
      anchor.current = nextId;
      setSelectedPhotoIds(new Set([nextId]));
    }, 3500);
    window.addEventListener("between-us:lock", stop);
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("resize", resize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("between-us:lock", stop);
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("resize", resize);
    };
  }, [playing, isActive, detailId, nextId]);

  function toggleSlideshow() {
    setZoom(1);
    setPlaying(value => !value);
    detailRef.current.focus();
  }

  useLayoutEffect(() => {
    if (detailRef.current) {
      setZoom(1);
      setFailed(false);
      detailRef.current.querySelector('.photos-filmstrip [aria-pressed=true]')?.scrollIntoView?.({ block: "nearest", inline: "center" });
      detailRef.current.focus({ preventScroll: true });
    } else if (returnId.current) {
      const cards = photosAppRef.current.querySelectorAll(".photos-card");
      const card = [...cards].find(item => item.dataset.photoId === returnId.current);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView?.({ block: "nearest" });
      returnId.current = null;
    }
  }, [detailId]);
  const activeSectionId = getPhotoSectionId(activeView);
  const activeSection = activeSectionId === null
    ? null
    : photoSections.find((section) => section.id === activeSectionId);
  const activeLabel = activeSection?.label ?? VIEW_LABELS[activeView] ?? "Photos";
  const isLibrary = activeView === "library";
  const hasVisiblePhotos = visibleSections.length > 0;
  const hasQuery = query.trim().length > 0;
  const emptyLibrary = !photoCatalog.length && (isLibrary || activeView === "collections");
  const loading = driveStatus === "loading";
  const unavailable = driveStatus === "error";

  useEffect(() => {
    if (driveStatus === "ready" && activeSectionId !== null && !activeSection) {
      setActiveView("library");
      resetSelection();
      return;
    }
    const ids = new Set(ordered.map(photo => photo.id));
    setSelectedPhotoIds(previous => {
      const kept = [...previous].filter(id => ids.has(id));
      return kept.length === previous.size ? previous : new Set(kept);
    });
    if (detailId && !ids.has(detailId)) setDetailId(null);
  }, [photoSections, activeView, query, timelineView, format, detailId, driveStatus]);

  useEffect(() => {
    if (sidebarCollapsed && isCompact) showSidebarButtonRef.current?.focus();
  }, [isCompact, sidebarCollapsed]);

  useEffect(() => {
    const element = photosAppRef.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;

    const updateCompactState = (width) => {
      const compact = width <= 480;
      setIsCompact(compact);
      if (compact && !wasCompact.current) setSidebarCollapsed(true);
      wasCompact.current = compact;
    };

    updateCompactState(element.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => {
      updateCompactState(entry.contentRect.width);
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  function resetSelection() {
    anchor.current = null;
    setSelectedPhotoIds(clearPhotoSelection());
    setDetailId(null);
  }

  const handleViewChange = (view) => {
    setActiveView(view);
    resetSelection();
    if (isCompact) setSidebarCollapsed(true);
  };

  function handleTogglePhoto(id, additive, range) {
    const start = ordered.findIndex(photo => photo.id === anchor.current);
    if (range && start !== -1) {
      const end = ordered.findIndex(photo => photo.id === id);
      const ids = ordered.slice(Math.min(start, end), Math.max(start, end) + 1).map(photo => photo.id);
      setSelectedPhotoIds(new Set(additive ? [...selectedPhotoIds, ...ids] : ids));
    } else {
      anchor.current = id;
      setSelectedPhotoIds(current => updatePhotoSelection(current, id, additive));
    }
  }

  function showDetail(photo) {
    if (!photo) return;
    handleTogglePhoto(photo.id, false);
    setDetailId(photo.id);
  }

  function backToGrid() {
    returnId.current = detailId;
    setDetailId(null);
  }

  function openPreview(photo) {
    const payload = { ...photo, gallery: ordered };
    openApp?.(getPhotoPreviewWindowId(photo.id), "Preview", payload);
  }

  function showPhotoMenu(event, photo) {
    event.currentTarget.focus();
    handleTogglePhoto(photo.id, false);
    openContextMenu(event, [
      { label: "Open", action: () => showDetail(photo) },
      { label: "Open in Preview", action: () => openPreview(photo), disabled: !openApp },
    ]);
  }

  function handleGridKey(event, card) {
    if (event.key === " ") {
      event.preventDefault();
      showDetail(ordered.find(photo => photo.id === card.dataset.photoId));
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const cards = [...photosAppRef.current.querySelectorAll(".photos-card")];
    const current = cards.indexOf(card);
    const columns = getComputedStyle(card.closest(".photos-grid")).gridTemplateColumns.split(" ").length;
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    const target = cards[current + offset];
    if (!target) return;
    if (!anchor.current) anchor.current = card.dataset.photoId;
    handleTogglePhoto(target.dataset.photoId, false, event.shiftKey);
    target.focus();
  }

  let emptyTitle = hasQuery || format ? "No Photos Found" : "No Photos in " + activeLabel;
  let emptySubtitle = hasQuery || format ? "Try another search or filter." : "This album is empty.";
  if (emptyLibrary) {
    emptyTitle = loading ? "Loading photos…" : unavailable ? "Drive unavailable" : "No photos yet";
    emptySubtitle = loading ? "Checking your albums." : unavailable
      ? "Check your connection and album access, then try again."
      : driveStatus === "local" ? "No local photos are available." : "No photos or videos were found in Drive.";
  }

  return (
    <div
      ref={photosAppRef}
      onKeyDown={event => {
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.metaKey ||
          event.ctrlKey || event.altKey || event.target.closest("input, select")) return;
        if (event.target.matches(".photos-card")) handleGridKey(event, event.target);
        if (detail && event.key === " " && event.target === detailRef.current) {
          event.preventDefault();
          backToGrid();
        } else if (event.key === "Escape") {
          if (playing) setPlaying(false);
          else if (isCompact && !sidebarCollapsed) setSidebarCollapsed(true);
          else if (detail) backToGrid();
          else if (selectedPhotoIds.size) resetSelection();
          else setSidebarCollapsed(true);
        } else if (detail && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
          event.preventDefault();
          showDetail(ordered[index + (event.key === "ArrowLeft" ? -1 : 1)]);
        }
      }}
      className={`photos-app${sidebarCollapsed ? " photos-app--sidebar-collapsed" : ""}`}
    >
      <header className="photos-window-header" onPointerDown={event => { if (!event.target.closest("button, input")) onTitlePointerDown?.(event); }}>
        <div className="photos-window-header__lights">
          <button
            type="button"
            className="photos-window-header__traffic-light photos-window-header__traffic-light--close"
            onClick={onClose}
            aria-label="Close window"
            title="Close"
          />
          <button
            type="button"
            className="photos-window-header__traffic-light photos-window-header__traffic-light--minimize"
            onClick={onMinimize}
            aria-label="Minimize window"
            title="Minimize"
          />
          <button
            type="button"
            className="photos-window-header__traffic-light photos-window-header__traffic-light--maximize"
            onClick={onMaximize}
            aria-label="Maximize window"
            title="Maximize"
          />
        </div>
        <span className="photos-window-header__title">
          <PhotosIcon size={20} />
          Photos
        </span>
      </header>

      <div className="photos-layout">
        <aside className="photos-sidebar" aria-label="Photos sidebar">
          <div className="photos-sidebar__top">
            <button
              type="button"
              className="photos-icon-button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Hide Sidebar"
              title="Hide Sidebar"
            >
              <FiSidebar />
            </button>
          </div>

          <nav className="photos-sidebar__scroll">
            <PhotosNavItem
              item={{ id: "library", label: "Library", Icon: FiImage }}
              activeView={activeView}
              onSelect={handleViewChange}
            />
            <PhotosNavItem
              item={{ id: "collections", label: "Collections", Icon: FiLayers }}
              activeView={activeView}
              onSelect={handleViewChange}
            />

            <div className="photos-sidebar__group-title">Pinned</div>
            {PINNED_ITEMS.map((item) => (
              <PhotosNavItem
                key={item.id}
                item={item}
                activeView={activeView}
                onSelect={handleViewChange}
              />
            ))}

            <div className="photos-sidebar__group-title">Albums
              {refresh && driveStatus !== "local" && (
                <button className="photos-icon-button" aria-label="Refresh Drive albums" title="Refresh Drive albums"
                  disabled={loading} onClick={refresh}><FiRefreshCw /></button>
              )}
            </div>
            {photoSections.map((section) => (
              <PhotosNavItem
                key={section.id}
                item={{
                  id: `section:${section.id}`,
                  label: section.label,
                  Icon: FiFolder,
                }}
                activeView={activeView}
                onSelect={handleViewChange}
              />
            ))}

            <div className="photos-sidebar__group-title">Sharing</div>
            <PhotosNavItem
              item={{
                id: "shared-albums",
                label: "Shared Albums",
                Icon: FiShare2,
                children: SHARED_ALBUM_ITEMS,
              }}
              activeView={activeView}
              expanded={sharedAlbumsOpen}
              onSelect={handleViewChange}
              onToggleDisclosure={() => setSharedAlbumsOpen((open) => !open)}
            />
            {sharedAlbumsOpen && (
              <div className="photos-sidebar__subnav" id="photos-subnav-shared-albums">
                {SHARED_ALBUM_ITEMS.map((item) => (
                  <PhotosNavItem
                    key={item.id}
                    item={item}
                    activeView={activeView}
                    child
                    onSelect={handleViewChange}
                  />
                ))}
              </div>
            )}
            <PhotosNavItem
              item={{ id: "activity", label: "Activity", Icon: FiActivity }}
              activeView={activeView}
              onSelect={handleViewChange}
            />

            <div className="photos-sidebar__group-title">Utilities</div>
            <div className="photos-sidebar__group-title">Projects</div>
          </nav>
        </aside>

        {!sidebarCollapsed && (
          <button
            type="button"
            className="photos-sidebar__scrim"
            onClick={() => setSidebarCollapsed(true)}
            aria-label="Close Sidebar"
          />
        )}

        <main
          className="photos-main"
          inert={isCompact && !sidebarCollapsed}
        >
          {isLibrary && <h1 className="photos-visually-hidden">Library</h1>}
          {detail ? (
            <section className="photos-detail" data-initial-focus="" tabIndex={-1} ref={detailRef} aria-label="Photo detail">
              <div className="photos-detail__toolbar">
                <button className="photos-icon-button" aria-label="Back to grid" title="Back" onClick={backToGrid}>
                  <FiChevronLeft />
                </button>
                <span aria-live="polite">{index + 1} of {ordered.length}</span>
                <button className="photos-icon-button" aria-label="Previous photo" disabled={index === 0}
                  onClick={() => showDetail(ordered[index - 1])}><FiChevronLeft /></button>
                <button className="photos-icon-button" aria-label="Next photo" disabled={index === ordered.length - 1}
                  onClick={() => showDetail(ordered[index + 1])}><FiChevronRight /></button>
                <button className="photos-icon-button" aria-label="Zoom out" disabled={detail.mediaType === "video" || zoom <= 1 || playing}
                  onClick={() => setZoom(clampZoom(zoom - 0.5))}><FiMinus /></button>
                <input className="photos-detail-zoom" type="range" min="1" max="4" step="0.01"
                  aria-label="Photo zoom" aria-valuetext={Math.round(zoom * 100) + "%"} value={zoom}
                  disabled={detail.mediaType === "video" || playing}
                  onKeyDown={event => {
                    const delta = { ArrowLeft: -0.5, ArrowDown: -0.5, ArrowRight: 0.5, ArrowUp: 0.5 }[event.key];
                    if (!delta) return;
                    event.preventDefault();
                    setZoom(clampZoom(zoom + delta));
                  }}
                  onChange={event => setZoom(event.target.valueAsNumber)} />
                <button className="photos-icon-button" aria-label="Zoom in" disabled={detail.mediaType === "video" || zoom >= 4 || playing}
                  onClick={() => setZoom(clampZoom(zoom + 0.5))}><FiPlus /></button>
                <button className="photos-icon-button" aria-label={playing ? "Stop slideshow" : "Start slideshow"}
                  disabled={ordered.length < 2} onClick={toggleSlideshow}>{playing ? <FiPause /> : <FiPlay />}</button>
                <button className="photos-icon-button" aria-label="Favorite" title="Favorite" aria-pressed={favoriteIds?.has(detail.id) ?? false}
                  disabled={!toggleFavorite} onClick={() => toggleFavorite(detail.id)}><FiHeart /></button>
                <button className="photos-icon-button" aria-label="Open in Preview" title="Open in Preview"
                  disabled={!openApp} onClick={() => openPreview(detail)}><FiExternalLink /></button>
              </div>
              <div className="photos-detail__stage">
                {failed ? <button onClick={() => setFailed(false)}>Retry {detail.mediaType === "video" ? "video" : "image"}</button> :
                  detail.mediaType === "video" ? <MediaVideo key={detail.id} item={detail} onError={() => setFailed(true)} /> :
                  <PanImage src={detail.url} alt={detail.name} zoom={zoom} onPinch={isActive && !playing ? pinch : undefined}
                    onError={() => setFailed(true)} onDoubleClick={backToGrid} />}
              </div>
              <div className="photos-filmstrip" role="group" aria-label="Filmstrip" hidden={playing}>
                {ordered.map((photo, position) => (
                  <button key={photo.id} aria-label={`Photo ${position + 1}`} aria-pressed={position === index}
                    style={photo.mediaType === "video" ? undefined : { backgroundImage: `url("${photo.url}")` }}
                    onClick={() => showDetail(photo)}>{photo.mediaType === "video" && <FiVideo />}</button>
                ))}
              </div>
            </section>
          ) : null}
          <div className="photos-toolbar" hidden={!!detail}>
            <div className="photos-toolbar__left">
              {sidebarCollapsed && (
                <button
                  type="button"
                  className="photos-icon-button"
                  ref={showSidebarButtonRef}
                  onClick={() => setSidebarCollapsed(false)}
                  aria-label="Show Sidebar"
                  title="Show Sidebar"
                >
                  <FiSidebar />
                </button>
              )}
              <button className="photos-icon-button" aria-label="Smaller thumbnails" disabled={size === 72}
                onClick={() => setSize(Math.max(72, size - 24))}><FiMinus /></button>
              <input type="range" aria-label="Thumbnail size" min="72" max="220" step="4"
                value={size} onChange={event => setSize(Number(event.target.value))} />
              <button className="photos-icon-button" aria-label="Larger thumbnails" disabled={size === 220}
                onClick={() => setSize(Math.min(220, size + 24))}><FiPlus /></button>
              <button className="photos-icon-button" aria-label="Show original aspect ratio" title="Aspect Ratio"
                aria-pressed={fit} onClick={() => setFit(!fit)}><FiMaximize /></button>
              <select aria-label="Filter" title="Filter" value={format}
                onChange={event => { resetSelection(); setFormat(event.target.value); }}>
                <option value="">Filter</option>
                {formats.map(id => <option key={id} value={id}>{id.toUpperCase()}</option>)}
              </select>
            </div>

            {isLibrary ? (
              <div className="photos-segmented" role="group" aria-label="Photo timeline">
                {[
                  ["years", "Years"],
                  ["months", "Months"],
                  ["all", "All Photos"],
                ].map(([id, label]) => (
                  <button
                    type="button"
                    className="photos-segment"
                    key={id}
                    aria-pressed={timelineView === id}
                    onClick={() => setTimelineView(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <h1 className="photos-toolbar__title">{activeLabel}</h1>
            )}

            <label className="photos-search">
              <span className="photos-toolbar__search-label">Search photos</span>
              <FiSearch aria-hidden="true" />
              <input
                type="search"
                name="photo-search"
                autoComplete="off"
                value={query}
                onChange={(event) => { resetSelection(); setQuery(event.target.value); }}
                placeholder="Search"
                aria-label="Search photos"
              />
            </label>
          </div>

          {!detail && !emptyLibrary && (loading || unavailable) && (
            <div className="photos-drive-status" role="status">
              {loading ? "Loading Drive…" : "Drive unavailable. Showing saved results."}
              {unavailable && <button onClick={refresh}>Retry</button>}
            </div>
          )}
          <div data-fit={fit} hidden={!!detail} style={{ "--thumbnail-size": `${size}px` }} className={`photos-stage${hasVisiblePhotos ? " photos-stage--has-grid" : ""}`}>
            {hasVisiblePhotos ? (
              <div className="photos-library-grid" onClickCapture={event => {
                // Safari leaves clicked buttons unfocused. Keep keyboard navigation on the card.
                event.target.closest(".photos-card")?.focus({ preventScroll: true });
              }}>
                {visibleSections.map((section) => (
                  <PhotoSection
                    key={section.id}
                    section={section}
                    selectedPhotoIds={selectedPhotoIds}
                    favoriteIds={favoriteIds}
                    onToggleFavorite={toggleFavorite}
                    onTogglePhoto={handleTogglePhoto}
                    onDoubleClickPhoto={showDetail}
                    onPhotoMenu={showPhotoMenu}
                  />
                ))}
              </div>
            ) : (
              <section className="photos-empty-state" role="status">
                <h2>{emptyTitle}</h2>
                <p className="photos-empty-state__subtitle">{emptySubtitle}</p>
                {emptyLibrary && unavailable && <button className="photos-retry" onClick={refresh}>Retry</button>}
              </section>
            )}
          </div>
        </main>
      </div>

      {contextMenu && <ContextMenu {...contextMenu} onClose={closeContextMenu} />}
      {!detail && <PhotosStatusBar
        selectedCount={selectedPhotoIds.size}
        totalCount={ordered.length}
        onClear={resetSelection}
      />}
    </div>
  );
}
