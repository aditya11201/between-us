import React, {
  useState,
  useEffect,
  useContext,
  useMemo,
  memo,
} from "react";
import { AppleIcon } from "@/ui";
import { WindowContext } from "@/windows";
import {
  FaPlay,
  FaPause,
  FaStepForward,
  FaStepBackward,
  FaRandom,
  FaSearch,
  FaVolumeUp,
  FaVolumeMute,
  FaPodcast,
  FaClock,
  FaUserFriends,
  FaCompactDisc,
  FaMusic,
  FaList,
} from "react-icons/fa";
import { MdOutlineRepeat, MdOutlineRepeatOne } from "react-icons/md";
import { ContextMenu } from "@/ui";
import { FiMinimize2, FiMaximize2, FiMoreHorizontal } from "react-icons/fi";
import { useAppCommands } from "@/core/appCommands";
import { PlayerSession, usePlayer } from "./MusicProvider";
export { useMusicPlayer } from "./MusicProvider";
import { MUSIC_CATALOG, TEMPLATE_SONGS } from "./musicCatalog.js";
import { GALLERY_AMBIENT_COMMAND } from "./galleryAmbientMusic";
import { MY_SWEETENERS_PLAYLIST } from "./mySweeteners.js";
import { VIT_U_PLAYLIST } from "./vitU.js";
import {
  PLAYLISTS_STORAGE_KEY,
  addSongToPlaylist,
  createPlaylist,
  deletePlaylist,
  filterMusicCatalog,
  getPlaylistSongs,
  isPlayable,
  getRecentlyAdded,
  groupAlbums,
  groupArtists,
  removeSongFromPlaylist,
  renamePlaylist,
  restorePlaylists,
  serializePlaylists,
} from "./musicModel.js";
import { matchesQuery } from "@/utils/search.js";

// ponytail: stored ids validate against the full library (6 playable + 84
// templates) so playlist entries and resume position survive for template
// songs once their audio lands.
const FULL_MUSIC_LIBRARY = [...MUSIC_CATALOG, ...TEMPLATE_SONGS];

