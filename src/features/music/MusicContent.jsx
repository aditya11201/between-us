import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { WindowContext } from "@/windows";
import { useAppCommands } from "@/core/appCommands";
import { matchesQuery } from "@/utils/search.js";
import { PlayerSession, usePlayer } from "./MusicProvider";
export { useMusicPlayer } from "./MusicProvider";
import { MUSIC_CATALOG, TEMPLATE_SONGS } from "./musicCatalog.js";
import { MY_SWEETENERS_PLAYLIST } from "./mySweeteners.js";
import { VIT_U_PLAYLIST } from "./vitU.js";
import { swapWindow } from "./windowSwap.js";
import { BackIcon, ClearIcon, PlusIcon, SearchIcon, SortIcon } from "@/ui/icons.jsx";
import { useStable } from "@/ui/Menu.jsx";
import { AlbumsIcon, CheckIcon, ClockIcon, GridIcon, MicrophoneIcon, NoteIcon, PlaylistIcon, RadioIcon } from "./MusicIcons.jsx";
import { MenuButton, MusicEmpty } from "./MusicParts.jsx";
import { Artists, Collection, Grid, SearchResults, SongTable } from "./MusicLibrary.jsx";
import { Lyrics, Queue } from "./MusicPanel.jsx";
import { MusicPlayer } from "./MusicPlayer.jsx";
import {
  PLAYLISTS_STORAGE_KEY,
  addSongToPlaylist,
  countSongs,
  createPlaylist,
  deletePlaylist,
  filterMusicCatalog,
  freePlaylistName,
  getPlaylistSongs,
  getRecentAlbums,
  groupAlbums,
  groupArtists,
  isPlayable,
  removeSongFromPlaylist,
  renamePlaylist,
  restorePlaylists,
  serializePlaylists,
  shuffleQueue,
  sortBy,
  sortSongs,
} from "./musicModel.js";

// Stored ids validate against the full library, so an entry for a song survives until its audio lands.
const FULL_MUSIC_LIBRARY = [...MUSIC_CATALOG, ...TEMPLATE_SONGS];
const WIDTH_WITH_PANEL = 1238;

const SECTIONS = {
  search: { label: "Search", Icon: SearchIcon, find: "Library" },
  radio: { label: "Radio", Icon: RadioIcon },
  recent: { label: "Recently Added", Icon: ClockIcon, find: "Find in Recently Added" },
  artists: { label: "Artists", Icon: MicrophoneIcon, find: "Find in Artists", sorts: ["Title"] },
  albums: { label: "Albums", Icon: AlbumsIcon, find: "Find in Albums", sorts: ["Title", "Artist"] },
  songs: { label: "Songs", Icon: NoteIcon, find: "Find in Songs", sorts: ["Album", "Artist", "Genre", "Time", "Title"] },
  playlists: { label: "All Playlists", Icon: GridIcon, find: "Find in All Playlists", sorts: ["Title"] },
};

function albumPage(album) {
  return {
    id: album.key, kind: "Album", title: album.name, subtitle: album.artist, artist: album.artist,
    artwork: album.artwork, songs: album.songs, meta: album.songs[0].genre,
  };
}

function playlistPage({ id, title, description, songs, locked }) {
  const playable = songs.filter(isPlayable).length;
  const count = countSongs(songs);
  const note = playable === songs.length ? undefined : playable ? `${playable} playable` : "Audio coming soon";
  return {
    id, kind: "Playlist", title, subtitle: count, description, locked, songs, note,
    artwork: songs.find(song => song.artwork)?.artwork, meta: note ? `${count} · ${note}` : count,
  };
}

function builtInPlaylists(library) {
  return [
    { id: "its-about-you", title: "It's About You", description: "Every song saved in this library, in one place.", songs: library.filter(song => !song.collection) },
    ...[MY_SWEETENERS_PLAYLIST, VIT_U_PLAYLIST].map(playlist => ({ ...playlist, songs: library.filter(song => song.collection === playlist.title) })),
  ].map(playlist => playlistPage({ ...playlist, locked: true }));
}

