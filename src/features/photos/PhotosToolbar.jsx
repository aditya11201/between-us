import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BackIcon, ClearIcon, MoreIcon, PauseIcon, PlayIcon, PlusIcon, SearchIcon, SortIcon } from "@/ui/icons.jsx";
import { MenuButton } from "@/ui/Menu.jsx";
import {
  AspectIcon, HeartFillIcon, HeartIcon, InfoFillIcon, InfoIcon, MinusIcon, OverflowIcon, PopUpIcon, RotateIcon, ShareIcon, SidebarIcon,
} from "./PhotosSymbols";
import { bisect, dateRangeText, photoRange } from "./photosViewModel.js";

const TIMELINES = [["years", "Years"], ["months", "Months"], ["all", "All Photos"]];
const TOOLBAR_HEIGHT = 51;
const DIVIDER = { type: "divider" };

function Tool({ label, Icon, pressed, ...props }) {
  return (
    <button type="button" className="photos-tool" aria-label={label} title={label} aria-pressed={pressed} {...props}>
      <Icon />
    </button>
  );
}

// The dates of the rows on screen. Only this text changes while the photos scroll.
function VisibleDates({ stage, putScroll, groups, layout }) {
  const [text, setText] = useState("");
  useLayoutEffect(() => {
    if (!stage) return undefined;
    // This runs before the effect in the parent that does the same, and the text must be right at once.
    putScroll();
    function read() {
      const cells = stage.querySelector("[data-rows]")?.children ?? [];
      const top = stage.scrollTop + TOOLBAR_HEIGHT;
      const bottom = stage.scrollTop + stage.clientHeight;
      let first = bisect(cells.length, index => cells[index].offsetTop + cells[index].offsetHeight > top);
      let last = bisect(cells.length, index => cells[index].offsetTop >= bottom) - 1;
      // A wide picture in a row can be out of sight while a tall one is not.
      const picture = index => cells[index].querySelector(".photos-card__picture");
      const isAbove = ({ offsetTop, offsetHeight }, index) => cells[index].offsetTop + offsetTop + offsetHeight <= top;
      while (first < last && picture(first) && isAbove(picture(first), first)) first++;
      while (last > first && picture(last) && cells[last].offsetTop + picture(last).offsetTop >= bottom) last--;
      const shown = last < first ? groups : groups.slice(first, last + 1);
      setText(photoRange(shown.flatMap(item => item.photos ?? item), dateRangeText) || "Undated");
    }
    // A picture takes its own size after it has loaded.
    let frame;
    function loaded() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    }
    read();
    stage.addEventListener("scroll", read, { passive: true });
    stage.addEventListener("load", loaded, true);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(read);
    observer?.observe(stage);
    return () => {
      cancelAnimationFrame(frame);
      stage.removeEventListener("scroll", read);
      stage.removeEventListener("load", loaded, true);
      observer?.disconnect();
    };
  }, [stage, putScroll, groups, layout]);
  return text;
}

// As a circle, it opens the field over the buttons beside it, and closes when it is left empty.
function Search({ circle, query, onSearch }) {
  const [opened, setOpened] = useState(false);
  const input = useRef(null);
  const button = useRef(null);
  const escaped = useRef(false);
  const field = !circle || opened || Boolean(query);
  useEffect(() => {
    if (opened) input.current?.focus();
    else if (escaped.current) button.current?.focus({ preventScroll: true });
    escaped.current = false;
  }, [opened]);
  return (
    <div className={`photos-search-place${circle ? " photos-search-place--circle" : ""}`}>
      {field ? (
        <label className="photos-search">
          <SearchIcon width="13.4" height="13.4" />
          <input ref={input} type="search" name="photo-search" autoComplete="off" placeholder="Search" aria-label="Search photos" value={query}
            onChange={event => onSearch(event.target.value)}
            onFocus={() => setOpened(true)}
            onBlur={() => setOpened(false)}
            onKeyDown={event => {
              if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              escaped.current = true;
              onSearch("");
              setOpened(false);
            }} />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => { onSearch(""); input.current.focus(); }}><ClearIcon /></button>
          )}
        </label>
      ) : (
        <button type="button" ref={button} className="photos-round" aria-label="Search" title="Search" onClick={() => setOpened(true)}><SearchIcon /></button>
      )}
    </div>
  );
}