function formatTime(sec) {
  if (!sec || Number.isNaN(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const CollectionCard = memo(function CollectionCard({ artwork, title, subtitle, label, onOpen, note }) {
  const [artworkFailed, setArtworkFailed] = useState(false);

  return (
    <article className="music-card">
      <button
        type="button"
        className="music-card-main"
        aria-label={`${label}: ${title}`}
        onClick={onOpen}
      >
        <div className="music-card-art">
          {artworkFailed || !artwork ? (
            <div className="music-card-art-fallback" aria-hidden="true">
              <FaCompactDisc />
            </div>
          ) : (
            <img
              src={artwork}
              alt={`${title} artwork`}
              onError={() => setArtworkFailed(true)}
              loading="lazy"
              draggable={false}
            />
          )}
        </div>
        <div className="music-card-meta">
          <strong>{title}</strong>
          <span>{subtitle}</span>
          {note && <span className="music-card-note">{note}</span>}
        </div>
      </button>
    </article>
  );
});

function MusicEmpty({ Icon, message, sub, capitalize = false }) {
  return (
    <div className="music-empty" role="status">
      <Icon className="music-empty-icon" />
      <p style={capitalize ? { textTransform: "capitalize" } : undefined}>{message}</p>
      {sub && <p className="music-empty-sub">{sub}</p>}
    </div>
  );
}

function TrackRow({ index, song, isActive, isPlaying, badge, onPlay, action }) {
  return (
    <div className={`music-track-row${isActive ? " music-track-row--active" : ""}`}>
      <span className="music-track-num" aria-hidden="true">{index + 1}</span>
      <button
        type="button"
        className="music-track-main"
        onClick={onPlay}
        aria-label={`${isPlaying ? "Pause" : "Play"} ${song.title} by ${song.artist}`}
      >
        <span className="music-track-title">
          {song.title}
          {song.explicit && <span className="music-track-explicit">E</span>}
        </span>
        <span className="music-track-artist">{song.artist}</span>
      </button>
      {badge && <span className="music-track-badge">{badge}</span>}
      <button
        type="button"
        className="music-track-play"
        onClick={onPlay}
        aria-label={`${isPlaying ? "Pause" : "Play"} ${song.title}`}
        aria-pressed={isPlaying}
      >
        {isPlaying ? <FaPause /> : <FaPlay />}
      </button>
      {action}
    </div>
  );
}

function SongTable({ songs, inQueue }) {
  const { activeId, playing, handleCardSelect, changeQueue } = usePlayer();
  const play = id => handleCardSelect(id, inQueue ? null : songs);
  const [menu, setMenu] = useState(null);
  function showMenu(event, song) {
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.focus();
    const rect = target.getBoundingClientRect();
    setMenu({ song, target, x: event.clientX || rect.left, y: event.clientY || rect.bottom });
  }
  const menuItems = React.useMemo(() => {
    if (!menu) return [];
    function apply(action) {
      changeQueue(action, menu.song);
      menu.target.focus();
    }
    return [
      { label: activeId === menu.song.id && playing ? "Pause" : "Play", action: () => {
        play(menu.song.id);
        menu.target.focus();
      } },
      { type: "divider" },
      { label: "Play Next", disabled: activeId === menu.song.id, action: () => apply("next") },
      { label: "Play Last", disabled: activeId === menu.song.id, action: () => apply("last") },
      ...(inQueue ? [{ label: "Remove from Queue", action: () => apply("remove") }] : []),
    ];
  }, [menu, activeId, inQueue, changeQueue, playing, handleCardSelect, songs]);
  const [selected, setSelected] = useState(null);
  const tabStop = songs.find(song => song.id === selected) ?? songs[0];
  function navigate(event, index, id) {
    if (event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat) play(id);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = index + (event.key === "ArrowDown" ? 1 : -1);
      event.currentTarget.parentElement.rows[next]?.focus();
    }
  }
  return (
    <>
    <table className="music-table" aria-label="Song list">
      <thead><tr><th>Song</th><th>Artist</th><th>Album</th><th aria-label="Actions" /></tr></thead>
      <tbody>
        {songs.map((song, index) => (
          <tr key={song.id} tabIndex={song === tabStop ? 0 : -1}
            aria-selected={song.id === selected}
            onClick={() => setSelected(song.id)} onFocus={() => setSelected(song.id)}
            onDoubleClick={() => play(song.id)}
            onContextMenu={event => showMenu(event, song)}
            onKeyDown={event => {
              if (event.target !== event.currentTarget) return;
              if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) showMenu(event, song);
              else navigate(event, index, song.id);
            }}>
            <td><button className="music-track-main" type="button" aria-label={`${playing && activeId === song.id ? "Pause" : "Play"} ${song.title} by ${song.artist}`}
              onDoubleClick={event => event.stopPropagation()} onClick={event => { if (event.detail < 2) play(song.id); }}>
              {song.artwork && <img src={song.artwork} alt="" />}{playing && activeId === song.id && <FaVolumeUp aria-label="Playing" />} {song.title}</button></td>
            <td>{song.artist}</td><td>{song.album}</td>
            <td><button className="music-ctrl-btn" aria-label={`More for ${song.title}`} aria-haspopup="menu"
              aria-expanded={menu?.song === song} onDoubleClick={event => event.stopPropagation()}
              onClick={event => showMenu(event, song)}><FiMoreHorizontal /></button></td>
          </tr>
        ))}
      </tbody>
    </table>
    {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={menuItems} />}
    </>
  );
}


export function MusicContent({ openApp, payload } = {}) {
  const player = usePlayer();
  if (player) return <MusicView />;
  return <PlayerSession openApp={openApp} payload={payload}><MusicView /></PlayerSession>;
}

function MusicView() {
  const { onClose, onMinimize, onZoom, onTitlePointerDown } = useContext(WindowContext);
  const {
    mini, layoutWindow, activeSong, activeId, effectivePlaying, audioRef, currentTime,
    duration, lyricLines, activeLyricIndex, volume, setVolume, isMuted, setIsMuted,
    repeat, cycleRepeat, playbackError, shuffle, toggleShuffle, mirrorId, playerStateRef,
    checkBonusCueRef, setCurrentTime, handleCardSelect, handlePlayPause, handleNext,
    handlePrevious, selectSongForPlayback, librarySongs, upcoming, changeQueue, canNext, quit,
  } = usePlayer();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSection, setActiveSection] = useState("songs");
  const [nowPlayingArtworkFailed, setNowPlayingArtworkFailed] = useState(false);
  const [selectedAlbumKey, setSelectedAlbumKey] = useState(null);
  const [selectedArtistKey, setSelectedArtistKey] = useState(null);
  const [playlists, setPlaylists] = useState(() => {
    if (typeof window === "undefined") return restorePlaylists(null, FULL_MUSIC_LIBRARY);
    try {
      return restorePlaylists(window.localStorage.getItem(PLAYLISTS_STORAGE_KEY), FULL_MUSIC_LIBRARY);
    } catch {
      return restorePlaylists(null, FULL_MUSIC_LIBRARY);
    }
  });
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [playlistError, setPlaylistError] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameError, setRenameError] = useState(null);
  const [addSongId, setAddSongId] = useState("");
  useEffect(() => {
    try {
      window.localStorage.setItem(PLAYLISTS_STORAGE_KEY, serializePlaylists(playlists));
    } catch {
      // Storage can be unavailable in private or restricted browsing contexts.
    }
  }, [playlists]);

  const filteredLibrary = useMemo(
    () => filterMusicCatalog(librarySongs, searchQuery),
    [librarySongs, searchQuery],
  );
  useEffect(() => {
    setNowPlayingArtworkFailed(false);
  }, [activeSong?.id]);


  function navigate(id) {
    if (mini) layoutWindow("music", null);
    setSelectedAlbumKey(null);
    setSelectedArtistKey(null);
    setSelectedPlaylistId(null);
    setActiveSection(id);
    setSearchQuery("");
  }
  useAppCommands("music", {
    "Find in Albums": activeSong && (() => {
      navigate("albums");
      setSearchQuery(activeSong.title);
    }),
    Songs: () => navigate("songs"),
    Albums: () => navigate("albums"),
    Artists: () => navigate("artists"),
    "Playing Next": () => navigate("queue"),
  });
  const RepeatIcon = repeat === "one" ? MdOutlineRepeatOne : MdOutlineRepeat;

  const renderMainContent = () => {
    switch (activeSection) {

      case "queue": {
        const visible = filterMusicCatalog(upcoming, searchQuery);
        return (
          <section className="music-library" aria-label="Playing Next">
            <header className="music-library-header">
              <h1>Playing Next</h1>
              {upcoming.length > 0 && <button className="music-see-all" onClick={() => changeQueue("clear")}>Clear Queue</button>}
            </header>
            {shuffle && <p>Shuffle is on</p>}
            {visible.length ? <SongTable songs={visible} inQueue /> :
              <MusicEmpty Icon={FaMusic} message={searchQuery ? "No songs match your search" : "No upcoming songs"} />}
          </section>
        );
      }
      case "songs": {
        const visible = searchQuery ? filteredLibrary : librarySongs;
        const playableContext = visible.filter(isPlayable);
        const unavailable = visible.filter(song => !isPlayable(song));
        return (
          <section className="music-library" aria-label="Songs">
            <header className="music-library-header">
              <h1>Songs</h1>
              <p>{playableContext.length} available</p>
            </header>
            {playableContext.length > 0 && <SongTable songs={playableContext} />}
            {unavailable.length > 0 && <details>
              <summary>Coming Soon ({unavailable.length})</summary>
              <div className="music-track-list">
                {unavailable.map((song, index) => <div key={song.id} className="music-track-row">
                  <span>{index + 1}</span><span>{song.title} · {song.artist}</span>
                </div>)}
              </div>
            </details>}
            {!visible.length && <MusicEmpty Icon={FaMusic} message="No songs match your search" />}
          </section>
        );
      }
      case "albums": {
        const visible = searchQuery ? filteredLibrary : librarySongs;
        const albums = groupAlbums(visible.filter(isPlayable));
        const selected = albums.find((album) => album.key === selectedAlbumKey);
        if (selected) {
          return (
            <section className="music-library" aria-label={selected.name}>
              <button type="button" className="music-detail-back" onClick={() => setSelectedAlbumKey(null)}>‹ Albums</button>
              <header className="music-detail-header">
                <h1>{selected.name}</h1>
                <p>{selected.artist} • {selected.count} songs</p>
                <button type="button" className="music-play-all-btn" onClick={() => selected.songs[0] && selectSongForPlayback(selected.songs[0], selected.songs)}>Play All</button>
              </header>
              <div className="music-track-list">
                {selected.songs.map((song, index) => (
                  <TrackRow key={song.id} index={index} song={song} isActive={song.id === activeId} isPlaying={song.id === activeId && effectivePlaying} onPlay={() => handleCardSelect(song.id, selected.songs)} />
                ))}
              </div>
            </section>
          );
        }
        return (
          <section className="music-library" aria-label="Albums">
            <header className="music-library-header">
              <h1>Albums</h1>
            </header>
            {albums.length ? (
              <div className="music-shelf music-shelf--grid" aria-label="Album list">
                {albums.map((album) => (
                  <CollectionCard key={album.key} artwork={album.artwork} title={album.name} subtitle={`${album.artist} • ${album.count} songs`} label="Album" onOpen={() => setSelectedAlbumKey(album.key)} />
                ))}
              </div>
            ) : (
              <MusicEmpty Icon={FaCompactDisc} message="No albums match your search" />
            )}
          </section>
        );
      }
      case "artists": {
        const visible = searchQuery ? filteredLibrary : librarySongs;
        const artists = groupArtists(visible.filter(isPlayable));
        const selected = artists.find((artist) => artist.key === selectedArtistKey);
        if (selected) {
          return (
            <section className="music-library" aria-label={selected.name}>
              <button type="button" className="music-detail-back" onClick={() => setSelectedArtistKey(null)}>‹ Artists</button>
              <header className="music-detail-header">
                <h1>{selected.name}</h1>
                <p>{selected.count} songs</p>
                <button type="button" className="music-play-all-btn" onClick={() => selected.songs[0] && selectSongForPlayback(selected.songs[0], selected.songs)}>Play All</button>
              </header>
              <div className="music-track-list">
                {selected.songs.map((song, index) => (
                  <TrackRow key={song.id} index={index} song={song} isActive={song.id === activeId} isPlaying={song.id === activeId && effectivePlaying} onPlay={() => handleCardSelect(song.id, selected.songs)} />
                ))}
              </div>
            </section>
          );
        }
        return (
          <section className="music-library" aria-label="Artists">
            <header className="music-library-header">
              <h1>Artists</h1>
            </header>
            {artists.length ? (
              <div className="music-shelf music-shelf--grid" aria-label="Artist list">
                {artists.map((artist) => (
                  <CollectionCard key={artist.key} artwork={artist.artwork} title={artist.name} subtitle={`${artist.count} songs`} label="Artist" onOpen={() => setSelectedArtistKey(artist.key)} />
                ))}
              </div>
            ) : (
              <MusicEmpty Icon={FaUserFriends} message="No artists match your search" />
            )}
          </section>
        );
      }
      case "recent": {
        const visible = getRecentlyAdded(filteredLibrary.filter(isPlayable));
        return (
          <section className="music-library" aria-label="Recently Added">
            <header className="music-library-header">
              <h1>Recently Added</h1>
            </header>
            {visible.length ? (
              <div className="music-track-list">
                {visible.map((song, index) => (
                  <TrackRow key={song.id} index={index} song={song} isActive={song.id === activeId} isPlaying={song.id === activeId && effectivePlaying} badge={song.addedAt} onPlay={() => handleCardSelect(song.id, visible)} />
                ))}
              </div>
            ) : (
              <MusicEmpty Icon={FaClock} message={searchQuery ? "No songs match your search" : "No recently added songs"} />
            )}
          </section>
        );
      }
      case "playlists": {
        // ponytail: built-ins render above user lists and stay locked — no
        // rename/delete/add/remove controls, same detail UI as before.
        const builtIns = [
          { playlist: { id: "its-about-you", title: "It's About You", description: "Every song saved in this library, in one place." }, songs: filteredLibrary.filter((song) => !song.collection), builtIn: true },
          ...[MY_SWEETENERS_PLAYLIST, VIT_U_PLAYLIST].map((meta) => {
            const tracks = filteredLibrary.filter((song) => song.collection === meta.title);
            return {
              playlist: { ...meta, name: meta.title, songIds: tracks.map((track) => track.id) },
              songs: tracks,
              builtIn: true,
            };
          }),
        ];
        const selectedEntry = builtIns.find(({ playlist }) => playlist.id === selectedPlaylistId) ?? null;
        const selected = selectedEntry?.playlist ?? playlists.find((playlist) => playlist.id === selectedPlaylistId);
        if (selectedEntry) {
          const { playlist, songs: entrySongs } = selectedEntry;
          const playableTracks = entrySongs.filter(isPlayable);
          return (
            <section className="music-library" aria-label={playlist.title}>
              <button type="button" className="music-detail-back" onClick={() => { setSelectedPlaylistId(null); setRenameError(null); }}>‹ Playlists</button>
              <div className="music-album">
                <div className="music-album-cover" aria-hidden="true">
                  <FaCompactDisc />
                </div>
                <div className="music-album-info">
                  <h2>{playlist.title}</h2>
                  <p>{playlist.description}</p>
                  <span>{`${entrySongs.length} songs`}</span>
                  {playableTracks.length === 0 && (
                    <span className="music-album-template-note">Audio coming soon — tracklist template only</span>
                  )}
                </div>
              </div>
              {playableTracks.length > 0 && (
                <button
                  type="button"
                  className="music-play-all-btn"
                  onClick={() => handleCardSelect(playableTracks[0].id, playableTracks)}
                >
                  Play All
                </button>
              )}
              {entrySongs.length ? (
                <ol className="music-album-tracks">
                  {entrySongs.map((track) => (
                    <li key={track.id} className={`music-album-row${isPlayable(track) ? "" : " music-album-row--template"}`}>
                      <button
                        type="button"
                        className="music-album-hit"
                        disabled={!isPlayable(track)}
                        onClick={() => handleCardSelect(track.id, playableTracks)}
                        aria-label={`${isPlayable(track) ? "Play" : "Coming soon"} ${track.title} by ${track.artist}`}
                      >
                        <span className="music-album-num">{entrySongs.indexOf(track) + 1}</span>
                        <span className="music-album-thumb" aria-hidden="true">
                          <FaCompactDisc />
                        </span>
                        <span className="music-album-meta">
                          <span className="music-album-title">
                            {track.title}
                            {track.explicit ? <span className="music-album-explicit">E</span> : null}
                            {!isPlayable(track) && <span className="music-album-soon">Soon</span>}
                          </span>
                          <span className="music-album-sub">{`${track.artist} • ${track.album}`}</span>
                        </span>
                        {track.duration && <span className="music-album-duration">{track.duration}</span>}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <MusicEmpty Icon={FaMusic} message="No songs match your search" />
              )}
            </section>
          );
        }
        if (selected) {
          const detailSongs = getPlaylistSongs(selected, librarySongs);
          const candidates = librarySongs.filter((song) => !selected.songIds.includes(song.id));
          return (
            <section className="music-library" aria-label={selected.name}>
              <button type="button" className="music-detail-back" onClick={() => { setSelectedPlaylistId(null); setRenameError(null); }}>‹ Playlists</button>
              <header className="music-detail-header">
                <h1>{selected.name}</h1>
                <p>{detailSongs.length} songs</p>
                <div className="music-playlist-form">
                  <input value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} aria-label="Playlist name" />
                  <button type="button" onClick={() => {
                    try {
                      setPlaylists(renamePlaylist(playlists, selected.id, renameDraft));
                      setRenameError(null);
                    } catch (error) {
                      setRenameError(error.message);
                    }
                  }}>Save</button>
                  <button type="button" onClick={() => {
                    if (window.confirm("Delete this playlist?")) {
                      setPlaylists(deletePlaylist(playlists, selected.id));
                      setSelectedPlaylistId(null);
                    }
                  }}>Delete</button>
                </div>
                {renameError && <p className="music-inline-error" role="alert">{renameError}</p>}
                {detailSongs[0] && <button type="button" className="music-play-all-btn" onClick={() => selectSongForPlayback(detailSongs[0], detailSongs)}>Play All</button>}
              </header>
              {detailSongs.length ? (
                <div className="music-track-list">
                  {detailSongs.map((song, index) => (
                    <TrackRow key={song.id} index={index} song={song} isActive={song.id === activeId} isPlaying={song.id === activeId && effectivePlaying} onPlay={() => handleCardSelect(song.id, detailSongs)} action={(<button type="button" className="music-track-remove" aria-label={`Remove ${song.title}`} onClick={() => setPlaylists(removeSongFromPlaylist(playlists, selected.id, song.id))}>✕</button>)} />
                  ))}
                </div>
              ) : (
                <MusicEmpty Icon={FaList} message="No songs in this playlist yet" />
              )}
              {candidates.length > 0 && (
                <div className="music-playlist-form">
                  <select value={addSongId} onChange={(event) => setAddSongId(event.target.value)} aria-label="Add songs">
                    <option value="">Add songs…</option>
                    {candidates.map((song) => (
                      <option key={song.id} value={song.id}>{song.title} — {song.artist}</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => {
                    if (!addSongId) return;
                    setPlaylists((current) => addSongToPlaylist(current, selected.id, addSongId, librarySongs));
                    setAddSongId("");
                  }}>Add</button>
                </div>
              )}
            </section>
          );
        }
        const query = searchQuery.trim();
        const visibleBuiltIns = builtIns.filter(({ playlist, songs }) => !query
          || matchesQuery(playlist.title, searchQuery)
          || songs.length > 0);
        const visiblePlaylists = playlists.flatMap((playlist) => {
          const all = getPlaylistSongs(playlist, librarySongs);
          if (!query) return [{ playlist, songs: all }];
          if (matchesQuery(playlist.name, searchQuery)) return [{ playlist, songs: all }];
          const matched = filterMusicCatalog(all, searchQuery);
          return matched.length ? [{ playlist, songs: matched }] : [];
        });
        return (
          <section className="music-library" aria-label="Playlists">
            <header className="music-library-header">
              <h1>Playlists</h1>
            </header>
            <div className="music-playlist-form">
              <input value={newPlaylistName} onChange={(event) => setNewPlaylistName(event.target.value)} placeholder="New playlist name" aria-label="New playlist name" />
              <button type="button" onClick={() => {
                try {
                  const { playlists: next } = createPlaylist(playlists, newPlaylistName);
                  setPlaylists(next);
                  setNewPlaylistName("");
                  setPlaylistError(null);
                } catch (error) {
                  setPlaylistError(error.message);
                }
              }}>New Playlist</button>
            </div>
            {playlistError && <p className="music-inline-error" role="alert">{playlistError}</p>}
            {visibleBuiltIns.length || visiblePlaylists.length ? (
              <div className="music-shelf music-shelf--grid" aria-label="Playlist list">
                {visibleBuiltIns.map(({ playlist, songs: entrySongs }) => {
                  const playableCount = entrySongs.filter(isPlayable).length;
                  const note = entrySongs.some((track) => track.collection)
                    ? (playableCount === 0 ? "Audio coming soon" : `${playableCount} playable`)
                    : undefined;
                  return (
                    <div key={playlist.id} className="music-playlist-card">
                      <CollectionCard artwork={entrySongs.find((track) => track.artwork)?.artwork ?? ""} title={playlist.title} subtitle={`${entrySongs.length} songs`} label="Playlist" note={note} onOpen={() => { setSelectedPlaylistId(playlist.id); setRenameError(null); }} />
                    </div>
                  );
                })}
                {visiblePlaylists.map(({ playlist, songs: playlistSongs }) => (
                  <div key={playlist.id} className="music-playlist-card">
                    <CollectionCard artwork={playlistSongs[0]?.artwork} title={playlist.name} subtitle={`${playlistSongs.length} songs`} label="Playlist" onOpen={() => { setSelectedPlaylistId(playlist.id); setRenameDraft(playlist.name); setRenameError(null); setAddSongId(""); }} />
                    <button type="button" className="music-playlist-delete" aria-label={`Delete ${playlist.name}`} onClick={() => { if (window.confirm("Delete this playlist?")) setPlaylists((current) => deletePlaylist(current, playlist.id)); }}>✕</button>
                  </div>
                ))}
              </div>
            ) : (
              <MusicEmpty Icon={FaList} message={searchQuery ? "No playlists match your search" : "No playlists yet"} />
            )}
          </section>
        );
      }

      case "radio":
        return (
          <MusicEmpty Icon={FaCompactDisc} message={activeSection} sub="This section will be available in future updates." capitalize />
        );
      default:
        return null;
    }
  };

  return (
    <div className={mini ? "music music-mini" : "music"}>
      {mini && (
        <div className="music-mini-info" onPointerDown={onTitlePointerDown}>
          {activeSong ? <img src={activeSong.artwork} alt="" draggable={false} /> : <FaMusic />}
          <div><strong>{activeSong?.title ?? "Music"}</strong><span>{playbackError || activeSong?.artist || "Not Playing"}</span></div>
        </div>
      )}

      <div
        className="music-header"
        onPointerDown={(event) => (
          !event.target.closest(".music-tl, .music-ctrl-btn, .music-volume-slider")
          && onTitlePointerDown?.(event)
        )}
      >
        <div className="music-traffic-lights">
          <button
            type="button"
            className="music-tl music-tl--close"
            onClick={() => { if (!layoutWindow) quit(); onClose(); }}
            aria-label="Close Music"
          />
          <button
            type="button"
            className="music-tl music-tl--minimize"
            onClick={onMinimize}
            aria-label="Minimize Music"
          />
          <button
            type="button"
            className="music-tl music-tl--zoom"
            onClick={onZoom}
            aria-label="Zoom Music"
          />
        </div>

        <span className="music-header-title">Music</span>
        <div className="music-toolbar-center">
          <button
            type="button"
            className={`music-ctrl-btn ${shuffle ? "music-ctrl-btn--active" : ""}`}
            onClick={toggleShuffle}
            title="Shuffle"
            aria-label="Shuffle"
            aria-pressed={shuffle}
          >
            <FaRandom />
          </button>
          <button
            type="button"
            className="music-ctrl-btn"
            disabled={!activeSong} onClick={handlePrevious}
            title="Previous"
            aria-label="Previous song"
          >
            <FaStepBackward />
          </button>
          <button
            type="button"
            className="music-ctrl-btn music-ctrl-btn--play"
            onClick={handlePlayPause}
            aria-label={effectivePlaying ? "Pause" : "Play"}
            aria-pressed={effectivePlaying}
          >
            {effectivePlaying ? <FaPause /> : <FaPlay />}
          </button>
          <button
            type="button"
            className="music-ctrl-btn"
            disabled={!canNext} onClick={handleNext}
            title="Next"
            aria-label="Next song"
          >
            <FaStepForward />
          </button>
          <button
            type="button"
            className={`music-ctrl-btn ${repeat !== "none" ? "music-ctrl-btn--active" : ""}`}
            onClick={cycleRepeat}
            title="Repeat"
            aria-label={`Repeat ${repeat}`}
            aria-pressed={repeat !== "none"}
          >
            <RepeatIcon />
          </button>
        </div>

        <div className="music-toolbar-right">
          {layoutWindow && <button type="button" className="music-ctrl-btn music-mini-toggle"
            aria-label={mini ? "Show Music" : "Open MiniPlayer"}
            title={mini ? "Show Music" : "Open MiniPlayer"}
            onClick={() => layoutWindow("music", mini ? null : "mini")}>
            {mini ? <FiMaximize2 /> : <FiMinimize2 />}
          </button>}
          <button
            type="button"
            className="music-ctrl-btn"
            onClick={() => {
              const next = !isMuted;
              setIsMuted(next);
              // ponytail: explicit mute gesture drives the ambient gain.
              if (mirrorId !== null && mirrorId === activeId) {
                window.dispatchEvent(
                  new CustomEvent(GALLERY_AMBIENT_COMMAND, {
                    detail: { action: "set-volume", volume: next ? 0 : volume },
                  }),
                );
              }
            }}
            title={isMuted ? "Unmute" : "Mute"}
            aria-label={isMuted ? "Unmute" : "Mute"}
            aria-pressed={isMuted}
          >
            {isMuted ? <FaVolumeMute /> : <FaVolumeUp />}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={isMuted ? 0 : volume}
            onChange={(event) => {
              const next = Number(event.target.value);
              setVolume(next);
              setIsMuted(false);
              // ponytail: explicit slider gesture drives the ambient gain.
              if (mirrorId !== null && mirrorId === activeId) {
                window.dispatchEvent(
                  new CustomEvent(GALLERY_AMBIENT_COMMAND, {
                    detail: { action: "set-volume", volume: next },
                  }),
                );
              }
            }}
            className="music-volume-slider"
            aria-label="Volume"
          />
        </div>
      </div>

      <div className="music-layout">
        <aside className="music-sidebar">
          <div className="music-sidebar-search">
            <FaSearch className="music-sidebar-search-icon" />
            <input
              type="search"
              placeholder="Search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="Search music"
            />
          </div>

          <div className="music-sidebar-section">
            <div className="music-sidebar-section-title">Library</div>
            {[
              { id: "queue", icon: <FaList />, label: "Playing Next" },
              { id: "songs", icon: <FaMusic />, label: "Songs" },
              { id: "albums", icon: <FaCompactDisc />, label: "Albums" },
              { id: "artists", icon: <FaUserFriends />, label: "Artists" },
              { id: "recent", icon: <FaClock />, label: "Recently Added" },
              { id: "playlists", icon: <FaList />, label: "Playlists" },
            ].map(({ id, icon, label }) => (
              <button
                type="button"
                key={id}
                className={`music-sidebar-item${activeSection === id ? " active" : ""}`}
                onClick={() => navigate(id)}
              >
                <span className="music-sidebar-icon">{icon}</span>
                <span className="music-sidebar-label">{label}</span>
              </button>
            ))}
          </div>

          <div className="music-sidebar-section">
            <div className="music-sidebar-section-title">Radio</div>
            <button
              type="button"
              className={`music-sidebar-item${activeSection === "radio" ? " active" : ""}`}
              onClick={() => { setActiveSection("radio"); setSelectedAlbumKey(null); setSelectedArtistKey(null); setSelectedPlaylistId(null); }}
            >
              <span className="music-sidebar-icon"><FaPodcast /></span>
              <span className="music-sidebar-label">Radio</span>
            </button>
          </div>
        </aside>

        <main className="music-main">
          {renderMainContent()}
        </main>
      </div>

      {!activeSong && <div className="music-player-idle" aria-hidden="true"><AppleIcon size={22} /></div>}
      {activeSong && (
        <div className="music-now-playing">
          <div className="music-now-playing-art">
            {nowPlayingArtworkFailed || !activeSong.artwork ? (
              <FaCompactDisc
                aria-hidden="true"
                className={`music-now-playing-disc${effectivePlaying ? " music-now-playing-disc--spin" : ""}`}
              />
            ) : (
              <img
                src={activeSong.artwork}
                alt={`${activeSong.title} artwork`}
                onError={() => setNowPlayingArtworkFailed(true)}
                draggable={false}
              />
            )}
          </div>
          <div className="music-now-playing-info">
            <span className="music-now-playing-title">{activeSong.title}</span>
            <span className="music-now-playing-artist">{activeSong.artist}</span>
            {lyricLines.length > 0 && (
              <div className="music-lyric-live" aria-live="polite">
                <span className="music-lyric-current">{lyricLines[activeLyricIndex]?.text ?? "♪"}</span>
                {lyricLines[activeLyricIndex + 1] && (
                  <span className="music-lyric-next">{lyricLines[activeLyricIndex + 1].text}</span>
                )}
              </div>
            )}
            {playbackError && (
              <span className="music-playback-error" role="status">{playbackError}</span>
            )}
          </div>
          <label className="music-progress">
            <span className="music-progress-time">{formatTime(currentTime)}</span>
            <input
              type="range"
              min="0"
              max={duration || 0}
              step="0.1"
              value={Math.min(currentTime, duration || 0)}
              onChange={(event) => {
                const nextTime = Number(event.target.value);
                if (audioRef.current) audioRef.current.currentTime = nextTime;
                playerStateRef.current = { ...playerStateRef.current, currentTime: nextTime };
                setCurrentTime(nextTime);
                checkBonusCueRef.current?.();
              }}
              aria-label="Song progress"
              disabled={!duration}
            />
            <span className="music-progress-time">{formatTime(duration)}</span>
          </label>
        </div>
      )}
    </div>
  );
}
