import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ContextMenu } from "@/ui/ContextMenu/ContextMenu";
import { useStable } from "@/ui/Menu.jsx";
import { useContextMenu } from "@/core/hooks/useContextMenu";
import { WindowContext } from "@/windows/AppWindow/AppWindow";
import { PhotoDetail } from "./PhotoDetail";
import { PhotoGrid } from "./PhotoGrid";
import { readMediaSize } from "./PhotoMedia";
import { Collections, CoverPage, Timeline } from "./PhotosCollections";
import { PhotosInfo } from "./PhotosInfo";
import { ACTIVITY, MEDIA_TYPES, PhotosSidebar, PINNED, SHARED_ALBUMS } from "./PhotosSidebar";
import { PersonIcon, SidebarIcon } from "./PhotosSymbols";
import { PhotosToolbar, toolbarLevel } from "./PhotosToolbar";
import { getPhotoPreviewWindowId } from "./photoPreviewModel.js";
import { clearPhotoSelection, rotateLeft, selectionText, updatePhotoSelection } from "./photoSelectionModel.js";
import {
  countText, filterPhotos, formatOf, groupDays, groupPeriods, isVideo, listPhotos, momentText, monthRangeText, photoDate, photoRange, plural,
  searchPhotos,
} from "./photosViewModel.js";
import { sharePhotos } from "./sharePhotos.js";
import { usePhotoLibrary } from "./usePhotoLibrary.js";

const GRID_COLUMNS = [9, 7, 5, 3, 1];
// Cards in a row of Collections. The page of one section has one less.
const COVER_COLUMNS = [8, 6, 4, 3];
const LABELS = Object.fromEntries([...PINNED, ...SHARED_ALBUMS, ...MEDIA_TYPES, ACTIVITY].map(({ id, label }) => [id, label]));
const PAGES = {
  "page:pinned": "Pinned", "page:albums": "Albums", "all-albums": "Albums", "page:days": "Days", "page:media": "Media Types",
  "page:sharing": "Shared Albums", "all-shared": "Shared Albums", "page:utilities": "Utilities", "page:projects": "Projects",
};
const ROOTS = ["library", "collections"];
const EMPTY = [];
const HOME = { view: "library", timeline: "all", query: "", filter: "" };

// Turned photos stay turned until the page is closed, also when the window closes.
let sessionRotations = new Map();

function clampZoom(value) {
  return Math.min(4, Math.max(1, Number(value.toFixed(2))));
}

export function PhotosContent(props) {
  const library = usePhotoLibrary();
  return <PhotosLibrary {...props} library={library} />;
}

