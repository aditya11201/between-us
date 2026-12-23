import { memo, useEffect, useRef } from "react";
import { Artwork, MenuButton } from "./MusicParts.jsx";
import { rowProps, useRows } from "./MusicLibrary.jsx";

const QueueRow = memo(function QueueRow({ song, selected, tabStop, on }) {
  return (
    <tr className="music-queue-row" aria-label={`${song.title} by ${song.artist}`} {...rowProps(song, selected, tabStop, on)}>
      <td><Artwork src={song.artwork} /></td>
      <td><strong>{song.title}</strong><span>{song.artist}</span></td>
      <td>
        <MenuButton className="music-more" label={`More for ${song.title}`} items={() => on.items(song)} tabIndex={tabStop ? 0 : -1} />
      </td>
    </tr>
  );
});

export const Queue = memo(function Queue({ songs, shuffle, actions, onDrag }) {
  const { selected, tabStop, menu, on } = useRows(songs, song => actions.play(song, null), song => actions.songItems(song, { inQueue: true }));
  return (
    <aside className="music-panel" aria-label="Playing Next" aria-description={shuffle ? "Shuffle is on" : undefined}>
      <header className="music-panel-header" onPointerDown={onDrag}>
        <h2 className="music-panel-title">Continue Playing</h2>
        <button type="button" className="music-panel-clear" disabled={!songs.length} onClick={actions.clearQueue}>Clear</button>
      </header>
      {songs.length > 0 ? (
        <div className="music-panel-scroll">
          <table className="music-queue" aria-label="Upcoming songs">
            <tbody>
              {songs.map(song => (
                <QueueRow key={song.id} song={song} selected={song.id === selected} tabStop={song.id === tabStop} on={on} />
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="music-panel-empty"><span>There’s no music in the queue.</span></p>}
      {menu}
    </aside>
  );
});

export const Lyrics = memo(function Lyrics({ lines, index, onSeek }) {
  const scroller = useRef(null);
  const placed = useRef(null);
  useEffect(() => {
    const view = scroller.current;
    if (!view) return;
    // The first position is there at once. After that the style sheet scrolls smoothly.
    view.style.scrollBehavior = placed.current === lines ? "" : "auto";
    placed.current = lines;
    view.scrollTop = index < 0 ? 0 : view.children[index].offsetTop - view.clientHeight / 3;
  }, [lines, index]);
  return (
    <aside className="music-panel" aria-label="Lyrics">
      {lines.length > 0 ? (
        <>
          <div className="music-panel-scroll music-lyrics" ref={scroller}>
            {lines.map((line, number) => (
              <button type="button" key={number} className="music-lyric-line" aria-current={number === index || undefined}
                // Browsers can round the position down, which would light the line before.
                onClick={() => onSeek(line.time + 0.01)}>
                {line.text}
              </button>
            ))}
          </div>
          <p className="music-lyric-live" aria-live="polite">{lines[index]?.text ?? "♪"}</p>
        </>
      ) : (
        <p className="music-panel-empty">
          <strong>No Lyrics Available</strong>
          <span>There aren’t any lyrics available for this song.</span>
        </p>
      )}
    </aside>
  );
});
