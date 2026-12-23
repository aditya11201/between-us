import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useWindowManager } from "@/core/providers";
import { MUSIC_CATALOG, TEMPLATE_SONGS } from "./musicCatalog.js";
import {
  GALLERY_AMBIENT,
  GALLERY_AMBIENT_COMMAND,
  GALLERY_AMBIENT_EVENT,
  GALLERY_AMBIENT_SONG_ID,
  MUSIC_LOCAL_EVENT,
  ambientState,
} from "./galleryAmbientMusic";
import {
  PLAYER_STORAGE_KEY, getNextSong, getPreviousAction, isPlayable,
  restorePlayerState, serializePlayerState, editQueue, shuffleQueue,
} from "./musicModel.js";
import { getActiveLyricIndex, parseLRC } from "./lyricsParser.js";
import {
  BONUS_DEFAULT_VOLUME,
  BONUS_SONG_ID,
  getBonusStartTime,
} from "./bonusSyncModel.js";
import {
  ensureBonusSyncRun,
  markBonusMusicReady,
  prewarmBonusCatStory,
  resetBonusMusicReady,
  subscribeBonusSync,
} from "./bonusSyncCoordinator.js";
// ponytail: stored ids validate against the full library (6 playable + 84
// templates) so playlist entries and resume position survive for template
// songs once their audio lands.
const FULL_MUSIC_LIBRARY = [...MUSIC_CATALOG, ...TEMPLATE_SONGS];
const getInitialPlayerState = () => {
  if (typeof window === "undefined") return restorePlayerState(null, FULL_MUSIC_LIBRARY);
  try {
    const restored = restorePlayerState(
      window.localStorage.getItem(PLAYER_STORAGE_KEY),
      FULL_MUSIC_LIBRARY,
    );
    // ponytail: the ambient track is gallery-timed, never restored — IDM
    // grabs the audio when a persisted activeId auto-loads it on next boot.
    if (restored.activeId === GALLERY_AMBIENT_SONG_ID) {
      return { ...restored, activeId: null, currentTime: 0 };
    }
    return restored;
  } catch {
    return restorePlayerState(null, FULL_MUSIC_LIBRARY);
  }
};
// ponytail: the ambient track is gallery-timed, never restored — IDM grabs
// the MP3 when a persisted activeId auto-loads it on next boot. Scrubbed at
// module import (runs on first chunk load, before any component mounts), so
// a pre-fix stored id never survives to trigger a fetch.
try {
  const stored = window.localStorage.getItem(PLAYER_STORAGE_KEY);
  if (stored && stored.includes(GALLERY_AMBIENT_SONG_ID)) {
    const parsed = JSON.parse(stored);
    if (parsed?.activeId === GALLERY_AMBIENT_SONG_ID) {
      window.localStorage.setItem(
        PLAYER_STORAGE_KEY,
        serializePlayerState({ ...parsed, activeId: null, currentTime: 0 }),
      );
    }
  }
} catch {
  // Storage can be unavailable in private or restricted browsing contexts.
}

function resolveBonusTargetVolume(volume) {
  return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : BONUS_DEFAULT_VOLUME;
}

function isCurrentAudioSource(audio, expectedSource, audioRef, audioSourceRef) {
  const currentSource = audioSourceRef.current;
  return audio === audioRef.current
    && currentSource.id === expectedSource.id
    && currentSource.generation === expectedSource.generation;
}



const PlayerContext = createContext(null);
const ControlsContext = createContext(null);
export const useMusic = () => useContext(ControlsContext);
export const usePlayer = () => useContext(PlayerContext);

export function MusicProvider({ children }) {
  const { windows, layoutWindow, openApp } = useWindowManager();
  const win = windows.find(item => item.id === "music");
  return (
    <PlayerSession openApp={openApp} payload={win?.payload} mini={win?.layout === "mini"} layoutWindow={layoutWindow}>
      {children}
    </PlayerSession>
  );
}

