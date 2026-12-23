import { useState } from "react";
import { AppleIcon } from "@/ui";
import { PauseIcon, PlayIcon } from "@/ui/icons.jsx";
import { usePlayer } from "./MusicProvider";
import { GALLERY_AMBIENT_COMMAND } from "./galleryAmbientMusic";
import {
  LyricsIcon, NextIcon, PreviousIcon, QueueIcon, RepeatIcon, RepeatOneIcon, ShrinkIcon, ShuffleIcon, SpeakerIcon,
} from "./MusicIcons.jsx";
import { Artwork, MenuButton } from "./MusicParts.jsx";

function formatTime(sec) {
  if (!sec || Number.isNaN(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function Transport() {
  const {
    activeSong, effectivePlaying, shuffle, toggleShuffle, repeat, cycleRepeat, canNext, handlePlayPause, handleNext, handlePrevious,
  } = usePlayer();
  return (
    <div className="music-transport">
      <button type="button" className="music-mode" onClick={toggleShuffle} title="Shuffle" aria-label="Shuffle" aria-pressed={shuffle}>
        <ShuffleIcon />
      </button>
      <button type="button" disabled={!activeSong} onClick={handlePrevious} title="Previous" aria-label="Previous song"><PreviousIcon /></button>
      <button type="button" className="music-play" onClick={handlePlayPause} aria-label={effectivePlaying ? "Pause" : "Play"} aria-pressed={effectivePlaying}>
        {effectivePlaying ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button type="button" disabled={!canNext} onClick={handleNext} title="Next" aria-label="Next song"><NextIcon /></button>
      <button type="button" className="music-mode" onClick={cycleRepeat} title="Repeat" aria-label={`Repeat ${repeat}`} aria-pressed={repeat !== "none"}>
        {repeat === "one" ? <RepeatOneIcon /> : <RepeatIcon />}
      </button>
    </div>
  );
}

function Progress({ remaining, onSeek }) {
  const { currentTime, duration } = usePlayer();
  return (
    <label className="music-progress">
      <span className="music-progress-time">{formatTime(currentTime)}</span>
      <input type="range" min="0" max={duration || 0} step="0.1" value={Math.min(currentTime, duration || 0)}
        onChange={event => onSeek(Number(event.target.value))} aria-label="Song progress" disabled={!duration}
        style={{ "--played": `${duration ? (currentTime / duration) * 100 : 0}%` }} />
      <span className="music-progress-time">
        {remaining ? `\u2212${formatTime(Math.max(0, duration - currentTime))}` : formatTime(duration)}
      </span>
    </label>
  );
}

function Volume() {
  const { volume, setVolume, isMuted, setIsMuted, mirrorId, activeId } = usePlayer();
  const [open, setOpen] = useState(false);
  const level = isMuted ? 0 : volume;

  // The gallery ambience has its own sound, which follows these controls while Music shows it.
  function setAmbience(next) {
    if (mirrorId === null || mirrorId !== activeId) return;
    window.dispatchEvent(new CustomEvent(GALLERY_AMBIENT_COMMAND, { detail: { action: "set-volume", volume: next } }));
  }
  function press() {
    if (!open) return setOpen(true);
    setIsMuted(!isMuted);
    setAmbience(isMuted ? volume : 0);
  }
  const label = open ? (isMuted ? "Unmute" : "Mute") : "Volume";
  return (
    <div className="music-volume" data-open={open || undefined}
      // A drag can leave the slider, and a finger leaves it with each tap.
      onPointerLeave={event => { if (event.pointerType !== "touch" && !event.buttons) setOpen(false); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <input type="range" min="0" max="1" step="0.01" value={level} className="music-volume-slider" aria-label="Volume"
        style={{ "--played": `${level * 100}%` }}
        onFocus={() => setOpen(true)}
        onChange={event => {
          const next = Number(event.target.value);
          setVolume(next);
          setIsMuted(false);
          setAmbience(next);
        }} />
      <button type="button" onClick={press} title={label} aria-label={label} aria-pressed={open ? isMuted : undefined}>
        <SpeakerIcon level={Math.ceil(level * 3)} muted={isMuted} />
      </button>
    </div>
  );
}

const PANELS = [["lyrics", "Lyrics", LyricsIcon], ["queue", "Playing Next", QueueIcon]];

function PanelButtons({ panel, onPanel }) {
  return (
    <div className="music-panel-buttons">
      {PANELS.map(([id, label, Icon]) => (
        <button type="button" key={id} title={label} aria-label={label} aria-pressed={panel === id} onClick={() => onPanel(id)}><Icon /></button>
      ))}
    </div>
  );
}

export function MusicPlayer({ mini, panel, onPanel, onSwitch, onDrag, onSeek, moreItems }) {
  const { activeSong, playbackError } = usePlayer();
  const more = <MenuButton className="music-player-more" label="More" items={moreItems} above={!mini} />;

  if (mini) {
    return (
      <>
        <div className="music-mini-info" onPointerDown={onDrag}>
          <Artwork src={activeSong?.artwork} />
          <div>
            <strong>{activeSong?.title ?? "Music"}</strong>
            <span role={playbackError ? "status" : undefined}>{playbackError || activeSong?.artist || "Not Playing"}</span>
          </div>
        </div>
        <Transport />
        {activeSong && <Progress remaining onSeek={onSeek} />}
        <div className="music-mini-tools">
          {more}
          <PanelButtons panel={panel} onPanel={onPanel} />
          <Volume />
        </div>
      </>
    );
  }

  return (
    <div className="music-player" role="group" aria-label="Player">
      <Transport />
      {activeSong ? (
        <div className="music-now-playing">
          <button type="button" className="music-now-playing-art" aria-label="Open MiniPlayer" title="Open MiniPlayer" disabled={!onSwitch} onClick={onSwitch}>
            <Artwork src={activeSong.artwork} />
            <ShrinkIcon />
          </button>
          <div className="music-now-playing-info">
            <span className="music-now-playing-title">{activeSong.title}</span>
            {playbackError
              ? <span className="music-now-playing-artist music-playback-error" role="status">{playbackError}</span>
              : <span className="music-now-playing-artist">{activeSong.artist}</span>}
          </div>
          {more}
          <Progress onSeek={onSeek} />
        </div>
      ) : <div className="music-player-idle" aria-hidden="true"><AppleIcon size={22} /></div>}
      <div className="music-tools">
        <PanelButtons panel={panel} onPanel={onPanel} />
        <Volume />
      </div>
    </div>
  );
}
