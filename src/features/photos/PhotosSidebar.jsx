import { memo, useState } from "react";
import { ForwardIcon } from "@/ui/icons.jsx";
import { MenuButton } from "@/ui/Menu.jsx";
import { PhotoMedia } from "./PhotoMedia";
import {
  ActivityIcon, HeartIcon, LibraryIcon, LockIcon, MapIcon, MoreCircleIcon, PeopleIcon, SavedIcon, ScreenshotIcon, ShareAlbumIcon, StackIcon,
  TrashIcon, VideoIcon,
} from "./PhotosSymbols";
import { newestPhoto } from "./photosViewModel.js";

export const PINNED = [
  { id: "favorites", label: "Favorites", Icon: HeartIcon },
  { id: "recently-saved", label: "Recently Saved", Icon: SavedIcon },
  { id: "map", label: "Map", Icon: MapIcon },
  { id: "videos", label: "Videos", Icon: VideoIcon },
  { id: "screenshots", label: "Screenshots", Icon: ScreenshotIcon },
  { id: "people", label: "People & Pets", Icon: PeopleIcon },
  { id: "recently-deleted", label: "Recently Deleted", Icon: TrashIcon, locked: true },
];
export const SHARED_ALBUMS = [
  { id: "shared:family", label: "Family", Icon: StackIcon },
  { id: "shared:trip-bali", label: "Trip to Bali", Icon: StackIcon },
];
export const MEDIA_TYPES = [
  { id: "media:videos", label: "Videos", Icon: VideoIcon },
  { id: "media:photos", label: "Photos", Icon: LibraryIcon },
];
export const ACTIVITY = { id: "activity", label: "Activity", Icon: ActivityIcon };
const SHARING = [{ id: "all-shared", label: "Shared Albums", Icon: ShareAlbumIcon }, ...SHARED_ALBUMS, ACTIVITY];

export const PhotosSidebar = memo(function PhotosSidebar({ view, albums, rotations, loading, onOpen, onRefresh }) {
  const [opened, setOpened] = useState({ albums: true });

  const row = ({ id, label, Icon, cover, locked }) => (
    <button type="button" key={id} className={`photos-sidebar__item${view === id ? " photos-sidebar__item--selected" : ""}`}
      aria-current={view === id ? "page" : undefined} title={label} onClick={() => onOpen(id)}>
      {cover
        ? <span className="photos-sidebar__cover"><PhotoMedia photo={cover} rotation={rotations.get(cover.id)} /></span>
        : <span className="photos-sidebar__nav-icon"><Icon /></span>}
      <span className="photos-sidebar__label">{label}</span>
      {locked && <LockIcon />}
    </button>
  );
  const group = (id, label, rows, menu) => {
    const open = opened[id];
    return (
      <section key={id} className="photos-sidebar__section" aria-label={label}>
        <div className="photos-sidebar__group">
          <button type="button" className="photos-sidebar__group-title" aria-current={view === `page:${id}` ? "page" : undefined}
            onClick={() => onOpen(`page:${id}`)}>{label}</button>
          {menu}
          {id !== "pinned" && rows.length > 0 && (
            <button type="button" className="photos-sidebar__toggle" aria-label={`${open ? "Close" : "Open"} ${label}`} aria-expanded={Boolean(open)}
              onClick={() => setOpened({ ...opened, [id]: !open })}><ForwardIcon width="6" height="9.8" /></button>
          )}
        </div>
        {(id === "pinned" || open) && rows.map(row)}
      </section>
    );
  };

  return (
    <aside className="photos-sidebar" aria-label="Photos sidebar">
      <nav className="photos-sidebar__scroll">
        {row({ id: "library", label: "Library", Icon: LibraryIcon })}
        {row({ id: "collections", label: "Collections", Icon: StackIcon })}
        {group("pinned", "Pinned", PINNED)}
        {group("albums", "Albums", [
          { id: "all-albums", label: "All Albums", Icon: StackIcon },
          ...albums.map(({ id, label, photos }) => ({ id, label, cover: newestPhoto(photos) })),
        ], onRefresh && (
          <MenuButton className="photos-sidebar__more" label="Album options"
            items={() => [{ label: "Refresh Drive Albums", disabled: loading, action: onRefresh }]}><MoreCircleIcon /></MenuButton>
        ))}
        {group("sharing", "Sharing", SHARING)}
        {group("media", "Media Types", MEDIA_TYPES)}
        {group("utilities", "Utilities", [])}
        {group("projects", "Projects", [])}
      </nav>
    </aside>
  );
});