export function PlayerSession({ children, openApp, payload, mini = false, layoutWindow }) {
  const songs = MUSIC_CATALOG;
  const [initialPlayerState] = useState(() => {
    const base = getInitialPlayerState();
    if (payload?.action === "bonus-play-from-start") {
      const targetVolume = resolveBonusTargetVolume(payload.volume);
      return {
        ...base,
        activeId: payload.songId || BONUS_SONG_ID,
        currentTime: 0,
        volume: targetVolume,
        isMuted: false,
      };
    }
    if (payload?.action === "bonus-sync-prepare") {
      const startTime = Number.isFinite(payload.startTime) ? payload.startTime : getBonusStartTime();
      const targetVolume = resolveBonusTargetVolume(payload.volume);
      return {
        ...base,
        activeId: payload.songId || BONUS_SONG_ID,
        currentTime: startTime,
        volume: targetVolume,
        isMuted: false,
      };
    }
    return base;
  });
  const [activeId, setActiveId] = useState(initialPlayerState.activeId);
  const [currentTime, setCurrentTime] = useState(initialPlayerState.currentTime);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(initialPlayerState.volume);
  const [isMuted, setIsMuted] = useState(initialPlayerState.isMuted);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState("none");
  const [playbackError, setPlaybackError] = useState(null);
  const [lyricFx, setLyricFx] = useState(() => (
    payload?.action === "bonus-play-from-start" && payload?.armLyrics === true
      ? { armed: true, songId: payload.songId || BONUS_SONG_ID }
      : { armed: false, songId: null }
  ));
  const [sourceLoadRequest, setSourceLoadRequest] = useState(0);
  const [queue, setQueue] = useState(songs);
  const [armedBonusCue, setArmedBonusCue] = useState(null);
  const audioRef = useRef(null);
  const pendingSeekRef = useRef(initialPlayerState.currentTime);
  const pendingAutoplayRef = useRef(false);
  const audioSourceRef = useRef({ id: null, generation: 0 });
  const sourceGenerationRef = useRef(0);
  const metadataLoadedRef = useRef(false);
  const playerStateRef = useRef(initialPlayerState);
  const handleEndedRef = useRef(null);
  const bonusRunRef = useRef(null);
  const openAppRef = useRef(openApp);
  openAppRef.current = openApp;
  const armedBonusCueRef = useRef(null);
  const checkBonusCueRef = useRef(null);
  const librarySongs = useMemo(() => [...songs, ...TEMPLATE_SONGS], [songs]);
  const activeSong = useMemo(
    () => librarySongs.find((song) => song.id === activeId) || null,
    [librarySongs, activeId],
  );

  const persistPlayerState = useCallback(() => {
    try {
      window.localStorage.setItem(
        PLAYER_STORAGE_KEY,
        serializePlayerState(playerStateRef.current),
      );
    } catch {
      // Storage can be unavailable in private or restricted browsing contexts.
    }
  }, []);

  useEffect(() => {
    playerStateRef.current = { activeId, currentTime, volume, isMuted };
    // ponytail: the ambient track is gallery-timed, never restored — IDM
    // grabs the MP3 when a persisted activeId auto-loads it on next boot.
    // Import-time scrub already removed pre-fix ids; this guards new writes.
    if (activeId === GALLERY_AMBIENT_SONG_ID) return;
    persistPlayerState();
  }, [activeId, volume, isMuted, persistPlayerState]);

  const persistAudioTime = useCallback((expectedSource = null) => {
    try {
      const audio = audioRef.current;
      const state = playerStateRef.current;
      const currentSource = audioSourceRef.current;
      if (
        expectedSource
        && (
          !isCurrentAudioSource(audio, expectedSource, audioRef, audioSourceRef)
          || state.activeId !== expectedSource.id
        )
      ) {
        return;
      }
      const currentAudioTime = metadataLoadedRef.current
        && pendingSeekRef.current === 0
        && currentSource.id === state.activeId
        && audio
        && Number.isFinite(audio.currentTime)
        ? audio.currentTime
        : state.currentTime;
      const nextState = { ...state, currentTime: currentAudioTime };
      // ponytail: the ambient track is gallery-timed, never restored — IDM
      // grabs the audio when a persisted activeId auto-loads it on boot.
      if (nextState.activeId === GALLERY_AMBIENT_SONG_ID) return;
      playerStateRef.current = nextState;
      window.localStorage.setItem(
        PLAYER_STORAGE_KEY,
        serializePlayerState(nextState),
      );
    } catch {
      // Storage can be unavailable in private or restricted browsing contexts.
    }
  }, []);

  // ponytail: mirror of the gallery ambient session. While mirrored, Music
  // shows the ambient track as playing (Pause/equalizer/spin) without
  // producing local audio; transport + slider drive the bridge instead.
  const ambientMirrorRef = useRef(null);
  const [mirrorId, setMirrorId] = useState(null);
  const [ambientPlaying, setAmbientPlaying] = useState(false);
  const isAmbientTrack = activeId === ambientState.songId && ambientState.songId !== null;
  const effectivePlaying = isPlaying || (mirrorId !== null && mirrorId === activeId && ambientPlaying);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume;
      audio.muted = isMuted;
    }
  }, [volume, isMuted]);

  const lyricLines = useMemo(
    () => parseLRC(activeSong?.lyrics ?? ""),
    [activeSong],
  );
  const activeLyricIndex = getActiveLyricIndex(lyricLines, currentTime);

  useEffect(() => {
    const adoptMirror = (songId, ambientVolume, ambientTime) => {
      pendingAutoplayRef.current = false;
      pendingSeekRef.current = ambientTime ?? 0;
      setIsMuted(false);
      setIsPlaying(false);
      setActiveId(songId);
      ambientMirrorRef.current = { id: songId, generation: -1 };
      setMirrorId(songId);
      // ponytail: adopt reads the start-event volume only and leaves the
      // slider user-controlled afterwards; the volume effect never bridges,
      // so only explicit slider/mute gestures reach the ambient gain.
      // Adopt from silence keeps 0 so the slider can follow the fade up.
      if (ambientVolume !== undefined && ambientVolume > 0) setVolume(ambientVolume);
      else if (ambientVolume === 0) setVolume(0);
      setAmbientPlaying(true);
      // ponytail: adopt would trigger a blob fetch + autoplay; force silence —
      // the ambient session owns audible output, Music only mirrors state.
      queueMicrotask(() => {
        pendingAutoplayRef.current = false;
        audioRef.current?.pause();
      });
    };
    // Late-open Music window joins a running ambient session — even when a
    // restored activeId already points at the song (no mirror flag yet).
    if (
      ambientState.playing
      && ambientState.songId
      && ambientMirrorRef.current?.id !== ambientState.songId
    ) {
      adoptMirror(ambientState.songId, ambientState.volume, ambientState.currentTime);
      return undefined;
    }
    const onAmbient = (event) => {
      const { playing, songId, volume: ambientVolume, currentTime: ambientTime } = event.detail ?? {};
      if (!songId) return;
      // ponytail: bridge events fire on (re)start and stop only — no
      // per-tick gain follow, so the fade ramp runs without echo churn.
      if (playing) {
        if (ambientMirrorRef.current?.id === songId) return;
        adoptMirror(songId, ambientVolume, ambientTime);
      } else if (ambientMirrorRef.current?.id === songId) {
        ambientMirrorRef.current = null;
        setMirrorId(null);
        setAmbientPlaying(false);
        audioRef.current?.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener(GALLERY_AMBIENT_EVENT, onAmbient);
    return () => window.removeEventListener(GALLERY_AMBIENT_EVENT, onAmbient);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ambientState.songId) return undefined;
    // ponytail: only audible local playback takes over the ambient session.
    // The silent mirror only displays the bridge (never loads audio), so its
    // pause/volume programmatic events must not dispatch stop/set-volume —
    // that is what killed the song at random moments mid-session.
    if (ambientMirrorRef.current || !isAmbientTrack) return undefined;
    const audio = audioRef.current;
    if (!audio) return undefined;
    const onPlay = () => {
      if (ambientMirrorRef.current || audio.paused) return;
      ambientMirrorRef.current = null;
      window.dispatchEvent(new CustomEvent(MUSIC_LOCAL_EVENT, { detail: { playing: true } }));
      window.dispatchEvent(
        new CustomEvent(GALLERY_AMBIENT_COMMAND, { detail: { action: "stop" } }),
      );
    };
    const onVolume = () => {
      if (ambientMirrorRef.current || audio.paused) return;
      window.dispatchEvent(
        new CustomEvent(GALLERY_AMBIENT_COMMAND, {
          detail: { action: "set-volume", volume: audio.muted ? 0 : audio.volume },
        }),
      );
    };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("volumechange", onVolume);
    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("volumechange", onVolume);
    };
  }, [isAmbientTrack]);

  const tryPlay = useCallback(() => {
    const audio = audioRef.current;
    const source = audioSourceRef.current;
    if (!audio || !source.id || !source.ready) return;

    const handleRejectedPlay = () => {
      if (
        !isCurrentAudioSource(audio, source, audioRef, audioSourceRef)
        || playerStateRef.current.activeId !== source.id
      ) {
        return;
      }
      pendingAutoplayRef.current = false;
      setIsPlaying(false);
      setPlaybackError("Press Play to retry");
      if (musicBridgeRef.current) {
        musicBridgeRef.current = {
          ...musicBridgeRef.current,
          isPlaying: false,
          playbackError: "Press Play to retry",
        };
      }
      emitMusicBridge();
    };

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(handleRejectedPlay);
      }
    } catch {
      handleRejectedPlay();
    }
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    // ponytail: the ambient track is gallery-timed, never restored — skip
    // loading it here entirely so no audio fetch ever fires for it on boot
    // (this is what IDM was grabbing). Mirror adopt below shows metadata only.
    if (activeSong?.id === GALLERY_AMBIENT_SONG_ID && !ambientMirrorRef.current && !pendingAutoplayRef.current) {
      pendingAutoplayRef.current = false;
      setDuration(0);
      setCurrentTime(0);
      return undefined;
    }

    // ponytail: mirror adopt shows metadata only; the ambient session owns
    // audible output, so skip the load/autoplay entirely.
    if (ambientMirrorRef.current?.id === activeSong?.id) {
      pendingAutoplayRef.current = false;
      audio.pause();
      setDuration(0);
      setCurrentTime(pendingSeekRef.current ?? 0);
      return undefined;
    }

    const source = {
      id: activeSong?.id ?? null,
      generation: sourceGenerationRef.current + 1,
      ready: false,
    };
    const isCurrent = () => isCurrentAudioSource(audio, source, audioRef, audioSourceRef);
    const onLoadedMetadata = () => {
      if (!isCurrent() || playerStateRef.current.activeId !== source.id) return;
      const nextDuration = Number.isFinite(audio.duration) ? audio.duration : 0;
      const savedTime = pendingSeekRef.current;
      const isBonusRun = bonusRunRef.current?.songId === source.id;
      const nextTime = savedTime > 0
        ? (nextDuration > 0 ? (savedTime < nextDuration ? savedTime : 0) : (isBonusRun ? savedTime : 0))
        : 0;
      metadataLoadedRef.current = true;
      if (nextTime > 0 || audio.currentTime !== nextTime) audio.currentTime = nextTime;
      pendingSeekRef.current = 0;
      setDuration(nextDuration);
      setCurrentTime(nextTime);
      playerStateRef.current = { ...playerStateRef.current, currentTime: nextTime };
      if (musicBridgeRef.current) {
        musicBridgeRef.current = {
          ...musicBridgeRef.current,
          duration: nextDuration,
          currentTime: nextTime,
        };
      }
      // ponytail: never persist the gallery-timed track (see IDM note above).
      if (source.id !== ambientState.songId) persistAudioTime(source);
      emitMusicBridge();
      if (isBonusRun) {
        markBonusMusicReady(bonusRunRef.current.runId);
        return;
      }
      if (pendingAutoplayRef.current) {
        pendingAutoplayRef.current = false;
        tryPlay();
      }
    };
    const onTimeUpdate = () => {
      if (!isCurrent() || playerStateRef.current.activeId !== source.id) return;
      const nextTime = audio.currentTime;
      playerStateRef.current = { ...playerStateRef.current, currentTime: nextTime };
      setCurrentTime(nextTime);
    };
    const onSeeked = () => {
      if (!isCurrent() || playerStateRef.current.activeId !== source.id) return;
      const nextTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      playerStateRef.current = { ...playerStateRef.current, currentTime: nextTime };
      setCurrentTime(nextTime);
      if (musicBridgeRef.current) {
        musicBridgeRef.current = { ...musicBridgeRef.current, currentTime: nextTime };
      }
      emitMusicBridge();
    };
    const onRateChange = () => {
      if (!isCurrent() || playerStateRef.current.activeId !== source.id) return;
      emitMusicBridge();
    };
    const onPlay = () => {
      if (!isCurrent() || playerStateRef.current.activeId !== source.id) return;
      setIsPlaying(true);
      setPlaybackError(null);
      if (musicBridgeRef.current) {
        musicBridgeRef.current = {
          ...musicBridgeRef.current,
          isPlaying: true,
          playbackError: null,
        };
      }
      emitMusicBridge();
    };
    const onPause = () => {
      if (!isCurrent() || playerStateRef.current.activeId !== source.id) return;
      if (
        metadataLoadedRef.current
        && pendingSeekRef.current === 0
        && Number.isFinite(audio.currentTime)
      ) {
        playerStateRef.current = {
          ...playerStateRef.current,
          currentTime: audio.currentTime,
        };
        setCurrentTime(audio.currentTime);
      }
      setIsPlaying(false);
      if (musicBridgeRef.current) {
        musicBridgeRef.current = {
          ...musicBridgeRef.current,
          isPlaying: false,
          currentTime: playerStateRef.current.currentTime,
        };
      }
      // ponytail: never persist the gallery-timed track (see IDM note above).
      if (metadataLoadedRef.current && source.id !== ambientState.songId) persistAudioTime(source);
      emitMusicBridge();
    };
    const onError = () => {
      if (!isCurrent() || playerStateRef.current.activeId !== source.id) return;
      pendingAutoplayRef.current = false;
      setIsPlaying(false);
      setPlaybackError("This audio file could not be played");
      if (musicBridgeRef.current) {
        musicBridgeRef.current = {
          ...musicBridgeRef.current,
          isPlaying: false,
          playbackError: "This audio file could not be played",
        };
      }
      emitMusicBridge();
    };
    const onEnded = () => {
      if (!isCurrent() || playerStateRef.current.activeId !== source.id) return;
      handleEndedRef.current?.();
      emitMusicBridge();
    };

    if (activeSong) {
      audio.addEventListener("loadedmetadata", onLoadedMetadata);
      audio.addEventListener("timeupdate", onTimeUpdate);
      audio.addEventListener("seeked", onSeeked);
      audio.addEventListener("ratechange", onRateChange);
      audio.addEventListener("play", onPlay);
      audio.addEventListener("pause", onPause);
      audio.addEventListener("error", onError);
      audio.addEventListener("ended", onEnded);

      // ponytail: stream the catalog URL directly — no fetch+blob copy, so
      // IDM never sees a downloadable audio response to grab.
      audioSourceRef.current = { ...source, ready: true };
      audio.preload = "metadata";
      if (audio.getAttribute("src") !== activeSong.src) audio.src = activeSong.src;
      audio.load();
      setDuration(0);
      setCurrentTime(pendingSeekRef.current);
    } else {
      pendingAutoplayRef.current = false;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      setDuration(0);
      setCurrentTime(0);
    }

    return () => {
      // ponytail: never persist the gallery-timed track (see IDM note above).
      if (source.id && source.id !== ambientState.songId && metadataLoadedRef.current) persistAudioTime(source);
      audio.pause();
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("seeked", onSeeked);
      audio.removeEventListener("ratechange", onRateChange);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("ended", onEnded);
      audio.removeAttribute("src");
      audio.load();
      metadataLoadedRef.current = false;
      audioSourceRef.current = { id: null, generation: source.generation, ready: false };
      if (bonusRunRef.current?.songId === source.id) {
        resetBonusMusicReady(bonusRunRef.current.runId);
      }
    };
  }, [activeSong?.id, persistAudioTime, sourceLoadRequest, tryPlay]);


  const requestSourcePlayback = useCallback(() => {
    const source = audioSourceRef.current;
    const needsReload = !source.ready
      || playbackError === "This audio file could not be loaded"
      || playbackError === "This audio file could not be played";

    if (needsReload) {
      pendingAutoplayRef.current = true;
      setPlaybackError(null);
      setSourceLoadRequest((value) => value + 1);
      return;
    }

    tryPlay();
  }, [playbackError, tryPlay]);

  const handleBeforeUnload = useCallback(() => {
    persistAudioTime();
  }, [persistAudioTime]);

  useEffect(() => {
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      persistAudioTime();
    };
  }, [handleBeforeUnload, persistAudioTime]);

  const selectSongForPlayback = useCallback((song, contextList = null) => {
    if (!song || !isPlayable(song)) return;
    bonusRunRef.current = null;
    armedBonusCueRef.current = null;
    setArmedBonusCue(null);
    const playableContext = Array.isArray(contextList) ? contextList.filter(isPlayable) : null;
    if (playableContext) {
      setQueue(playableContext);
      setShuffle(false);
    }
    // ponytail: manual pick leaves the mirror; the bridge no longer owns output.
    ambientMirrorRef.current = null;
    setMirrorId(null);
    // ponytail: never persist the gallery-timed track — IDM grabs the MP3
    // when a persisted activeId auto-loads it on next boot.
    if (song.id !== ambientState.songId) persistAudioTime();
    const isSameSong = song.id === activeId;
    if (isSameSong) {
      // ponytail: same-song restart after a mirror session has no loaded
      // source — bump the load generation so it restreams, then play.
      pendingSeekRef.current = 0;
      setCurrentTime(0);
      setPlaybackError(null);
      setSourceLoadRequest((value) => value + 1);
      pendingAutoplayRef.current = true;
      return;
    }

    pendingSeekRef.current = 0;
    pendingAutoplayRef.current = true;
    setPlaybackError(null);
    setCurrentTime(0);
    setIsPlaying(false);
    setActiveId(song.id);
  }, [activeId, persistAudioTime, requestSourcePlayback]);

  const stopAmbientBridge = useCallback(() => {
    ambientMirrorRef.current = null;
    setMirrorId(null);
    setAmbientPlaying(false);
    window.dispatchEvent(
      new CustomEvent(GALLERY_AMBIENT_COMMAND, { detail: { action: "stop" } }),
    );
  }, []);

  useEffect(() => {
    if (payload?.action !== "bonus-play-from-start") return undefined;
    const songId = payload.songId || BONUS_SONG_ID;
    const startTime = Number.isFinite(payload.startTime)
      ? Math.max(0, payload.startTime)
      : getBonusStartTime();
    const runId = payload.runId ?? "__bonus-play__";
    const targetVolume = resolveBonusTargetVolume(payload.volume);

    prewarmBonusCatStory();
    bonusRunRef.current = null;

    const hadMirror = Boolean(ambientMirrorRef.current);
    if (hadMirror || ambientState.playing) {
      stopAmbientBridge();
    }

    const currentId = playerStateRef.current.activeId;
    const hadPlaybackError = Boolean(playbackError);
    setPlaybackError(null);
    setVolume(targetVolume);
    setIsMuted(false);
    setCurrentTime(0);
    if (payload.armLyrics === true) {
      setLyricFx((prev) => (prev.armed && prev.songId === songId ? prev : { armed: true, songId }));
    }

    const audio = audioRef.current;
    if (audio) {
      audio.volume = targetVolume;
      audio.muted = false;
    }
    playerStateRef.current = {
      ...playerStateRef.current,
      activeId: songId,
      currentTime: 0,
      volume: targetVolume,
      isMuted: false,
    };

    const source = audioSourceRef.current;
    const sameLoadedSong =
      currentId === songId
      && !hadMirror
      && metadataLoadedRef.current
      && source.ready
      && source.id === songId
      && Boolean(audio);

    if (payload.autoOpenTerminal !== false) {
      const nextCue = { runId, songId, startTime, triggered: false };
      armedBonusCueRef.current = nextCue;
      setArmedBonusCue(nextCue);
    } else {
      armedBonusCueRef.current = null;
      setArmedBonusCue(null);
    }

    if (sameLoadedSong) {
      pendingSeekRef.current = 0;
      pendingAutoplayRef.current = false;
      audio.currentTime = 0;
      tryPlay();
      return undefined;
    }

    if (audio && audio.currentTime !== 0) {
      audio.currentTime = 0;
    }
    pendingSeekRef.current = 0;
    pendingAutoplayRef.current = true;
    setIsPlaying(false);
    if (currentId !== songId) {
      setActiveId(songId);
    } else if (hadMirror || !source.ready || hadPlaybackError) {
      setSourceLoadRequest((value) => value + 1);
    }
    return undefined;
  }, [
    payload?.action,
    payload?.songId,
    payload?.startTime,
    payload?.runId,
    payload?.volume,
    payload?.autoOpenTerminal,
    payload?.armLyrics,
    stopAmbientBridge,
    tryPlay,
  ]);

  useEffect(() => {
    if (!armedBonusCue) {
      checkBonusCueRef.current = null;
      return undefined;
    }

    if (activeId !== armedBonusCue.songId) {
      armedBonusCueRef.current = null;
      setArmedBonusCue(null);
      checkBonusCueRef.current = null;
      return undefined;
    }

    const audio = audioRef.current;
    let rafId = null;
    let disposed = false;

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const checkCue = () => {
      if (disposed) return;
      const cue = armedBonusCueRef.current;
      if (!cue || cue.triggered) {
        stopLoop();
        return;
      }
      if (playerStateRef.current.activeId !== cue.songId) {
        armedBonusCueRef.current = null;
        setArmedBonusCue(null);
        stopLoop();
        return;
      }
      if (!audio || !Number.isFinite(audio.currentTime)) return;
      if (audio.currentTime < cue.startTime) return;

      cue.triggered = true;
      stopLoop();
      setArmedBonusCue(null);
      openAppRef.current?.("terminal", "Terminal", {
        action: "bonus-cat-story",
        maximize: true,
        immediate: true,
        songId: cue.songId,
        startTime: cue.startTime,
        runId: cue.runId,
      });
    };

    checkBonusCueRef.current = checkCue;

    const startLoop = () => {
      if (disposed || rafId !== null) return;
      const cue = armedBonusCueRef.current;
      if (!cue || cue.triggered) return;
      if (!audio || audio.paused || audio.ended || document.hidden) return;
      const tick = () => {
        rafId = null;
        if (disposed) return;
        checkCue();
        const latestCue = armedBonusCueRef.current;
        if (
          latestCue
          && !latestCue.triggered
          && audio
          && !audio.paused
          && !audio.ended
          && !document.hidden
        ) {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    const onPlay = () => {
      checkCue();
      startLoop();
    };
    const onPause = () => {
      stopLoop();
    };
    const onTimeUpdate = () => checkCue();
    const onSeeked = () => checkCue();
    const onEnded = () => stopLoop();
    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        checkCue();
        startLoop();
      }
    };

    checkCue();
    if (audio && !audio.paused) {
      startLoop();
    }

    if (audio) {
      audio.addEventListener("play", onPlay);
      audio.addEventListener("pause", onPause);
      audio.addEventListener("timeupdate", onTimeUpdate);
      audio.addEventListener("seeked", onSeeked);
      audio.addEventListener("ended", onEnded);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      checkBonusCueRef.current = null;
      stopLoop();
      if (audio) {
        audio.removeEventListener("play", onPlay);
        audio.removeEventListener("pause", onPause);
        audio.removeEventListener("timeupdate", onTimeUpdate);
        audio.removeEventListener("seeked", onSeeked);
        audio.removeEventListener("ended", onEnded);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [armedBonusCue, activeId]);

  useEffect(() => {
    if (payload?.action !== "bonus-sync-prepare") return undefined;
    armedBonusCueRef.current = null;
    setArmedBonusCue(null);
    const songId = payload.songId || BONUS_SONG_ID;
    const startTime = Number.isFinite(payload.startTime) ? payload.startTime : getBonusStartTime();
    const runId = payload.runId ?? "__bonus-sync__";
    const targetVolume = resolveBonusTargetVolume(payload.volume);

    ensureBonusSyncRun({ runId, songId, startTime });

    const hadMirror = Boolean(ambientMirrorRef.current);
    if (hadMirror || ambientState.playing) {
      stopAmbientBridge();
    }

    bonusRunRef.current = { runId, songId, startTime };
    pendingAutoplayRef.current = false;
    setPlaybackError(null);
    setIsPlaying(false);
    setVolume(targetVolume);
    setIsMuted(false);

    const audio = audioRef.current;
    if (audio) {
      audio.volume = targetVolume;
      audio.muted = false;
    }
    playerStateRef.current = {
      ...playerStateRef.current,
      volume: targetVolume,
      isMuted: false,
    };

    const source = audioSourceRef.current;
    const currentId = playerStateRef.current.activeId;
    const sameLoadedSong =
      currentId === songId
      && !hadMirror
      && metadataLoadedRef.current
      && source.ready
      && source.id === songId
      && Boolean(audio);

    if (sameLoadedSong) {
      pendingSeekRef.current = 0;
      audio.pause();
      audio.currentTime = startTime;
      playerStateRef.current = { ...playerStateRef.current, activeId: songId, currentTime: startTime };
      setCurrentTime(startTime);
      markBonusMusicReady(runId);
      return undefined;
    }

    pendingSeekRef.current = startTime;
    audio?.pause();
    setCurrentTime(startTime);
    if (currentId !== songId) {
      setActiveId(songId);
    } else if (hadMirror || !source.ready) {
      setSourceLoadRequest((value) => value + 1);
    }
    return undefined;
  }, [payload?.action, payload?.songId, payload?.startTime, payload?.runId, payload?.volume, stopAmbientBridge]);

  useEffect(() => {
    return subscribeBonusSync((event) => {
      if (event?.type !== "start") return;
      const activeRun = bonusRunRef.current;
      if (!activeRun || activeRun.runId !== event.runId) return;
      const audio = audioRef.current;
      const source = audioSourceRef.current;
      if (!audio || !source.ready || source.id !== activeRun.songId || !metadataLoadedRef.current) {
        return;
      }
      pendingAutoplayRef.current = false;
      if (Math.abs((audio.currentTime || 0) - activeRun.startTime) > 0.05) {
        audio.currentTime = activeRun.startTime;
      }
      bonusRunRef.current = null;
      tryPlay();
    });
  }, [tryPlay]);

  const playBonusSynced = useCallback(({
    songId = BONUS_SONG_ID,
    startTime = getBonusStartTime(),
  } = {}) => {
    const song = songs.find((item) => item.id === songId);
    if (!song || !isPlayable(song)) return null;
    bonusRunRef.current = null;
    armedBonusCueRef.current = null;
    setArmedBonusCue(null);
    const hadMirror = Boolean(ambientMirrorRef.current);
    if (hadMirror || ambientState.playing) {
      stopAmbientBridge();
    }
    const audio = audioRef.current;
    const source = audioSourceRef.current;
    if (
      playerStateRef.current.activeId === songId
      && !hadMirror
      && metadataLoadedRef.current
      && source.ready
      && source.id === songId
      && audio
    ) {
      pendingSeekRef.current = 0;
      pendingAutoplayRef.current = false;
      audio.currentTime = startTime;
      playerStateRef.current = { ...playerStateRef.current, currentTime: startTime };
      setPlaybackError(null);
      setCurrentTime(startTime);
      tryPlay();
      return song;
    }

    pendingSeekRef.current = startTime;
    pendingAutoplayRef.current = true;
    setPlaybackError(null);
    setCurrentTime(startTime);
    setIsPlaying(false);
    if (playerStateRef.current.activeId !== songId) {
      setActiveId(songId);
    } else {
      setSourceLoadRequest((value) => value + 1);
    }
    return song;
  }, [songs, stopAmbientBridge, tryPlay]);

  const resumePlayback = useCallback(() => {
    setPlaybackError(null);
    requestSourcePlayback();
  }, [requestSourcePlayback]);

  const playSongById = useCallback((id) => {
    const song = songs.find((item) => item.id === id);
    if (!song) return null;
    selectSongForPlayback(song);
    return song;
  }, [selectSongForPlayback, songs]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const armLyricFx = useCallback((songId) => {
    setLyricFx((prev) => (prev.armed && prev.songId === songId ? prev : { armed: true, songId }));
  }, []);

  const disarmLyricFx = useCallback(() => {
    setLyricFx((prev) => (!prev.armed && prev.songId === null ? prev : { armed: false, songId: null }));
  }, []);

  musicBridgeRef.current = {
    songs,
    activeSong,
    activeId,
    currentTime,
    duration,
    isPlaying: effectivePlaying,
    playbackError,
    lyricLines,
    activeLyricIndex,
    lyricFxArmed: lyricFx.armed,
    lyricFxSongId: lyricFx.songId,
    getAudioElement: () => audioRef.current,
    playBonusSynced,
    resumePlayback,
    playSongById,
    pause,
    armLyricFx,
    disarmLyricFx,
  };

  useEffect(() => {
    emitMusicBridge();
  });
  const handleCardSelect = useCallback((id, contextList = null) => {
    const source = Array.isArray(contextList) ? contextList : librarySongs;
    const song = source.find((item) => item.id === id) ?? librarySongs.find((item) => item.id === id);
    if (!song || !isPlayable(song)) return;
    if (song.id === activeId) {
      // Mirror row drives the ambient session when it shows the ambient track.
      if (mirrorId === song.id) {
        if (ambientState.playing) stopAmbientBridge();
        else selectSongForPlayback(song);
        return;
      }
      if (isPlaying) audioRef.current?.pause();
      else requestSourcePlayback();
      return;
    }
    selectSongForPlayback(song, Array.isArray(contextList) ? contextList : undefined);
  }, [activeId, isPlaying, librarySongs, mirrorId, requestSourcePlayback, selectSongForPlayback, stopAmbientBridge]);

  const handleEnded = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeSong) return;

    if (repeat === "one") {
      audio.currentTime = 0;
      playerStateRef.current = { ...playerStateRef.current, currentTime: 0 };
      setCurrentTime(0);
      pendingAutoplayRef.current = false;
      setIsPlaying(false);
      tryPlay();
      return;
    }

    const context = queue.length ? queue : songs;
    const next = getNextSong(context, activeId, {
      repeat: repeat === "all" ? "all" : "none",
    });
    if (!next) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    selectSongForPlayback(next);
  }, [activeId, activeSong, queue, repeat, selectSongForPlayback, songs, tryPlay]);

  useEffect(() => {
    handleEndedRef.current = handleEnded;
  }, [handleEnded]);

  const handleNext = useCallback(() => {
    const context = queue.length ? queue : songs;
    const next = getNextSong(context, activeId, {
      repeat: repeat === "all" ? "all" : "none",
    });
    if (!next) {
      audioRef.current?.pause();
      setIsPlaying(false);
      return;
    }
    selectSongForPlayback(next);
  }, [activeId, queue, repeat, selectSongForPlayback, songs]);

  const handlePrevious = useCallback(() => {
    const context = queue.length ? queue : songs;
    const previous = getPreviousAction(
      context,
      activeId,
      audioRef.current?.currentTime ?? 0,
    );
    if (previous.type === "restart") {
      const audio = audioRef.current;
      if (!audio) return;
      audio.currentTime = 0;
      playerStateRef.current = { ...playerStateRef.current, currentTime: 0 };
      setCurrentTime(0);
    } else if (previous.type === "select") {
      selectSongForPlayback(previous.song);
    }
  }, [activeId, queue, selectSongForPlayback, songs]);

  const handlePlayPause = useCallback(() => {
    // Mirror session: transport pauses the ambient bridge, never local audio.
    if (mirrorId !== null && activeSong && mirrorId === activeSong.id) {
      if (ambientState.playing) stopAmbientBridge();
      else selectSongForPlayback(activeSong);
      return;
    }
    if (!activeSong) {
      const context = queue.length ? queue : songs;
      if (context[0]) selectSongForPlayback(context[0], context);
      return;
    }
    if (isPlaying) audioRef.current?.pause();
    else requestSourcePlayback();
  }, [activeSong, isPlaying, mirrorId, queue, requestSourcePlayback, selectSongForPlayback, songs, stopAmbientBridge]);

  const cycleRepeat = () => {
    setRepeat((value) => (
      value === "none" ? "all" : value === "all" ? "one" : "none"
    ));
  };


  const quit = useCallback(() => {
    armedBonusCueRef.current = null;
    bonusRunRef.current = null;
    setArmedBonusCue(null);
    persistAudioTime();
    audioRef.current?.pause();
    pendingAutoplayRef.current = false;
    pendingSeekRef.current = 0;
    setActiveId(null);
    setCurrentTime(0);
    setPlaybackError(null);
    setQueue(songs);
    setShuffle(false);
    setRepeat("none");
    setIsPlaying(false);
    setMirrorId(null);
    ambientMirrorRef.current = null;
  }, [persistAudioTime, songs]);

  const index = queue.findIndex(song => song.id === activeId);
  const canNext = !!activeSong && (index < queue.length - 1 || repeat === "all");
  const controls = useMemo(() => ({
    activeSong, activeId, hasSession: !!activeSong, playing: effectivePlaying,
    volume, setVolume, isMuted, setIsMuted, canNext, handleNext, handlePrevious,
    togglePlay: handlePlayPause, quit,
  }), [activeSong, activeId, effectivePlaying, volume, isMuted, canNext, handleNext,
    handlePrevious, handlePlayPause, quit]);

  const value = {
    ...controls, mini, layoutWindow, effectivePlaying, audioRef, currentTime, duration,
    lyricLines, activeLyricIndex, repeat, cycleRepeat, playbackError, shuffle, mirrorId,
    playerStateRef, checkBonusCueRef, setCurrentTime, handleCardSelect,
    handlePlayPause, selectSongForPlayback, librarySongs, upcoming: queue.slice(index + 1),
    changeQueue: (action, song) => setQueue(current => editQueue(current, activeId, action, song)),
    toggleShuffle: () => {
      setQueue(shuffle ? librarySongs.filter(song => queue.includes(song)) : shuffleQueue(queue, activeId));
      setShuffle(!shuffle);
    },
  };

  return (
    <ControlsContext.Provider value={controls}>
      <audio ref={audioRef} hidden preload="metadata" />
      <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
    </ControlsContext.Provider>
  );
}

const MUSIC_BRIDGE_EVENT = "between-us:music-player";

const musicBridgeRef = { current: null };

function emitMusicBridge() {
  window.dispatchEvent(new CustomEvent(MUSIC_BRIDGE_EVENT));
}

export function useMusicPlayer() {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    const rerender = () => forceUpdate((value) => value + 1);
    window.addEventListener(MUSIC_BRIDGE_EVENT, rerender);
    return () => window.removeEventListener(MUSIC_BRIDGE_EVENT, rerender);
  }, []);

  return musicBridgeRef.current ?? {
    songs: MUSIC_CATALOG,
    activeSong: null,
    activeId: null,
    currentTime: 0,
    duration: 0,
    isPlaying: false,
    playbackError: null,
    lyricLines: [],
    activeLyricIndex: -1,
    lyricFxArmed: false,
    lyricFxSongId: null,
    getAudioElement: () => null,
    playBonusSynced: () => null,
    resumePlayback: () => {},
    playSongById: () => null,
    pause: () => {},
    armLyricFx: () => {},
    disarmLyricFx: () => {},
  };
}