// What does not fit goes into the » menu: the photo buttons first, then the size, then shape and filter.
export function toolbarLevel(room) {
  return [830, 657, 490, 400].filter(least => room < least).length;
}

export function PhotosToolbar({
  kind, title, subtitle, chosenText, level, wide, onDrag, onShowSidebar, sidebarButtonRef, onBack,
  stage, putScroll, groups, layout, timeline, onTimeline, zoom, square, onSquare, filter, formats, onFilter, moreItems,
  info, onInfo, hasPhotos, chosen, favorite, onShare, onFavorite, onRotate, canRotate, playing, canPlay, onPlay, query, onSearch, detail,
}) {
  const none = chosen.length === 0;
  const isTimeline = kind === "library" && timeline !== "all";
  const isGrid = kind === "grid" || (kind === "library" && !isTimeline);
  const small = level >= 2;

  const filterItems = [["", "All Items"], null, ["favorites", "Favorites"], ["photos", "Photos"], ["videos", "Videos"], null, ...formats.map(format => [format, format])]
    .map(entry => entry ? { label: entry[1], checked: filter === entry[0], action: () => onFilter(entry[0]) } : DIVIDER);
  const photoItems = [
    { label: info ? "Hide Info" : "Show Info", action: onInfo },
    { label: "Share", disabled: none, action: onShare },
    { label: favorite ? "Remove from Favorites" : "Add to Favorites", disabled: none, action: onFavorite },
    { label: "Rotate", disabled: !canRotate, action: onRotate },
  ];
  const zoomItems = zoom && [
    { label: zoom.smaller, disabled: !zoom.canShrink, action: zoom.shrink },
    { label: zoom.larger, disabled: !zoom.canGrow, action: zoom.grow },
  ];
  const overflowItems = () => [
    ...(level >= 3 && zoomItems ? [...zoomItems, DIVIDER] : []),
    ...(level >= 4 && isGrid ? [{ label: "Square thumbnails", checked: square, action: onSquare }, DIVIDER, ...filterItems, DIVIDER] : []),
    ...photoItems,
    ...(moreItems ? [DIVIDER] : []),
    ...(detail ? [{ label: playing ? "Stop Slideshow" : "Start Slideshow", disabled: !canPlay, action: onPlay }] : []),
    ...(moreItems ? moreItems() : []),
  ];

  const infoTool = <Tool label="Info" Icon={info ? InfoFillIcon : InfoIcon} pressed={info} onClick={onInfo} />;
  const shareTool = <Tool label="Share" Icon={ShareIcon} disabled={none} onClick={onShare} />;
  const favoriteTool = <Tool label="Favorite" Icon={favorite ? HeartFillIcon : HeartIcon} pressed={favorite} disabled={none} onClick={onFavorite} />;
  const rotateTool = <Tool label="Rotate" Icon={RotateIcon} disabled={!canRotate} onClick={onRotate} />;
  const slideshowTool = (
    <Tool label={playing ? "Stop slideshow" : "Start slideshow"} Icon={playing ? PauseIcon : PlayIcon} disabled={!canPlay} onClick={onPlay} />
  );
  const zoomTools = (
    <>
      <Tool label={zoom?.smaller} Icon={MinusIcon} disabled={!zoom?.canShrink} onClick={zoom?.shrink} />
      {detail && (
        <input className="photos-detail-zoom" type="range" min="1" max="4" step="0.01" aria-label="Photo zoom"
          aria-valuetext={`${Math.round(zoom.value * 100)}%`} value={zoom.value} disabled={zoom.locked}
          onKeyDown={event => {
            const step = { ArrowLeft: zoom.shrink, ArrowDown: zoom.shrink, ArrowRight: zoom.grow, ArrowUp: zoom.grow }[event.key];
            if (!step) return;
            event.preventDefault();
            step();
          }}
          onChange={event => zoom.set(event.target.valueAsNumber)} />
      )}
      <Tool label={zoom?.larger} Icon={PlusIcon} disabled={!zoom?.canGrow} onClick={zoom?.grow} />
    </>
  );
  const titles = (
    <div className="photos-titles">
      <h1 className="photos-title">{title}</h1>
      {kind !== "collections" && (
        <p className="photos-subtitle" aria-live={detail ? "polite" : undefined}>
          {kind === "library" && hasPhotos && !detail ? <VisibleDates stage={stage} putScroll={putScroll} groups={groups} layout={layout} /> : subtitle}
          {chosenText && ` · ${chosenText}`}
        </p>
      )}
    </div>
  );

  return (
    <div className={`photos-toolbar photos-toolbar--${detail ? "detail" : isTimeline ? "timeline" : kind}`} onPointerDown={onDrag}>
      <div className="photos-toolbar__start">
        {onShowSidebar && (
          <button type="button" ref={sidebarButtonRef} className="photos-round photos-show-sidebar" aria-label="Show Sidebar" title="Show Sidebar"
            onClick={onShowSidebar}><SidebarIcon /></button>
        )}
        {onBack && (
          <button type="button" className="photos-round photos-back" aria-label={detail ? "Back to grid" : "Back"} title="Back" onClick={onBack}><BackIcon /></button>
        )}
        {!detail && titles}
        {zoom && level < 3 && <div className={`photos-capsule ${detail ? "photos-detail-size" : "photos-zoom"}`} role="group" aria-label="Size">{zoomTools}</div>}
      </div>

      {detail && titles}
      {kind === "library" && !detail && (level < 1 ? (
        <div className="photos-capsule photos-segmented" role="group" aria-label="Photo timeline">
          {TIMELINES.map(([id, label]) => (
            <button type="button" key={id} className="photos-segment" aria-pressed={timeline === id} onClick={() => onTimeline(id)}><span>{label}</span></button>
          ))}
        </div>
      ) : (
        <MenuButton className="photos-capsule photos-pop-up" label="Photo timeline"
          items={() => TIMELINES.map(([id, label]) => ({ label, checked: timeline === id, action: () => onTimeline(id) }))}>
          {TIMELINES.find(([id]) => id === timeline)[1]}<PopUpIcon />
        </MenuButton>
      ))}

      <div className="photos-toolbar__end">
        {isGrid && !detail && level < 4 && (
          <div className="photos-capsule photos-view-tools">
            <Tool label="Square thumbnails" Icon={AspectIcon} pressed={square} disabled={!hasPhotos} onClick={onSquare} />
            <MenuButton className="photos-tool" label="Filter" title="Filter" data-on={filter ? "" : undefined} items={() => filterItems}><SortIcon /></MenuButton>
            {!small && <MenuButton className="photos-tool" label="More" title="More" items={moreItems} />}
          </div>
        )}
        {kind === "collections" && !detail && !small && <MenuButton className="photos-round" label="More" title="More" items={moreItems} />}
        {!small && (
          <div className="photos-capsule photos-photo-tools">
            {infoTool}
            {!isTimeline && <>
              {kind === "grid" && !detail && slideshowTool}
              {shareTool}
              {(isGrid || detail || kind === "people") && favoriteTool}
              {(isGrid || detail) && rotateTool}
              {detail && slideshowTool}
            </>}
          </div>
        )}
        {(small || detail) && (
          <MenuButton className="photos-round" label="More" title="More" items={small ? overflowItems : moreItems}>
            {detail ? <MoreIcon /> : <OverflowIcon />}
          </MenuButton>
        )}
        {!detail && <Search key="search" circle={small || (kind === "library" && !isTimeline && !wide)} query={query} onSearch={onSearch} />}
      </div>
    </div>
  );
}