function readPlaylists() {
  try {
    return restorePlaylists(window.localStorage.getItem(PLAYLISTS_STORAGE_KEY), FULL_MUSIC_LIBRARY);
  } catch {
    return restorePlaylists(null, FULL_MUSIC_LIBRARY);
  }
}

export function MusicContent({ openApp, payload, onResize } = {}) {
  const player = usePlayer();
  if (player) return <MusicView onResize={onResize} />;
  return <PlayerSession openApp={openApp} payload={payload}><MusicView onResize={onResize} /></PlayerSession>;
}

function MusicView({ onResize }) {
  const { onClose, onMinimize, onZoom, onTitlePointerDown } = useContext(WindowContext);
  const {
    mini, layoutWindow, activeSong, activeId, effectivePlaying, audioRef, duration, lyricLines, activeLyricIndex,
    shuffle, playerStateRef, checkBonusCueRef, setCurrentTime, handleCardSelect, selectSongForPlayback,
    librarySongs, upcoming, changeQueue, quit,
  } = usePlayer();
  const [view, setView] = useState({ section: "songs" });
  const [query, setQuery] = useState("");
  const [sorts, setSorts] = useState({ songs: { key: "artist" }, albums: { key: "title" }, artists: { key: "title" }, playlists: { key: "title" } });
  const [panels, setPanels] = useState({ full: null, mini: null });
  const [playlists, setPlaylists] = useState(readPlaylists);
  const rootRef = useRef(null);
  const findRef = useRef(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(PLAYLISTS_STORAGE_KEY, serializePlaylists(playlists));
    } catch {
      // Storage can be unavailable in private or restricted browsing contexts.
    }
  }, [playlists]);

  // The button that switched the window is gone, so keep the keyboard inside the window.
  useLayoutEffect(() => {
    if (document.activeElement === document.body) rootRef.current.closest(".app-window")?.focus({ preventScroll: true });
  }, [mini]);

  const switchWindow = useStable(() => {
    swapWindow(rootRef.current.closest(".app-window"), () => layoutWindow("music", mini ? null : "mini"));
  });

  const layout = mini ? "mini" : "full";
  const panel = panels[layout];
  function showPanel(next) {
    setPanels({ ...panels, [layout]: next });
    if (mini) onResize?.({ miniPanel: Boolean(next) });
    else if (next) onResize?.(win => ({ width: Math.max(win.width, WIDTH_WITH_PANEL) }));
  }

  const go = useStable((next, nextQuery = "") => {
    if (mini) switchWindow();
    setView(next);
    setQuery(nextQuery);
  });
  const open = useStable(page => go({
    section: view.section, [page.kind === "Album" ? "album" : "playlist"]: page.id, back: { view, query },
  }));

  const albums = useMemo(() => groupAlbums(librarySongs.filter(isPlayable)).map(albumPage), [librarySongs]);
  const recentAlbums = useMemo(() => getRecentAlbums(librarySongs.filter(isPlayable)).map(albumPage), [librarySongs]);
  const artists = useMemo(() => groupArtists(librarySongs.filter(isPlayable)), [librarySongs]);
  const playlistPages = useMemo(() => [
    ...builtInPlaylists(librarySongs),
    ...playlists.map(playlist => playlistPage({ id: playlist.id, title: playlist.name, songs: getPlaylistSongs(playlist, librarySongs) })),
  ], [librarySongs, playlists]);

  const page = (view.album && albums.find(album => album.id === view.album))
    || (view.playlist && playlistPages.find(playlist => playlist.id === view.playlist))
    || null;
  const section = SECTIONS[view.section];
  const sort = sorts[view.section];

  // Only the open view is filtered and sorted. The text of a playlist's own name also finds it.
  const shown = useMemo(() => {
    const matching = items => query.trim()
      ? items.filter(item => filterMusicCatalog(item.songs, query).length || (item.kind === "Playlist" && matchesQuery(item.title, query)))
      : items;
    if (page) return filterMusicCatalog(page.songs, query);
    switch (view.section) {
      case "songs": return sortSongs(filterMusicCatalog(librarySongs, query), sort.key, sort.descending);
      case "recent": return matching(recentAlbums);
      case "albums": return sortBy(matching(albums), album => sort.key === "artist" ? album.artist : album.title, sort.descending);
      case "artists": return sortBy(matching(artists), artist => artist.name, sort.descending);
      case "playlists": return sortBy(matching(playlistPages), playlist => playlist.title, sort.descending);
      case "search": return query.trim() && { albums: matching(albums), playlists: matching(playlistPages.filter(item => matchesQuery(item.title, query))), songs: filterMusicCatalog(librarySongs, query) };
      default: return null;
    }
  }, [page, view.section, query, sort, librarySongs, recentAlbums, albums, artists, playlistPages]);

  // The player makes this list again on every time update.
  const upcomingIds = upcoming.map(song => song.id).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const queue = useMemo(() => upcoming, [upcomingIds]);

  useEffect(() => {
    if (view.section === "search" && !view.album && !view.playlist) findRef.current?.focus();
  }, [view]);

  const setSort = next => setSorts({ ...sorts, [view.section]: { ...sort, ...next } });
  const sortColumn = useStable(key => setSort({ key, descending: key === sort.key && !sort.descending }));

  const drag = useStable(event => {
    // React also sends presses from an open menu, which is outside the window.
    if (event.currentTarget.contains(event.target)) onTitlePointerDown?.(event);
  });
  const seek = useStable(time => {
    if (!duration) return;
    if (audioRef.current) audioRef.current.currentTime = time;
    playerStateRef.current = { ...playerStateRef.current, currentTime: time };
    setCurrentTime(time);
    checkBonusCueRef.current?.();
  });

  const play = useStable((song, list) => handleCardSelect(song.id, list));
  const editQueue = useStable(changeQueue);
  const clearQueue = useStable(() => changeQueue("clear"));
  const playAll = useStable((songs, mixed) => {
    const list = songs.filter(isPlayable);
    const order = mixed ? shuffleQueue(list) : list;
    if (order[0]) selectSongForPlayback(order[0], order);
  });
  const showArtist = useStable(artist => go({ section: "artists", artist }));
  // Choosing in the list of artists keeps its filter.
  const pickArtist = useStable(artist => setView({ section: "artists", artist }));
  const addItems = songs => playlists.length ? [{ type: "divider" }, ...playlists.map(playlist => ({
    label: `Add to ${playlist.name}`,
    disabled: songs.every(song => playlist.songIds.includes(song.id)),
    action: () => setPlaylists(current => songs.reduce((next, song) => addSongToPlaylist(next, playlist.id, song.id, librarySongs), current)),
  }))] : [];
  const songItems = useStable((song, { list = null, inQueue, playlist }) => {
    const blocked = !isPlayable(song);
    return [
      { label: activeId === song.id && effectivePlaying ? "Pause" : "Play", disabled: blocked, action: () => play(song, list) },
      { type: "divider" },
      { label: "Play Next", disabled: blocked || activeId === song.id, action: () => editQueue("next", song) },
      { label: "Play Last", disabled: blocked || activeId === song.id, action: () => editQueue("last", song) },
      ...(inQueue ? [{ label: "Remove from Queue", action: () => editQueue("remove", song) }] : []),
      ...addItems([song]),
      ...(playlist ? [{ type: "divider" }, { label: "Remove from Playlist", action: () => setPlaylists(current => removeSongFromPlaylist(current, playlist, song.id)) }] : []),
    ];
  });
  const groupItems = useStable(songs => {
    const list = songs.filter(isPlayable);
    return [
      { label: "Play", disabled: !list.length, action: () => playAll(list) },
      { label: "Shuffle", disabled: !list.length, action: () => playAll(list, true) },
      { type: "divider" },
      { label: "Play Next", disabled: !list.length, action: () => [...list].reverse().forEach(song => editQueue("next", song)) },
      { label: "Play Last", disabled: !list.length, action: () => list.forEach(song => editQueue("last", song)) },
      ...addItems(songs),
    ];
  });
  const actions = useMemo(() => ({ go, open, play, playAll, clearQueue, showArtist, songItems, groupItems }),
    [go, open, play, playAll, clearQueue, showArtist, songItems, groupItems]);

  const setRenaming = useStable(renaming => setView(current => ({ ...current, renaming })));
  const rename = useStable(name => setPlaylists(renamePlaylist(playlists, page.id, name)));
  function newPlaylist() {
    const { playlists: next, playlist } = createPlaylist(playlists, freePlaylistName(playlists));
    setPlaylists(next);
    go({ section: "playlists", playlist: playlist.id, renaming: true, back: { view, query } });
  }
  function removePlaylist() {
    if (!window.confirm("Delete this playlist?")) return;
    setPlaylists(deletePlaylist(playlists, page.id));
    go({ section: "playlists" });
  }

  const showAlbum = () => go({ section: "albums", album: albums.find(album => album.songs.includes(activeSong))?.id });
  const switchItem = layoutWindow ? [{ label: mini ? "Switch from MiniPlayer" : "Switch to MiniPlayer", action: switchWindow }] : [];
  function moreItems() {
    const places = [
      { label: "Show Album in Library", disabled: !activeSong, action: showAlbum },
      { label: "Show Artist in Library", disabled: !activeSong, action: () => showArtist(activeSong.artist) },
    ];
    const add = activeSong ? addItems([activeSong]) : [];
    if (mini) return [...switchItem, { type: "divider" }, ...places, ...add];
    return [
      ...add.slice(1), ...add.slice(0, 1),
      { label: "Go to Current Song", action: () => go({ section: "songs", reveal: activeId }) }, ...places,
      ...(switchItem.length ? [{ type: "divider" }, ...switchItem] : []),
    ];
  }

  useAppCommands("music", {
    "Find in Albums": activeSong && (() => go({ section: "albums" }, activeSong.title)),
    Songs: () => go({ section: "songs" }),
    Albums: () => go({ section: "albums" }),
    Artists: () => go({ section: "artists" }),
    "Playing Next": () => showPanel("queue"),
    [mini ? "Switch from MiniPlayer" : "Switch to MiniPlayer"]: layoutWindow && switchWindow,
  });

  const now = { activeId, playing: effectivePlaying, actions };
  function renderMain() {
    if (page) {
      return <Collection key={page.id} page={page} songs={shown} query={query.trim()} editing={Boolean(view.renaming)} onEdit={setRenaming} onRename={rename} {...now} />;
    }
    if (view.section === "radio") {
      return <MusicEmpty Icon={RadioIcon} message="Radio">This section will be available in future updates.</MusicEmpty>;
    }
    if (view.section === "search") {
      return shown ? <SearchResults query={query.trim()} {...shown} {...now} /> : <MusicEmpty Icon={SearchIcon} message="Searching Your Library" />;
    }
    if (!shown.length) return <MusicEmpty message={`No Results for “${query.trim()}”`} />;
    if (view.section === "artists") {
      return <Artists artists={shown} selected={view.artist} onSelect={pickArtist} {...now} />;
    }
    return (
      <section className={`music-library music-library--${view.section}`} aria-label={section.label}>
        {view.section === "songs"
          ? <SongTable songs={shown} sort={sort} onSort={sortColumn} view={view} {...now} />
          : <Grid label={`${section.label} list`} items={shown} actions={actions} />}
      </section>
    );
  }

  const sidebarRow = (key, label, Icon, active, target) => (
    <button type="button" key={key} className={`music-sidebar-item${active ? " active" : ""}`} aria-current={active ? "page" : undefined}
      title={label} onClick={() => go(target)}>
      <span className="music-sidebar-icon"><Icon /></span>
      <span className="music-sidebar-label">{label}</span>
    </button>
  );
  const sectionRows = ids => ids.map(id => (
    sidebarRow(id, SECTIONS[id].label, SECTIONS[id].Icon, view.section === id && !(id === "playlists" && page), { section: id })
  ));
  const find = page ? `Find in ${page.kind}` : section.find;

  return (
    <div ref={rootRef} className={`music${mini ? " music-mini" : ""}${panel ? " music--panel" : ""}`}>
      {mini && activeSong?.artwork && <img className="music-mini-backdrop" src={activeSong.artwork} alt="" draggable={false} />}
      <div className="music-traffic-lights">
        <button type="button" className="music-tl music-tl--close" onClick={() => { if (!layoutWindow) quit(); onClose(); }} aria-label="Close Music" />
        <button type="button" className="music-tl music-tl--minimize" onClick={onMinimize} aria-label="Minimize Music" />
        <button type="button" className="music-tl music-tl--zoom" onClick={mini ? switchWindow : onZoom} aria-label="Zoom Music" />
      </div>

      <nav className="music-sidebar" aria-label="Music">
        <div className="music-sidebar-drag" onPointerDown={drag} />
        <div className="music-sidebar-rows">
          {sectionRows(["search", "radio"])}
          <div className="music-sidebar-section-title">Library</div>
          {sectionRows(["recent", "artists", "albums", "songs"])}
          <div className="music-sidebar-section-title">Playlists</div>
          {sectionRows(["playlists"])}
          {playlistPages.map(({ id, title }) => sidebarRow(id, title, PlaylistIcon, view.section === "playlists" && page?.id === id, { section: "playlists", playlist: id }))}
        </div>
      </nav>

      <div className="music-content">
        <div className={`music-toolbar${view.section === "search" && !page ? " music-toolbar--search" : ""}`} onPointerDown={drag}>
          {page ? (
            <button type="button" className="music-toolbar-back music-round" aria-label="Back" title="Back"
              onClick={() => { const { view: last = { section: view.section }, query: text } = view.back ?? {}; go(last, text); }}>
              <BackIcon />
            </button>
          ) : !["search", "radio"].includes(view.section) && <h1 className="music-toolbar-title">{section.label}</h1>}
          {!page && view.section === "playlists" && (
            <button type="button" className="music-round" aria-label="New Playlist" title="New Playlist" onClick={newPlaylist}><PlusIcon /></button>
          )}
          {!page && section.sorts && (
            <MenuButton className="music-round" label="Sort Options" title="Sort Options" items={() => [
              ...section.sorts.map(label => ({ label, checked: sort.key === label.toLowerCase(), action: () => setSort({ key: label.toLowerCase() }) })),
              { type: "divider" },
              { label: "Ascending", checked: !sort.descending, action: () => setSort({ descending: false }) },
              { label: "Descending", checked: Boolean(sort.descending), action: () => setSort({ descending: true }) },
            ]}><SortIcon /></MenuButton>
          )}
          {page && (
            <div className="music-page-actions music-round">
              {page.kind === "Album" && <CheckIcon />}
              <MenuButton label={`More for this ${page.kind.toLowerCase()}`} items={() => [
                ...(page.kind === "Album" || page.locked ? [] : [
                  { label: "Rename", action: () => setRenaming(true) },
                  { label: "Delete", action: removePlaylist },
                  { type: "divider" },
                ]),
                ...groupItems(page.songs),
              ]} />
            </div>
          )}
          {find && (
            <label className="music-find">
              <SearchIcon width="14" height="14" />
              <input ref={findRef} type="search" placeholder={find} value={query} onChange={event => setQuery(event.target.value)} aria-label="Search music" />
              {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); findRef.current.focus(); }}><ClearIcon /></button>}
            </label>
          )}
        </div>
        <main className="music-main">{renderMain()}</main>
      </div>

      <MusicPlayer mini={mini} panel={panel} onPanel={next => showPanel(panel === next ? null : next)} onSwitch={layoutWindow && switchWindow}
        onDrag={drag} onSeek={seek} moreItems={moreItems} />
      {panel === "queue" && <Queue songs={queue} shuffle={shuffle} actions={actions} onDrag={drag} />}
      {panel === "lyrics" && <Lyrics lines={lyricLines} index={activeLyricIndex} onSeek={seek} />}
    </div>
  );
}
