import { memo, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ForwardIcon, MoreIcon, PlayIcon } from "@/ui/icons.jsx";
import { useStable } from "@/ui/Menu.jsx";
import { MicrophoneIcon, ShuffleIcon, SortedIcon, SpeakerIcon } from "./MusicIcons.jsx";
import { Artwork, MenuButton, MusicEmpty, useMenu } from "./MusicParts.jsx";
import { describeSongs, groupAlbums, isPlayable } from "./musicModel.js";

const COLUMNS = ["title", "time", "artist", "album", "genre"];
const SEARCH_SONGS = 12;
const FIRST_ROWS = 24;

const stop = event => event.stopPropagation();

// One tab stop, arrow keys, Enter and a context menu for each table of songs.
export function useRows(songs, play, items) {
  const [selected, setSelected] = useState(null);
  const [menu, openMenu] = useMenu();
  const playRow = useStable(play);
  const rowItems = useStable(items);
  const on = useMemo(() => ({
    select: setSelected, play: playRow, items: rowItems,
    menu: (event, song) => openMenu(event, rowItems(song)),
  }), [playRow, rowItems, openMenu]);
  const tabStop = songs.some(song => song.id === selected) ? selected : songs[0]?.id;
  return { selected, tabStop, menu, on };
}

export function rowProps(song, selected, tabStop, on) {
  return {
    tabIndex: tabStop ? 0 : -1,
    "aria-selected": selected,
    onClick: () => on.select(song.id),
    onFocus: () => on.select(song.id),
    onDoubleClick: () => on.play(song),
    onContextMenu: event => on.menu(event, song),
    onKeyDown(event) {
      const { key, currentTarget: row } = event;
      if (event.target !== row || event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
      if (key === "ContextMenu" || (event.shiftKey && key === "F10")) on.menu(event, song);
      else if (key === "Enter" || key === " ") {
        event.preventDefault();
        if (!event.repeat) on.play(song);
      } else if (key === "ArrowDown" || key === "ArrowUp") {
        event.preventDefault();
        (key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling)?.focus();
      }
    },
  };
}

const Explicit = () => <span className="music-explicit" role="img" aria-label="Explicit">E</span>;

function SongTitle({ song, playing, onPlay, ...props }) {
  const title = <span className="music-track-title">{song.title}{song.explicit && <Explicit />}</span>;
  if (!isPlayable(song)) return <span className="music-track-main">{title}</span>;
  return (
    <button type="button" className="music-track-main" aria-label={`${playing ? "Pause" : "Play"} ${song.title} by ${song.artist}`}
      onDoubleClick={stop} onClick={event => { if (event.detail < 2) onPlay(song); }} {...props}>
      {title}
    </button>
  );
}

function CurrentSong({ playing }) {
  return <SpeakerIcon plain level={playing ? 2 : 0} role="img" aria-hidden={undefined} aria-label={playing ? "Playing" : "Paused"} />;
}

const unavailable = song => !isPlayable(song) && { "aria-disabled": true, title: "Audio coming soon" };

const SongRow = memo(function SongRow({ song, current, playing, selected, tabStop, on }) {
  const tabIndex = tabStop ? 0 : -1;
  return (
    <tr className={current ? "music-row--current" : undefined} {...rowProps(song, selected, tabStop, on)} {...unavailable(song)}>
      <td className="music-col-status">{current && <CurrentSong playing={playing} />}</td>
      <td className="music-col-title">
        {/* Most rows have no audio, so they get plain text instead of the button and its wrappers. */}
        {isPlayable(song) ? <SongTitle song={song} playing={playing} onPlay={on.play} tabIndex={tabIndex} /> : <>{song.title}{song.explicit && <Explicit />}</>}
        <button type="button" className="music-more" aria-label={`More for ${song.title}`} aria-haspopup="menu" tabIndex={tabIndex}
          onDoubleClick={stop} onClick={event => on.menu(event, song)}><MoreIcon /></button>
      </td>
      <td className="music-col-time">{song.duration}</td>
      <td className="music-col-artist">{song.artist}</td>
      <td className="music-col-album">{song.album}</td>
      <td className="music-col-genre">{song.genre}</td>
      <td aria-hidden="true" />
    </tr>
  );
});

export const SongTable = memo(function SongTable({ songs, activeId, playing, sort, onSort, view, actions }) {
  const { selected, tabStop, menu, on } = useRows(songs, song => actions.play(song, songs), song => actions.songItems(song, { list: songs }));
  const body = useRef(null);
  // The view appears with the rows that fit in its first window size. The others follow right after it.
  const [complete, setComplete] = useState(Boolean(view.reveal));
  useEffect(() => {
    // Without the frame, React adds them before the first rows are painted.
    const frame = requestAnimationFrame(() => startTransition(() => setComplete(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
  const rows = complete ? songs : songs.slice(0, FIRST_ROWS);
  useLayoutEffect(() => {
    const row = view.reveal && body.current.children[songs.findIndex(song => song.id === view.reveal)];
    if (!row) return;
    const scroller = row.closest(".music-library");
    row.focus({ preventScroll: true });
    scroller.scrollTop += row.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  return (
    <>
      <table className="music-table" aria-label="Song list">
        <thead>
          <tr>
            <th scope="col" className="music-col-status" aria-label="Status" />
            {COLUMNS.map(key => (
              <th key={key} scope="col" className={`music-col-${key}`}
                aria-sort={sort.key === key ? (sort.descending ? "descending" : "ascending") : undefined}>
                <button type="button" onClick={() => onSort(key)}>
                  <span>{key[0].toUpperCase() + key.slice(1)}</span>
                  {sort.key === key && <SortedIcon />}
                </button>
              </th>
            ))}
            <th aria-hidden="true" />
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.map(song => (
            <SongRow key={song.id} song={song} on={on} current={song.id === activeId} playing={playing && song.id === activeId}
              selected={song.id === selected} tabStop={song.id === tabStop} />
          ))}
        </tbody>
      </table>
      {menu}
    </>
  );
});

const Card = memo(function Card({ item, onOpen, onPlay }) {
  return (
    <article className="music-card">
      <button type="button" className="music-card-main" aria-label={`${item.kind}: ${item.title}`} onClick={() => onOpen(item)}>
        <Artwork className="music-card-art" src={item.artwork} />
        <span className="music-card-title">{item.title}</span>
        <span className="music-card-subtitle">{item.subtitle}</span>
        {item.note && <span className="music-card-subtitle">{item.note}</span>}
      </button>
      {item.songs.some(isPlayable) && (
        <div className="music-card-corner">
          <button type="button" className="music-card-play" aria-label={`Play ${item.title}`} onClick={() => onPlay(item.songs)}><PlayIcon /></button>
        </div>
      )}
    </article>
  );
});

export const Grid = memo(function Grid({ label, items, actions }) {
  return (
    <div className="music-grid" aria-label={label} role="group">
      {items.map(item => <Card key={item.id} item={item} onOpen={actions.open} onPlay={actions.playAll} />)}
    </div>
  );
});

const TrackRow = memo(function TrackRow({ className, song, number, artist, current, playing, onPlay, items }) {
  const [menu, openMenu] = useMenu();
  return (
    <li className={className} onDoubleClick={() => onPlay(song)} onContextMenu={event => openMenu(event, items(song))} {...unavailable(song)}>
      <span className="music-track-number">{current ? <CurrentSong playing={playing} /> : number}</span>
      <SongTitle song={song} playing={playing} onPlay={onPlay} />
      {artist && <span className="music-track-artist">{song.artist}</span>}
      <span className="music-track-time">{song.duration}</span>
      <MenuButton label={`More for ${song.title}`} items={() => items(song)} />
      {menu}
    </li>
  );
});

function PageTitle({ page, editing, onEdit, onRename }) {
  const [error, setError] = useState(null);
  const button = useRef(null);
  const wasEditing = useRef(editing);
  useLayoutEffect(() => {
    if (wasEditing.current && !editing && document.activeElement === document.body) button.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function finish() {
    setError(null);
    onEdit(false);
  }
  function save({ value }) {
    if (value.trim() === page.title) return finish();
    try {
      onRename(value);
      finish();
    } catch (problem) {
      setError(problem.message);
    }
  }
  if (!editing) {
    return (
      <h1 className="music-detail-title">
        {page.locked ? page.title : <button type="button" ref={button} title="Rename" onClick={() => onEdit(true)}>{page.title}</button>}
      </h1>
    );
  }
  return (
    <>
      <input className="music-detail-title" aria-label="Playlist name" defaultValue={page.title} autoFocus
        aria-invalid={Boolean(error)} onFocus={event => event.target.select()} onBlur={event => save(event.target)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            // Otherwise the same key press activates the title button that gets the focus.
            event.preventDefault();
            save(event.currentTarget);
          }
          if (event.key === "Escape") {
            // Losing focus saves, so put the old name back first.
            event.currentTarget.value = page.title;
            finish();
          }
        }} />
      {error && <p className="music-inline-error" role="alert">{error}</p>}
    </>
  );
}

// An album and a playlist look the same.
export const Collection = memo(function Collection({ page, songs, query, activeId, playing, editing, onEdit, onRename, actions }) {
  const play = useStable(song => actions.play(song, songs));
  const items = useStable(song => actions.songItems(song, { list: songs, playlist: page.kind === "Playlist" && !page.locked ? page.id : null }));
  const empty = !page.songs.some(isPlayable);
  return (
    <section className="music-library music-detail" aria-label={page.title}>
      <header className="music-detail-header">
        <Artwork className="music-detail-art" src={page.artwork} />
        <div className="music-detail-info">
          <div className="music-detail-text">
            <PageTitle page={page} editing={editing} onEdit={onEdit} onRename={onRename} />
            {page.artist && <button type="button" className="music-detail-artist" onClick={() => actions.showArtist(page.artist)}>{page.artist}</button>}
            {page.description && <p className="music-detail-description">{page.description}</p>}
            <p className="music-detail-meta">{page.meta}</p>
          </div>
          <div className="music-detail-actions">
            <button type="button" className="music-detail-play" disabled={empty} onClick={() => actions.playAll(page.songs)}><PlayIcon />Play</button>
            <button type="button" className="music-detail-shuffle" disabled={empty} onClick={() => actions.playAll(page.songs, true)}><ShuffleIcon />Shuffle</button>
          </div>
        </div>
      </header>
      {songs.length > 0 ? (
        <ol className="music-tracks">
          {songs.map(song => (
            <TrackRow key={song.id} className="music-track-row" song={song} number={page.songs.indexOf(song) + 1} artist={song.artist !== page.artist}
              current={song.id === activeId} playing={playing && song.id === activeId} onPlay={play} items={items} />
          ))}
        </ol>
      ) : <p className="music-detail-empty" role="status">{query ? `No Results for “${query}”` : "No songs in this playlist yet"}</p>}
      {songs.length > 0 && <p className="music-detail-footer">{describeSongs(page.songs)}</p>}
    </section>
  );
});

function ArtistAlbum({ album, activeId, playing, actions }) {
  const play = useStable(song => actions.play(song, album.songs));
  const items = useStable(song => actions.songItems(song, { list: album.songs }));
  return (
    <section className="music-artist-album" aria-label={album.name}>
      <Artwork className="music-artist-album-art" src={album.artwork} />
      <header>
        <h3 className="music-artist-album-title">{album.name}</h3>
        <MenuButton className="music-circle" label={`More for ${album.name}`} items={() => actions.groupItems(album.songs)} />
      </header>
      <ol>
        {album.songs.map(song => (
          <TrackRow key={song.id} className="music-artist-track" song={song} current={song.id === activeId}
            playing={playing && song.id === activeId} onPlay={play} items={items} />
        ))}
      </ol>
    </section>
  );
}

export const ALL_ARTISTS = "*";

export const Artists = memo(function Artists({ artists, selected, onSelect, activeId, playing, actions }) {
  const shown = selected === ALL_ARTISTS ? artists : artists.filter(artist => artist.key === selected);
  const row = (key, name, picture) => (
    <li key={key}>
      <button type="button" className="music-artist-row" aria-current={key === selected || undefined}
        // Safari does not focus a button that was clicked, and the focus colours the row.
        onClick={event => { event.currentTarget.focus(); onSelect(key); }}>
        {picture}
        <span className="music-artist-name">{name}</span>
      </button>
    </li>
  );
  return (
    <section className="music-artists" aria-label="Artists">
      <ul className="music-artist-list">
        {row(ALL_ARTISTS, "All Artists", <span className="music-artist-all"><MicrophoneIcon /></span>)}
        {artists.map(artist => row(artist.key, artist.name, <Artwork className="music-artist-picture" src={artist.artwork} />))}
      </ul>
      {shown.length > 0 ? (
        <div className="music-artist-page">
          {shown.map(artist => (
            <section key={artist.key} aria-label={artist.name}>
              <header className="music-artist-header">
                <h2 className="music-artist-heading">{artist.name}</h2>
                <button type="button" className="music-circle music-artist-play" aria-label={`Play ${artist.name}`} onClick={() => actions.playAll(artist.songs)}><PlayIcon /></button>
                <button type="button" className="music-circle music-artist-shuffle" aria-label={`Shuffle ${artist.name}`} onClick={() => actions.playAll(artist.songs, true)}><ShuffleIcon /></button>
                <MenuButton className="music-circle" label={`More for ${artist.name}`} items={() => actions.groupItems(artist.songs)} />
              </header>
              {groupAlbums(artist.songs).map(album => (
                <ArtistAlbum key={album.key} album={album} activeId={activeId} playing={playing} actions={actions} />
              ))}
            </section>
          ))}
        </div>
      ) : <div className="music-artist-pane"><p className="music-artist-empty">Select an Artist</p></div>}
    </section>
  );
});

const FoundSong = memo(function FoundSong({ song, playing, onPlay, items }) {
  const [menu, openMenu] = useMenu();
  return (
    <li className="music-search-song" onDoubleClick={() => onPlay(song)} onContextMenu={event => openMenu(event, items(song))} {...unavailable(song)}>
      <Artwork src={song.artwork} />
      <div>
        <SongTitle song={song} playing={playing} onPlay={onPlay} />
        <span className="music-track-artist">{song.artist}</span>
      </div>
      <MenuButton className="music-more" label={`More for ${song.title}`} items={() => items(song)} />
      {menu}
    </li>
  );
});

export const SearchResults = memo(function SearchResults({ query, albums, playlists, songs, activeId, playing, actions }) {
  const play = useStable(song => actions.play(song, songs));
  const items = useStable(song => actions.songItems(song, { list: songs }));
  const title = (section, label) => (
    <h2 className="music-search-title">
      <button type="button" onClick={() => actions.go({ section }, query)}>{label} <ForwardIcon /></button>
    </h2>
  );
  if (!albums.length && !playlists.length && !songs.length) return <MusicEmpty message={`No Results for “${query}”`} />;
  return (
    <section className="music-library music-search" aria-label="Search results">
      {albums.length > 0 && <>{title("albums", "Albums")}<Grid label="Albums" items={albums} actions={actions} /></>}
      {songs.length > 0 && (
        <>
          {title("songs", "Songs")}
          <ul className="music-search-songs">
            {songs.slice(0, SEARCH_SONGS).map(song => (
              <FoundSong key={song.id} song={song} playing={playing && song.id === activeId} onPlay={play} items={items} />
            ))}
          </ul>
        </>
      )}
      {playlists.length > 0 && <>{title("playlists", "Playlists")}<Grid label="Playlists" items={playlists} actions={actions} /></>}
    </section>
  );
});