export function PhotosLibrary({ onClose, onMinimize, onMaximize, openApp, library }) {
  const { catalog, sections, status, refresh, favoriteIds, toggleFavorite } = library;
  const { onTitlePointerDown, isActive } = useContext(WindowContext);
  const appRef = useRef(null);
  const stageRef = useRef(null);
  const detailRef = useRef(null);
  const sidebarButtonRef = useRef(null);
  const wasCompact = useRef(false);
  const history = useRef([]);
  // "start", "end", { top } in pixels, { index, offset } of an item below the top, or the { part } of the rows in the middle of the view.
  const spot = useRef("end");
  const anchor = useRef(null);
  const returnId = useRef(null);

  // The toolbar comes first in the page, so its first effect runs before the ref is set.
  const [stage, setStage] = useState(null);
  useLayoutEffect(() => setStage(stageRef.current), []);
  const [place, setPlace] = useState(HOME);
  const [width, setWidth] = useState(0);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [selectedIds, setSelectedIds] = useState(clearPhotoSelection);
  const [gridStep, setGridStep] = useState(2);
  const [coverStep, setCoverStep] = useState(1);
  const [square, setSquare] = useState(false);
  const [closedSections, setClosedSections] = useState(clearPhotoSelection);
  const [rotations, setRotations] = useState(sessionRotations);
  const [info, setInfo] = useState(false);
  const [notice, setNotice] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [strip, setStrip] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [, setMeasured] = useState(null);
  const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu();

  const { view, timeline, query, filter } = place;
  const loading = status === "loading";
  const unavailable = status === "error";
  const isCompact = width > 0 && width <= 480;
  const sidebarWidth = width > 0 && width < 900 ? 199 : 215;
  const columns = GRID_COLUMNS[gridStep];

  // ─── What the open view shows ───────────────────────────────────
  const lists = useMemo(() => listPhotos(catalog, sections, favoriteIds), [catalog, sections, favoriteIds]);
  const days = useMemo(() => groupDays(lists.all, new Date()), [lists]);
  const formats = useMemo(() => [...new Set(catalog.map(formatOf))].filter(Boolean).sort(), [catalog]);
  const group = lists.albums.find(album => album.id === view) ?? days.find(day => day.id === view);
  const viewPhotos = useMemo(() => {
    switch (view) {
      case "library": case "collections": return lists.all;
      case "favorites": return lists.favorites;
      case "recently-saved": return lists.saved;
      case "videos": case "media:videos": return lists.videos;
      case "media:photos": return lists.images;
      case "search": return searchPhotos(lists.all, query);
      default: return group?.photos ?? EMPTY;
    }
  }, [view, query, lists, group]);
  const photos = useMemo(() => filterPhotos(viewPhotos, filter, favoriteIds), [viewPhotos, filter, favoriteIds]);
  const periods = useMemo(
    () => (view === "library" && timeline !== "all" ? groupPeriods(photos, timeline, favoriteIds) : null),
    [view, timeline, photos, favoriteIds],
  );
  const covers = useMemo(() => {
    const of = { favorites: lists.favorites, "recently-saved": lists.saved, videos: lists.videos, "media:videos": lists.videos, "media:photos": lists.images };
    const cards = items => items.map(({ id, label, locked }) => ({ id, label, locked, photos: of[id] ?? EMPTY }));
    return { pinned: cards(PINNED), albums: lists.albums, days, media: cards(MEDIA_TYPES), sharing: cards(SHARED_ALBUMS) };
  }, [lists, days]);
  const collections = useMemo(() => [
    { id: "pinned", title: "Pinned", covers: covers.pinned },
    { id: "albums", title: "Albums", covers: covers.albums },
    // The page behind the heading has all of them.
    { id: "days", title: "Recent Days", covers: covers.days.slice(0, 12) },
    { id: "media", title: "Media Types", covers: covers.media },
  ], [covers]);

  const page = PAGES[view];
  const pageCovers = page && (covers[view.replace(/^(page:|all-)/, "").replace("shared", "sharing")] ?? EMPTY);
  const kind = view === "library" || view === "collections" || view === "people" ? view : page ? "covers" : "grid";
  const title = { library: "Library", collections: "Collections", search: "Search" }[view] ?? page ?? group?.label ?? LABELS[view] ?? "Photos";
  // A search keeps the row it started from. Days have no row of their own.
  const sidebarView = (place.from ?? view).replace(/^(page:(days|pinned)|day:.*)$/, "collections");
  const emptyLibrary = !catalog.length && ROOTS.includes(view);
  const noResults = !emptyLibrary && !photos.length && (view === "search" || filter !== "");
  const summary = useMemo(
    () => (kind === "grid" && [countText(photos), photoRange(photos, monthRangeText)].filter(Boolean).join(" · ")) || "No Items",
    [kind, photos],
  );
  let subtitle = summary;
  if (view === "search") subtitle = `Results for: ${query.trim()}`;
  else if (pageCovers?.length) subtitle = plural(pageCovers.length, /Albums$/.test(page) ? "Album" : "Item");

  const index = photos.findIndex(photo => photo.id === detailId);
  const detail = photos[index];
  const nextId = detail && photos[(index + 1) % photos.length].id;
  const chosen = detail ? [detail] : photos.filter(photo => selectedIds.has(photo.id));
  const chosenFavorite = chosen.length > 0 && chosen.every(photo => favoriteIds?.has(photo.id));

  // ─── Navigation ─────────────────────────────────────────────────
  function resetSelection() {
    anchor.current = null;
    setSelectedIds(clearPhotoSelection());
    setDetailId(null);
    setPlaying(false);
  }

  function show(next, position) {
    spot.current = position ?? (next.view === "library" || next.view === "recently-saved" ? "end" : "start");
    setPlace(next);
    resetSelection();
  }

  const go = useStable(next => {
    if (ROOTS.includes(next.view)) history.current = [];
    else if (next.view !== view) history.current.push({ place, top: stageRef.current.scrollTop });
    show({ ...HOME, timeline, ...next });
  });
  const openView = useStable(id => {
    go({ view: id });
    if (isCompact) setSidebarHidden(true);
  });

  function goBack() {
    const last = history.current.pop();
    show(last?.place ?? HOME, last && { top: last.top });
  }

  function search(text) {
    if (!text.trim()) {
      if (view === "search") goBack();
    } else if (view === "search") show({ ...place, query: text });
    else go({ view: "search", query: text, from: view });
  }

  const openPeriod = useStable(period => {
    if (timeline === "months") {
      show({ ...place, timeline: "all" }, { index: photos.indexOf(period.photos[0]), offset: 68 });
    } else {
      const month = groupPeriods(photos, "months").findIndex(({ id }) => id.startsWith(period.id));
      show({ ...place, timeline: "months" }, { index: month, offset: 51 });
    }
  });

  // A folder can disappear with a refresh.
  const lostGroup = status === "ready" && !group && /^(section|day):/.test(view);
  useEffect(() => {
    if (lostGroup) {
      history.current = [];
      show(HOME);
      return;
    }
    const ids = new Set(photos.map(photo => photo.id));
    setSelectedIds(previous => {
      const kept = [...previous].filter(id => ids.has(id));
      return kept.length === previous.size ? previous : new Set(kept);
    });
    if (detailId && !ids.has(detailId)) setDetailId(null);
  }, [photos, detailId, lostGroup]);

  // ─── Scroll position ────────────────────────────────────────────
  const putScroll = useCallback(() => {
    const stage = stageRef.current;
    const rows = stage.querySelector("[data-rows]");
    const { top, index: item, offset, part } = spot.current;
    let next = stage.scrollTop;
    if (spot.current === "start") next = 0;
    else if (spot.current === "end") next = stage.scrollHeight;
    else if (top !== undefined) next = top;
    else if (item !== undefined) next = (rows?.children[item]?.offsetTop ?? 0) - offset;
    else if (rows) next = rows.offsetTop + part * rows.offsetHeight - stage.clientHeight / 2;
    // Setting the same position again would stop a scroll that still rolls out.
    if (Math.abs(next - stage.scrollTop) > 1) stage.scrollTop = next;
  }, []);
  useLayoutEffect(putScroll, [putScroll, place, photos.length, columns, square]);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(putScroll);
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [putScroll]);

  function noteScroll() {
    const stage = stageRef.current;
    const rows = stage.querySelector("[data-rows]");
    const room = stage.scrollHeight - stage.clientHeight;
    if (room < 1) return;
    if (stage.scrollTop <= 1) spot.current = "start";
    else if (stage.scrollTop >= room - 1) spot.current = "end";
    else if (rows) spot.current = { part: (stage.scrollTop + stage.clientHeight / 2 - rows.offsetTop) / rows.offsetHeight };
    else spot.current = { top: stage.scrollTop };
  }

  // ─── Selection and actions ──────────────────────────────────────
  const togglePhoto = useStable((id, additive, range) => {
    const start = photos.findIndex(photo => photo.id === anchor.current);
    if (range && start !== -1) {
      const end = photos.findIndex(photo => photo.id === id);
      const ids = photos.slice(Math.min(start, end), Math.max(start, end) + 1).map(photo => photo.id);
      setSelectedIds(new Set(additive ? [...selectedIds, ...ids] : ids));
    } else {
      anchor.current = id;
      setSelectedIds(current => updatePhotoSelection(current, id, additive));
    }
  });
  const showDetail = useStable(photo => {
    if (!photo) return;
    togglePhoto(photo.id, false);
    setDetailId(photo.id);
  });
  const openPreview = photo => openApp?.(getPhotoPreviewWindowId(photo.id), "Preview", { ...photo, gallery: photos });
  const showPhotoMenu = useStable((event, photo) => {
    event.currentTarget.focus();
    togglePhoto(photo.id, false);
    openContextMenu(event, [
      { label: "Open", action: () => showDetail(photo) },
      { label: "Open in Preview", action: () => openPreview(photo), disabled: !openApp },
    ]);
  });
  const like = useStable(id => toggleFavorite(id));
  const toggleSection = useStable(id => setClosedSections(current => updatePhotoSelection(current, id, true)));
  const toggleInfo = useStable(() => setInfo(value => !value));

  function favoriteChosen() {
    for (const photo of chosen) if (Boolean(favoriteIds?.has(photo.id)) === chosenFavorite) toggleFavorite?.(photo.id);
  }

  const turnable = chosen.filter(photo => !isVideo(photo));
  function rotateChosen() {
    sessionRotations = rotateLeft(rotations, turnable.map(photo => photo.id));
    setRotations(sessionRotations);
  }

  async function shareChosen() {
    const text = await sharePhotos(chosen);
    if (text) setNotice({ text });
  }
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  // ─── One photo ──────────────────────────────────────────────────
  const pinch = useCallback(factor => setZoom(value => clampZoom(value * factor)), []);

  useEffect(() => {
    if (!playing) return undefined;
    if (isActive === false || !nextId) {
      setPlaying(false);
      return undefined;
    }
    const stop = () => setPlaying(false);
    const resize = () => { if (window.innerWidth <= 1024) stop(); };
    const timer = setTimeout(() => {
      setDetailId(nextId);
      anchor.current = nextId;
      setSelectedIds(new Set([nextId]));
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
    if (!detail) showDetail(chosen[0] ?? photos[0]);
    setPlaying(!playing);
    detailRef.current?.focus();
  }

  function backToGrid() {
    returnId.current = detailId;
    setPlaying(false);
    setDetailId(null);
  }

  useLayoutEffect(() => {
    if (detailRef.current) {
      setZoom(1);
      setFailed(false);
      detailRef.current.focus({ preventScroll: true });
    } else if (returnId.current) {
      const card = [...stageRef.current.querySelectorAll(".photos-card")].find(item => item.dataset.photoId === returnId.current);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView?.({ block: "nearest" });
      returnId.current = null;
    }
  }, [detailId]);
  useLayoutEffect(() => {
    detailRef.current?.querySelector(".photos-filmstrip [aria-pressed=true]")?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [detailId, strip]);

  // ─── Window ─────────────────────────────────────────────────────
  useEffect(() => {
    if (sidebarHidden && isCompact) sidebarButtonRef.current?.focus();
  }, [isCompact, sidebarHidden]);

  useLayoutEffect(() => {
    const app = appRef.current;
    if (typeof ResizeObserver === "undefined") return undefined;
    const measure = next => {
      const compact = next <= 480;
      setWidth(next);
      if (compact && !wasCompact.current) setSidebarHidden(true);
      wasCompact.current = compact;
    };
    measure(app.clientWidth);
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width));
    observer.observe(app);
    return () => observer.disconnect();
  }, []);

  function drag(event) {
    // React also sends presses from an open menu, which is outside the window.
    if (event.currentTarget.contains(event.target)) onTitlePointerDown?.(event);
  }

  function handleGridKey(event, card) {
    if (event.key === " ") {
      event.preventDefault();
      showDetail(photos.find(photo => photo.id === card.dataset.photoId));
      return;
    }
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    if (!offset) return;
    event.preventDefault();
    const cards = [...stageRef.current.querySelectorAll(".photos-card")];
    const target = cards[cards.indexOf(card) + offset];
    if (!target) return;
    if (!anchor.current) anchor.current = card.dataset.photoId;
    togglePhoto(target.dataset.photoId, false, event.shiftKey);
    target.focus();
  }

  function handleKey(event) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.metaKey ||
      event.ctrlKey || event.altKey || event.target.closest("input")) return;
    if (event.target.matches(".photos-card")) handleGridKey(event, event.target);
    if (detail && event.key === " " && [detailRef.current, appRef.current].includes(event.target)) {
      event.preventDefault();
      backToGrid();
    } else if (event.key === "Escape") {
      if (playing) setPlaying(false);
      else if (isCompact && !sidebarHidden) setSidebarHidden(true);
      else if (info) setInfo(false);
      else if (detail) backToGrid();
      else resetSelection();
    } else if (detail && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      showDetail(photos[index + (event.key === "ArrowLeft" ? -1 : 1)]);
    }
  }

  // ─── Toolbar ────────────────────────────────────────────────────
  function zoomTool() {
    const names = { smaller: "Smaller thumbnails", larger: "Larger thumbnails" };
    if (detail) {
      const locked = isVideo(detail) || playing;
      return {
        smaller: "Zoom out", larger: "Zoom in", value: zoom, set: setZoom, locked, canShrink: !locked && zoom > 1, canGrow: !locked && zoom < 4,
        shrink: () => setZoom(clampZoom(zoom - 0.5)), grow: () => setZoom(clampZoom(zoom + 0.5)),
      };
    }
    if (kind === "library" && timeline !== "all") return null;
    const isCovers = kind === "collections" || kind === "covers";
    const [step, setStep, last] = isCovers ? [coverStep, setCoverStep, COVER_COLUMNS.length - 1] : [gridStep, setGridStep, GRID_COLUMNS.length - 1];
    const usable = isCovers ? !emptyLibrary : photos.length > 0;
    return { ...names, canShrink: usable && step > 0, canGrow: usable && step < last, shrink: () => setStep(step - 1), grow: () => setStep(step + 1) };
  }

  const previewItem = { label: "Open in Preview", disabled: !openApp || chosen.length !== 1, action: () => openPreview(chosen[0]) };
  const canRefresh = Boolean(refresh) && status !== "local";
  const moreItems = () => (detail
    ? [previewItem, { label: "Show Thumbnails", checked: strip, action: () => setStrip(!strip) }]
    : [
      { label: "Start Slideshow", disabled: photos.length < 2, action: toggleSlideshow },
      previewItem,
      ...(canRefresh ? [{ type: "divider" }, { label: "Refresh Drive Albums", disabled: loading, action: refresh }] : []),
    ]);

  // The content is as wide as the window when the sidebar is hidden or lies over it.
  const isFull = sidebarHidden || isCompact;
  const contentWidth = (width || 1198) - (isFull ? 0 : sidebarWidth);
  const hasBack = Boolean(detail) || !["library", "collections", "people"].includes(kind);
  // Without the sidebar, the window buttons and Show Sidebar stand in the toolbar.
  const toolbarWidth = contentWidth - (isFull ? 143 : 0);
  const level = toolbarLevel(toolbarWidth - (hasBack ? 57 : 20));
  const detailDate = detail && photoDate(detail);
  const detailTitle = detail && (detailDate ? momentText(detailDate) : detail.name);

  function renderStage() {
    if (emptyLibrary) {
      return (
        <section className="photos-empty-state" role="status">
          <h2>{loading ? "Loading photos…" : unavailable ? "Drive unavailable" : "No photos yet"}</h2>
          <p className="photos-empty-state__subtitle">
            {loading ? "Checking your albums." : unavailable
              ? "Check your connection and album access, then try again."
              : status === "local" ? "No local photos are available." : "No photos or videos were found in Drive."}
          </p>
          {unavailable && <button type="button" className="photos-retry" onClick={refresh}>Retry</button>}
        </section>
      );
    }
    if (kind === "collections") {
      return <Collections sections={collections} columns={COVER_COLUMNS[coverStep]} closed={closedSections} rotations={rotations}
        onToggle={toggleSection} onOpen={openView} />;
    }
    if (kind === "covers") return <CoverPage label={title} covers={pageCovers} columns={COVER_COLUMNS[coverStep] - 1} rotations={rotations} onOpen={openView} />;
    if (kind === "people") {
      return (
        <section className="photos-people-card" role="status">
          <PersonIcon />
          <h2>No People</h2>
          <p>Photos of people and pets will appear here.</p>
        </section>
      );
    }
    if (noResults) {
      return (
        <section className="photos-empty-state" role="status">
          <h2>No Results</h2>
          <p className="photos-empty-state__subtitle">Try another search or filter.</p>
        </section>
      );
    }
    if (periods) return <Timeline periods={periods} unit={timeline} rotations={rotations} onOpen={openPeriod} />;
    if (!photos.length) return null;
    return (
      <>
        <PhotoGrid label={title} photos={photos} columns={columns} square={square} fillEnd={view === "library"} selectedIds={selectedIds}
          favoriteIds={favoriteIds} rotations={rotations} onToggle={togglePhoto} onToggleFavorite={toggleFavorite && like}
          onOpen={showDetail} onMenu={showPhotoMenu} />
        {view === "library" && <p className="photos-count">{countText(photos)}</p>}
      </>
    );
  }

  return (
    // Safari does not focus a clicked button but what is around it, and the keyboard must keep working then.
    <div ref={appRef} tabIndex={-1} onKeyDown={handleKey} style={{ "--side": `${sidebarWidth}px` }}
      className={`photos-app${sidebarHidden ? " photos-app--sidebar-hidden" : ""}${isCompact ? " photos-app--compact" : ""}${isFull ? " photos-app--full" : ""}`}>
      <header className="photos-window-header" onPointerDown={drag}>
        <div className="photos-window-header__lights">
          <button type="button" className="photos-window-header__traffic-light photos-window-header__traffic-light--close"
            onClick={onClose} aria-label="Close window" title="Close" />
          <button type="button" className="photos-window-header__traffic-light photos-window-header__traffic-light--minimize"
            onClick={onMinimize} aria-label="Minimize window" title="Minimize" />
          <button type="button" className="photos-window-header__traffic-light photos-window-header__traffic-light--maximize"
            onClick={onMaximize} aria-label="Maximize window" title="Maximize" />
        </div>
        {!sidebarHidden && (
          <button type="button" className="photos-hide-sidebar" onClick={() => setSidebarHidden(true)} aria-label="Hide Sidebar" title="Hide Sidebar">
            <SidebarIcon />
          </button>
        )}
      </header>

      <PhotosSidebar view={sidebarView} albums={lists.albums}
        rotations={rotations} loading={loading} onOpen={openView} onRefresh={canRefresh ? refresh : undefined} />
      {isCompact && !sidebarHidden && (
        <button type="button" className="photos-sidebar__scrim" onClick={() => setSidebarHidden(true)} aria-label="Close Sidebar" />
      )}

      <main className="photos-main" inert={isCompact && !sidebarHidden}>
        <PhotosToolbar
          kind={kind} title={detail ? detailTitle : title} subtitle={detail ? `${index + 1} of ${photos.length}` : subtitle}
          chosenText={!detail && chosen.length > 1 ? selectionText(chosen) : ""} level={level} wide={toolbarWidth >= 1190}
          onDrag={drag} onShowSidebar={isFull ? () => setSidebarHidden(false) : undefined} sidebarButtonRef={sidebarButtonRef}
          onBack={detail ? backToGrid : hasBack ? goBack : undefined}
          stage={stage} putScroll={putScroll} groups={periods ?? photos} layout={`${columns} ${square}`}
          timeline={timeline} onTimeline={next => show({ ...place, timeline: next })}
          zoom={zoomTool()} square={square} onSquare={() => setSquare(!square)}
          filter={filter} formats={formats} onFilter={next => show({ ...place, filter: next })} moreItems={kind === "people" || kind === "covers" ? undefined : moreItems}
          info={info} onInfo={toggleInfo} hasPhotos={photos.length > 0}
          chosen={chosen} favorite={chosenFavorite} onShare={shareChosen} onFavorite={favoriteChosen}
          onRotate={rotateChosen} canRotate={turnable.length > 0 && !playing}
          playing={playing} canPlay={photos.length > 1} onPlay={toggleSlideshow}
          query={query} onSearch={search} detail={Boolean(detail)}
        />

        {!detail && !emptyLibrary && (loading || unavailable) && (
          <div className="photos-drive-status" role="status">
            {loading ? "Loading Drive…" : "Drive unavailable. Showing saved results."}
            {unavailable && <button type="button" className="photos-retry" onClick={refresh}>Retry</button>}
          </div>
        )}
        <div ref={stageRef} className="photos-stage" inert={Boolean(detail)} onScroll={noteScroll}
          onClick={event => { if (!event.target.closest("button")) resetSelection(); }}>
          {renderStage()}
        </div>
        {detail && (
          <PhotoDetail ref={detailRef} photo={detail} photos={photos} index={index} zoom={zoom} rotation={rotations.get(detail.id)}
            failed={failed} playing={playing} strip={strip} onPinch={isActive && !playing ? pinch : undefined}
            onLoad={event => { readMediaSize(detail.url, event.currentTarget); setMeasured(detail.url); }}
            onFail={() => setFailed(true)} onRetry={() => setFailed(false)} onShow={showDetail} onBack={backToGrid} />
        )}
        {info && <PhotosInfo photos={chosen} onClose={() => setInfo(false)} />}
        <span className="photos-visually-hidden" role="status">{!detail && selectionText(chosen)}</span>
        {notice && <div className="photos-notice" role="status">{notice.text}</div>}
      </main>

      {contextMenu && <ContextMenu {...contextMenu} onClose={closeContextMenu} />}
    </div>
  );
}
