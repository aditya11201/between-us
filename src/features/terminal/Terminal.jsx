import { CommandLine, prompt } from "./CommandLine";
import { APPS } from "@/core/constants/apps";
import React, { useState, useEffect, useRef, useContext } from "react";
import { WindowContext } from "@/windows";
import { MUSIC_CATALOG } from "@/features/music/musicCatalog.js";
import { useMusicPlayer } from "@/features/music/MusicContent.jsx";
import { resolveSongQuery } from "@/features/music/musicModel.js";
import { parseLRC } from "@/features/music/lyricsParser.js";
import {
  BONUS_BASE_START_TIME,
  BONUS_SONG_ID,
  getBonusStartTime,
  resolveUnifiedSurpriseScene,
} from "@/features/music/bonusSyncModel.js";
import { AnniversaryGiftCanvas } from "./AnniversaryGiftCanvas.jsx";
import { CatStoryCanvas, decodeCatStoryFrames } from "./CatStoryCanvas.jsx";

const SURPRISE_LAUNCH_CONFIG = {
  "anniversary-gift": {
    command: "./anniversary-gift.sh",
    status: "\x1b[35mLaunching 1st Anniversary ASCII Gift Box...\x1b[0m",
    title: "Terminal — 1st Anniversary Gift Box",
  },
  "bonus-cat-story": {
    command: "./cat-story --sync=love-me-not",
    status: "\x1b[35mLaunching Cat Story ASCII (synced with Love Me Not)...\x1b[0m",
    title: "Terminal — Cat Story ASCII",
  },
};

// Массив для команды fortune
const FORTUNES = [
  "The best way to predict the future is to invent it.",
  "When in doubt, use brute force.",
  "Start small, think big.",
  "The code is not the problem. The comment is.",
  "sudo make me a sandwich.",
  "git commit -m 'Fixed everything'",
  "The only thing constant in life is change... and bugs.",
];

// Генерация случайной строки для "matrix"
const randomMatrixString = (length = 20) => {
  const chars = "01アイウエオカキクケコサシスセソタチツテト";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
};

export function TerminalContent({ openApp, payload, onMaximize }) {
  const { onClose, onMinimize, onZoom, onTitlePointerDown } = useContext(WindowContext);
  const {
    activeSong,
    isPlaying,
    playbackError,
    getAudioElement,
    resumePlayback,
    pause,
    playSongById,
    armLyricFx,
    disarmLyricFx,
  } = useMusicPlayer();
  function handleZoom(event) {
    (onMaximize || onZoom)?.(event);
    inputRef.current?.focus({ preventScroll: true });
  }

  const [history, setHistory] = useState(() => [
    { type: "output", text: "Last login: " + new Date().toString().slice(0, 24) + " on ttys001" },
    { type: "output", text: 'Type "help" for available commands.' },
  ]);

  const [input, setInput] = useState("");
  const [cmdHistory, setCmdHistory] = useState([]);
  const historyIndex = useRef(-1);
  const draft = useRef("");
  const [dimensions, setDimensions] = useState("");
  const [matrixInterval, setMatrixInterval] = useState(null);
  const [stage, setStage] = useState("terminal");
  const [syncSessionActive, setSyncSessionActive] = useState(false);
  const [syncSongId, setSyncSongId] = useState(BONUS_SONG_ID);
  const [unifiedScene, setUnifiedScene] = useState({
    mode: "gift-box",
    windowIndex: -1,
    startTime: null,
  });
  const [hasPlayedInSession, setHasPlayedInSession] = useState(false);

  const [gitLogRequested, setGitLogRequested] = useState(false);

  const bodyRef = useRef(null);
  const inputRef = useRef(null);
  const matrixIntervalRef = useRef(null);
  const lastRunIdRef = useRef(null);
  const launchTimersRef = useRef([]);
  const surpriseLyricArmedRef = useRef(false);
  const syncSessionActiveRef = useRef(false);
  const disarmLyricFxRef = useRef(disarmLyricFx);

  matrixIntervalRef.current = matrixInterval;
  syncSessionActiveRef.current = syncSessionActive;
  disarmLyricFxRef.current = disarmLyricFx;

  React.useLayoutEffect(() => {
    const body = bodyRef.current;
    if (body && !window.getSelection?.()?.toString()) body.scrollTop = body.scrollHeight;
  }, [history, stage]);

  React.useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body || typeof ResizeObserver === "undefined") return;
    const label = body.querySelector(".terminal-prompt");
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const cell = label.offsetWidth / prompt.length;
      if (!cell) return;
      const rows = Math.floor(contentRect.height / parseFloat(getComputedStyle(label).lineHeight));
      setDimensions(Math.floor(contentRect.width / cell) + "×" + rows);
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [stage]);

  useEffect(() => {
    return () => {
      launchTimersRef.current.forEach((id) => clearTimeout(id));
      launchTimersRef.current = [];
      if (matrixIntervalRef.current) {
        clearInterval(matrixIntervalRef.current);
        matrixIntervalRef.current = null;
      }
      if (syncSessionActiveRef.current || surpriseLyricArmedRef.current) {
        surpriseLyricArmedRef.current = false;
        syncSessionActiveRef.current = false;
        disarmLyricFxRef.current?.();
      }
    };
  }, []);

  useEffect(() => {
    const config = SURPRISE_LAUNCH_CONFIG[payload?.action];
    if (!config) return undefined;
    const runKey = `${payload.action}:${payload.runId ?? `__${payload.action}__`}`;
    if (lastRunIdRef.current === runKey) return undefined;
    lastRunIdRef.current = runKey;
    historyIndex.current = -1;

    const shouldSync = payload.action === "anniversary-gift" && Boolean(payload.syncWithMusic);
    const targetSongId = payload.songId || BONUS_SONG_ID;
    let completed = false;

    if (shouldSync) {
      void decodeCatStoryFrames().catch(() => {});
    }

    launchTimersRef.current.forEach((id) => clearTimeout(id));
    launchTimersRef.current = [];

    if (matrixIntervalRef.current) {
      clearInterval(matrixIntervalRef.current);
      matrixIntervalRef.current = null;
      setMatrixInterval(null);
    }

    if (payload?.immediate) {
      completed = true;
      setInput("");
      setHistory((prev) => [
        ...prev,
        { type: "prompt", text: config.command },
        { type: "output", text: config.status },
      ]);
      setSyncSessionActive(shouldSync);
      setSyncSongId(targetSongId);
      setUnifiedScene({ mode: "gift-box", windowIndex: -1, startTime: null });
      setHasPlayedInSession(false);
      setStage(payload.action);
      return undefined;
    }

    setSyncSessionActive(false);
    setUnifiedScene({ mode: "gift-box", windowIndex: -1, startTime: null });
    setHasPlayedInSession(false);
    setStage("launching");
    setInput("");

    const charStepMs = 28;
    for (let i = 1; i <= config.command.length; i++) {
      const timerId = setTimeout(() => {
        setInput(config.command.slice(0, i));
      }, i * charStepMs);
      launchTimersRef.current.push(timerId);
    }

    const typingDoneMs = config.command.length * charStepMs + 60;
    const commitTimer = setTimeout(() => {
      setInput("");
      setHistory((prev) => [
        ...prev,
        { type: "prompt", text: config.command },
        { type: "output", text: config.status },
      ]);
    }, typingDoneMs);
    launchTimersRef.current.push(commitTimer);

    const enterStageTimer = setTimeout(() => {
      completed = true;
      setSyncSessionActive(shouldSync);
      setSyncSongId(targetSongId);
      setUnifiedScene({ mode: "gift-box", windowIndex: -1, startTime: null });
      setHasPlayedInSession(false);
      setStage(payload.action);
    }, typingDoneMs + 150);
    launchTimersRef.current.push(enterStageTimer);

    return () => {
      if (!completed) {
        lastRunIdRef.current = null;
      }
      launchTimersRef.current.forEach((id) => clearTimeout(id));
      launchTimersRef.current = [];
    };
  }, [payload?.action, payload?.runId, payload?.immediate, payload?.syncWithMusic, payload?.songId]);

  const isSyncedGiftStage = stage === "anniversary-gift" && syncSessionActive;
  const isSyncedSongActive = Boolean(activeSong?.id && activeSong.id === syncSongId);
  const isCatStoryOverlay = isSyncedGiftStage && isSyncedSongActive && unifiedScene.mode === "cat-story";

  useEffect(() => {
    if (!isSyncedGiftStage) return;

    if (!isSyncedSongActive) {
      if (surpriseLyricArmedRef.current) {
        surpriseLyricArmedRef.current = false;
        disarmLyricFx();
      }
      return;
    }

    if (isCatStoryOverlay) {
      surpriseLyricArmedRef.current = false;
      disarmLyricFx();
      return;
    }

    surpriseLyricArmedRef.current = true;
    armLyricFx(syncSongId);
  }, [
    isSyncedGiftStage,
    isSyncedSongActive,
    isCatStoryOverlay,
    syncSongId,
    armLyricFx,
    disarmLyricFx,
  ]);

  useEffect(() => {
    if (!isSyncedGiftStage || !isSyncedSongActive) {
      setUnifiedScene((prev) => (
        prev.mode === "gift-box" && prev.windowIndex === -1 && prev.startTime === null
          ? prev
          : { mode: "gift-box", windowIndex: -1, startTime: null }
      ));
      return undefined;
    }

    const audio = getAudioElement?.() ?? null;
    if (!audio) {
      setUnifiedScene((prev) => (
        prev.mode === "gift-box" && prev.windowIndex === -1 && prev.startTime === null
          ? prev
          : { mode: "gift-box", windowIndex: -1, startTime: null }
      ));
      return undefined;
    }

    let rafId = null;
    let disposed = false;

    const evaluateScene = () => {
      if (disposed) return;
      if (!audio.paused) {
        setHasPlayedInSession(true);
      }
      const audioTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      const next = resolveUnifiedSurpriseScene(audioTime);
      setUnifiedScene((prev) => {
        if (
          prev.mode === next.mode
          && prev.windowIndex === next.windowIndex
          && prev.startTime === next.startTime
        ) {
          return prev;
        }
        return {
          mode: next.mode,
          windowIndex: next.windowIndex,
          startTime: next.startTime,
        };
      });
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const startLoop = () => {
      if (disposed || rafId !== null) return;
      if (audio.paused || audio.ended || document.hidden) return;
      const tick = () => {
        rafId = null;
        if (disposed) return;
        evaluateScene();
        if (!audio.paused && !audio.ended && !document.hidden) {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    const onPlay = () => {
      setHasPlayedInSession(true);
      evaluateScene();
      startLoop();
    };
    const onPause = () => {
      stopLoop();
      evaluateScene();
    };
    const onSeeked = () => evaluateScene();
    const onTimeUpdate = () => evaluateScene();
    const onRateChange = () => evaluateScene();
    const onEnded = () => {
      stopLoop();
      evaluateScene();
    };
    const onLoadedMetadata = () => evaluateScene();
    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        evaluateScene();
        startLoop();
      }
    };

    evaluateScene();
    if (!audio.paused && !audio.ended) {
      startLoop();
    }

    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("seeked", onSeeked);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ratechange", onRateChange);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      stopLoop();
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("seeked", onSeeked);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ratechange", onRateChange);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isSyncedGiftStage, isSyncedSongActive, getAudioElement, isPlaying]);

  // Fetch only after an explicit git log command.
  useEffect(() => {
    if (!gitLogRequested) return;
    function showLog(lines) {
      if (controller.signal.aborted) return;
      setHistory(prev => [...prev, ...lines.map(text => ({ type: "output", text }))]);
      setGitLogRequested(false);
    }
    const controller = new AbortController();
    async function fetchGitLog() {
      try {
        const response = await fetch(
          "https://api.github.com/repos/gaminghackintosh/macweb.dev/commits?sha=code-root&per_page=10",
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
        const commits = await response.json();
        const lines = commits.flatMap((commit) => {
          const author = commit.commit.author || {};
          const date = author.date ? new Date(author.date) : new Date();
          const message = commit.commit.message?.split("\n")[0] || "(no commit message)";
          return [
            `\x1b[33mcommit ${commit.sha.slice(0, 7)}\x1b[0m`,
            `Author: ${author.name || "Unknown"}`,
            `Date:   ${date.toUTCString()}`,
            "",
            `    ${message}`,
            "",
          ];
        });
        showLog(lines.length ? lines : ["No commits found."]);
      } catch (error) {
        showLog([`error: ${error.message}`]);
      }
    }
    fetchGitLog();
    return () => controller.abort();
  }, [gitLogRequested]);

  // ─── ХЕЛПЕРЫ ДЛЯ КОМАНД ──────────────────────────────────────────

  const openAppHelper = (appName) => {
    const name = appName.replace(/\.app$/i, "").toLowerCase();
    const appId = APPS.find(app => app.id === name || app.name.toLowerCase() === name ||
      (app.id === "settings" && name === "system settings"))?.id;
    if (appId && openApp) {
      openApp(appId);
      return `Opening ${appName}...`;
    } else {
      return `\x1b[31mError:\x1b[0m Application '${appName}' not found.`;
    }
  };

  // ─── ОСНОВНАЯ ФУНКЦИЯ ОБРАБОТКИ КОМАНД ──────────────────────────

  const runCommand = (raw) => {
    const parts = raw.trim().split(/\s+/);
    const cmd = parts[0];
    const args = parts.slice(1);
    const joinArgs = args.join(" ");

    // === HELP ===
    if (cmd === "help") {
      return {
        clear: false,
        lines: [
          "\x1b[36mAvailable commands:\x1b[0m",
          "  ls          – list directory contents",
          "  pwd         – print working directory",
          "  whoami      – current user",
          "  uname       – system information",
          "  date        – current date & time",
          "  echo        – print text",
          "  cat         – print file contents",
          "  neofetch    – system info with ASCII art",
          "  clear       – clear the terminal",
          "  open <app>  – open a Between Us application",
          "                " + APPS.map(app => app.id).join(", "),
          "  git log     – repository commit history",
          "  history     – show command history",
          "  fortune     – show a random quote",
          "  cowsay      – display a cow saying something",
          "  matrix      – matrix rain effect (ctrl+c to stop)",
          "  weather     – show weather forecast (mock)",
          "  hi          – say hello",
          "  figlet <text> – display ASCII art text",
          "  sl          – display a steam locomotive animation",
          "  tree        – display directory tree",
          "  ping <host> – ping a host (mock)",
          "  wget <url>  – download a file (mock)",
          "  curl <url>  – fetch a URL (mock)",
          "  top         – display process list (mock)",
          "  df          – display disk space",
          "  du          – display disk usage",
          "  uname -a    – display all system info",
          "  who         – display logged-in users",
          "  play <song> – play a song from the Music catalog",
          "  stop        – pause music playback (alias: pause)",
          "  lyrics [song] – show synced lyrics for a song",
        ],
      };
    }

    // === FILESYSTEM COMMANDS ===
    if (cmd === "ls") {
      return {
        clear: false,
        lines: [
          "Desktop    Documents  Downloads  Movies",
          "Music      Pictures   Projects   Public",
          "readme.md  .git       .config    .local",
        ],
      };
    }

    if (cmd === "pwd") return { clear: false, lines: ["/Users/user11201"] };
    if (cmd === "whoami") return { clear: false, lines: ["user11201"] };

    if (cmd === "uname") {
      if (args[0] === "-a") {
        return { clear: false, lines: ["Darwin between-us 24.0.0 Darwin Kernel Version 24.0.0; root:xnu/RELEASE_ARM64 between-us"] };
      }
      return { clear: false, lines: ["Darwin"] };
    }

    if (cmd === "date") return { clear: false, lines: [new Date().toString()] };
    if (cmd === "echo") {
      const text = raw.slice(cmd.length).trim();
      const quoted = text.match(/^"([^"]*)"$|^'([^']*)'$/);
      return { clear: false, lines: [quoted ? quoted[1] ?? quoted[2] : joinArgs] };
    }

    if (cmd === "cat" && joinArgs === "readme.md") {
      return {
        clear: false,
        lines: [
          "# Between Us",
          "",
          "A personal macOS-inspired experience built with React.",
          "",
          "## Features",
          "- Draggable windows with glassmorphism",
          "- Dock with magnification",
          "- Finder, Terminal, Notes, Music, Settings",
          "- Live clock and menu bar",
        ],
      };
    }

    if (cmd === "cat" && joinArgs === ".git/config") {
      return {
        clear: false,
        lines: [
          "[core]",
          "  repositoryformatversion = 0",
          "  filemode = true",
          "  bare = false",
          "  logallrefupdates = true",
          "[remote \"origin\"]",
          "  url = https://github.com/aditya11201/between-us.git",
          "  fetch = +refs/heads/*:refs/remotes/origin/*",
          "[remote \"upstream\"]",
          "  url = https://github.com/gaminghackintosh/macweb.dev.git",
          "  fetch = +refs/heads/*:refs/remotes/upstream/*",
        ],
      };
    }

    if (cmd === "cat") {
      return { clear: false, lines: [`\x1b[31mcat: ${joinArgs}: No such file or directory\x1b[0m`] };
    }

    // === GIT ===
    if (cmd === "git" && args[0] === "log") {
      setGitLogRequested(true);
      return { clear: false, lines: ["Fetching commit history from GitHub..."] };
    }

    // === NEOFETCH (ПОЛНЫЙ) ===
    if (cmd === "neofetch") {
      const resolution = `${window.innerWidth}x${window.innerHeight}`;
      const uptime = Math.floor(performance.now() / 1000);
      const memory = (performance?.memory?.usedJSHeapSize 
        ? Math.round(performance.memory.usedJSHeapSize / 1048576) 
        : 128) + " MB";

      return {
        clear: false,
        lines: [
          "",
          " \x1b[38;5;39m                                     ,\x1b[0m                          \x1b[32muser11201\x1b[0m@\x1b[36mbetween-us\x1b[0m",
          " \x1b[38;5;39m                                    ;o\\\\\x1b[0m                         ─────────────────────────────",
          " \x1b[38;5;45m                                    ;Ob`.\x1b[0m                       OS:          \x1b[37mBetween Us 1.0.0\x1b[0m",
          " \x1b[38;5;45m                                   ;OOOOb`.\x1b[0m                     Kernel:      \x1b[37mbetween-us-core\x1b[0m",
          " \x1b[38;5;51m                                  ;OOOOOY\" )\x1b[0m                    Host:        \x1b[37mMacBook Pro (Simulated)\x1b[0m",
          " \x1b[38;5;51m                                 ;OOOO' ,%%)\x1b[0m                    Shell:       \x1b[37mzsh\x1b[0m",
          " \x1b[38;5;87m                             \\\\  /OOO ,%%%%,%\\\\\x1b[0m                 Runtime:     \x1b[37mReact 19 / V8\x1b[0m",
          " \x1b[38;5;87m                              |:  ,%%%%%%;%%/\x1b[0m                  Resolution:  \x1b[37m" + resolution + "\x1b[0m",
          " \x1b[38;5;123m                              ||,%%%%%%%%%%/\x1b[0m                   Theme:       \x1b[35mBetween Us Dark\x1b[0m",
          " \x1b[38;5;123m                              ;|%%%%%%%%%'/`-\"\"`.\x1b[0m             Engine:      \x1b[37mChromium Terminal\x1b[0m",
          " \x1b[38;5;159m                             /: %%%%%%%%'/ c$$$$.`.\x1b[0m            Memory:      \x1b[37m" + memory + "\x1b[0m",
          " \x1b[38;5;159m                `.______     \\\\ \\\\%%%%%%%'/.$$YF\"Y$: )\x1b[0m          Uptime:      \x1b[37m" + uptime + "s\x1b[0m",
          " \x1b[38;5;195m              _________ \"`..\\\\`o \\\\`%%' ,',$F,.   $F )\x1b[0m         Packages:    \x1b[37m1337 (npm)\x1b[0m",
          " \x1b[38;5;195m     ___,--\"\"'dOOO;,:%%`-._ o_,O_   ,'\"',d88)  '  )\x1b[0m",
          " \x1b[38;5;45m  -\"'. YOOOOOOO';%%%%%%%%%;`-O   )_     ,X888F   _/\x1b[0m",
          " \x1b[38;5;45m      \\\\ YOOOO',%%%%%%%%%%Y    \\\\__;`),-.  `\"\"F  ,'\x1b[0m",
          " \x1b[38;5;51m       \\\\ `\" ,%%%%%%%%%%,' _,-   \\\\-' \\\\_ `------'\x1b[0m",
          " \x1b[38;5;51m        \\\\_ %%%%',%%%%%_,-' ,;    ( _,-\\\\\x1b[0m",
          " \x1b[38;5;87m          `-.__`%%',-' .c$$'     |\\\\-_,-\\\\\x1b[0m",
          " \x1b[38;5;87m               `\"\"; ,$$$',md8oY  : `\\\\_,')\x1b[0m",
          " \x1b[38;5;123m                 ( ,$$$F `88888  ;   `--'\x1b[0m",
          " \x1b[38;5;123m                  \\\\`$$(    `\"\"' /\x1b[0m",
          " \x1b[38;5;159m                   \\\\`\"$$c'   _,'\x1b[0m",
          " \x1b[38;5;159m                    `.____,-'\x1b[0m",
          "",
          " \x1b[40m   \x1b[0m\x1b[41m   \x1b[0m\x1b[42m   \x1b[0m\x1b[43m   \x1b[0m\x1b[44m   \x1b[0m\x1b[45m   \x1b[0m\x1b[46m   \x1b[0m\x1b[47m   \x1b[0m",
          "",
        ],
      };
    }

    // === NEW INTERACTIVE COMMANDS ===
    if (cmd === "open") {
      if (!args[0]) return { clear: false, lines: ["\x1b[31mError:\x1b[0m Usage: open <app_name>"] };
      return { clear: false, lines: [openAppHelper(joinArgs)] };
    }

    if (cmd === "history") {
      if (cmdHistory.length === 0) return { clear: false, lines: ["No command history."] };
      return {
        clear: false,
        lines: cmdHistory.map((c, i) => `  ${cmdHistory.length - i}  ${c}`),
      };
    }

    if (cmd === "fortune") {
      return { clear: false, lines: [`\x1b[35m${FORTUNES[Math.floor(Math.random() * FORTUNES.length)]}\x1b[0m`] };
    }

    if (cmd === "cowsay") {
      const text = joinArgs || "Moo!";
      const maxLength = 40;
      const formatted = text.length > maxLength ? text.slice(0, maxLength) + "..." : text;
      return {
        clear: false,
        lines: [
          ` ${'_'.repeat(formatted.length + 2)}`,
          `< ${formatted} >`,
          ` ${'-'.repeat(formatted.length + 2)}`,
          "        \\   ^__^",
          "         \\  (oo)\\_______",
          "            (__)\\       )\\/\\",
          "                ||----w |",
          "                ||     ||",
        ],
      };
    }

    if (cmd === "matrix") {
      if (matrixInterval) {
        clearInterval(matrixInterval);
        setMatrixInterval(null);
        return { clear: false, lines: ["\x1b[31mMatrix effect stopped.\x1b[0m"] };
      }
      const id = setInterval(() => {
        setHistory(prev => [...prev, { type: "output", text: `\x1b[32m${randomMatrixString()}\x1b[0m` }]);
      }, 150);
      setMatrixInterval(id);
      return { clear: false, lines: ["\x1b[32mMatrix rain started. (Type 'matrix' again to stop)\x1b[0m"] };
    }

    if (cmd === "weather") {
      return { clear: false, lines: [
        `\x1b[36mWeather for Between Us:\x1b[0m`,
        `  ☀️  Temperature: 24°C`,
        `  🌬️  Wind: 12 km/h`,
        `  💧  Humidity: 45%`,
      ]};
    }

    if (cmd === "hi") {
      return { clear: false, lines: ["\x1b[33mHello! Welcome to the Between Us terminal! 🍏\x1b[0m"] };
    }

    // === FUN ASCII ART ===
    if (cmd === "figlet") {
      const text = joinArgs || "Hello";
      const frames = [
        "'     ('-. .-.   ('-.                                          (` .-') /`             _  .-')            _ .-') _   ",
        "'    ( OO )  / _(  OO)                                          \\`.( OO ),'            ( \\\\( -O )          ( (  OO) )  ",
        "'    ,--. ,--.(,------.,--.      ,--.      .-'),-----.       ,--./  .--.   .-'),-----. ,------.  ,--.     \\\\     .'_  ",
        "'    |  | |  | |  .---'|  |.-')  |  |.-') ( OO'  .-.  '      |      |  |  ( OO'  .-.  '|   /\\\\\\. ' |  |.-') ,\\\\`'--..._) ",
        "'    |   .|  | |  |    |  | OO ) |  | OO )/   |  | |  |      |  |   |  |, /   |  | |  ||  /  | | |  | OO )|  |  \\\\  ' ",
        "'    |       |(|  '--. |  |\\\\`-' | |  |\\\\`-' |\\\\_) |  |\\\\|  |      |  |.'.|  |_)\\\\_) |  |\\\\|  ||  |_.' | |  |\\\\`-' ||  |   ' | ",
        "'    |  .-.  | |  .--'(|  '---.'(|  '---.'  \\\\ |  | |  |      |         |    \\\\ |  | |  ||  .  '.'(|  '---.'|  |   / : ",
        "'    |  | |  | |  \\\\`---.|      |  |      |    \\\\`'  '-'  '      |   ,'.   |     \\\\`'  '-'  '|  |\\\\  \\\\  |      | |  '--'  / ",
        "'    \\\\`--' \\\\`--' \\\\`------'\\\\`------'  \\\\`------'      \\\\`-----'       '--'   '--'       \\\\`-----' \\\\`--' '--' \\\\`------' \\\\`-------'  ",
      ];
      return { clear: false, lines: frames };
    }

    if (cmd === "sl") {
      const frames = [
        "    ___________       ",
        "   /   |   |   \\      ",
        "  /    |   |    \\     ",
        " /     |   |     \\    ",
        "/______|___|______\\   ",
        "|      |   |      |   ",
        "|      |   |      |   ",
        "|______|___|______|   ",
        "   \\______________/   ",
      ];
      return { clear: false, lines: frames };
    }

    if (cmd === "tree") {
      return {
        clear: false,
        lines: [
          ".",
          "├── Desktop",
          "├── Documents",
          "│   ├── Projects",
          "│   └── Resume.pdf",
          "├── Downloads",
          "├── Music",
          "├── Pictures",
          "├── Projects",
          "│   ├── between-us",
          "│   └── portfolio",
          "└── Public",
        ],
      };
    }

    // === NETWORK COMMANDS ===
    if (cmd === "ping") {
      const host = args[0] || "localhost";
      return {
        clear: false,
        lines: [
          `PING ${host} (127.0.0.1): 56 data bytes`,
          `64 bytes from 127.0.0.1: icmp_seq=0 ttl=64 time=0.123 ms`,
          `64 bytes from 127.0.0.1: icmp_seq=1 ttl=64 time=0.045 ms`,
          `64 bytes from 127.0.0.1: icmp_seq=2 ttl=64 time=0.089 ms`,
          `--- ${host} ping statistics ---`,
          `3 packets transmitted, 3 packets received, 0% packet loss`,
        ],
      };
    }

    if (cmd === "wget") {
      const url = args[0] || "https://example.com";
      return {
        clear: false,
        lines: [
          `--2025-01-01 12:00:00--  ${url}`,
          `Resolving ${new URL(url).hostname}... 93.184.216.34`,
          `Connecting to ${new URL(url).hostname}:443... connected.`,
          `HTTP request sent, awaiting response... 200 OK`,
          `Length: 12345 (12K) [text/html]`,
          `Saving to: 'index.html'`,
          `index.html 100%[===================>]  12.34K  --.-KB/s`,
          `2025-01-01 12:00:01 (12.3 MB/s) - 'index.html' saved [12345/12345]`,
        ],
      };
    }

    if (cmd === "curl") {
      const url = args[0] || "https://api.github.com";
      return {
        clear: false,
        lines: [
          `*   Trying 140.82.121.6:443...`,
          `* Connected to api.github.com (140.82.121.6) port 443`,
          `* SSL connection using TLSv1.3 / AEAD-AES256-GCM-SHA384`,
          `> GET / HTTP/1.1`,
          `> Host: api.github.com`,
          `> User-Agent: curl/8.5.0`,
          `> Accept: */*`,
          `>`,
          `< HTTP/1.1 200 OK`,
          `< Server: GitHub API`,
          `< Content-Type: application/json; charset=utf-8`,
          `< Content-Length: 12345`,
          `* Connection #0 to host api.github.com left intact`,
        ],
      };
    }

    // === SYSTEM INFO COMMANDS ===
    if (cmd === "top") {
      const now = new Date().toLocaleTimeString();
      return {
        clear: false,
        lines: [
          `Processes: 42 total, 2 running, 40 sleeping, 0 zombie`,
          `CPU: 12% user, 8% sys, 80% idle`,
          `Memory: 16 GB total, 8.2 GB used, 7.8 GB free`,
          `Networks: 5 packets in, 3 packets out`,
          ``,
          `PID  COMMAND      %CPU  TIME     MEM  USER`,
          `1234 zsh         0.0   0:00.01  12M  user11201`,
          `5678 node        0.8   0:12.34  256M user11201`,
          `9012 react       0.2   0:04.56  128M user11201`,
        ],
      };
    }

    if (cmd === "df") {
      return {
        clear: false,
        lines: [
          `Filesystem     1K-blocks    Used Available Use% Mounted on`,
          `/dev/disk1s1   102400000 20480000  81920000  25% /`,
          `/dev/disk1s2   102400000 10240000  92160000  10% /home`,
          `tmpfs          16384000    204800  16179200   2% /tmp`,
        ],
      };
    }

    if (cmd === "du") {
      return {
        clear: false,
        lines: [
          `12K    ./Projects/between-us/src`,
          `8K     ./Projects/between-us/public`,
          `4K     ./Projects/between-us/assets`,
          `24K    ./Projects/between-us`,
          `16K    ./Documents/Projects`,
          `8K     ./Downloads`,
          `4K     ./Music`,
        ],
      };
    }

    if (cmd === "who") {
      return {
        clear: false,
        lines: [
          `user11201           tty1         2025-01-01 12:00`,
          `user11201           tty2         2025-01-01 13:30`,
        ],
      };
    }

    // === MUSIC PLAYBACK ===
    if (cmd === "play") {
      const available = `Available: ${MUSIC_CATALOG.map((song) => `${song.title} — ${song.artist}`).join(", ")}`;
      if (!joinArgs) {
        return { clear: false, lines: ["Usage: play <song title or artist>", available] };
      }
      const song = resolveSongQuery(MUSIC_CATALOG, joinArgs);
      if (!song) {
        return { clear: false, lines: [`\x1b[31mNo match for '${joinArgs}'\x1b[0m`, available] };
      }
      playSongById(song.id);
      armLyricFx(song.id);
      openAppHelper("music");
      return {
        clear: false,
        lines: [
          `\x1b[32m▶ Now playing:\x1b[0m ${song.artist} — ${song.title}`,
          "Floating lyrics on desktop · type 'lyrics' for full text",
        ],
      };
    }

    if (cmd === "stop" || cmd === "pause") {
      if (!activeSong) return { clear: false, lines: ["Nothing playing"] };
      pause();
      disarmLyricFx();
      return { clear: false, lines: ["⏸ Paused"] };
    }

    if (cmd === "lyrics") {
      const target = joinArgs ? resolveSongQuery(MUSIC_CATALOG, joinArgs) : activeSong;
      if (joinArgs && !target) {
        return {
          clear: false,
          lines: [
            `\x1b[31mNo match for '${joinArgs}'\x1b[0m`,
            `Available: ${MUSIC_CATALOG.map((song) => `${song.title} — ${song.artist}`).join(", ")}`,
          ],
        };
      }
      if (!target) return { clear: false, lines: ["No song playing — try: lyrics perfect"] };
      const lines = parseLRC(target.lyrics ?? "");
      if (!lines.length) return { clear: false, lines: [`(instrumental / no lyrics for ${target.title})`] };
      return {
        clear: false,
        lines: [
          `\x1b[36mLyrics — ${target.artist} — ${target.title}:\x1b[0m`,
          ...lines.map((line) => line.text),
        ],
      };
    }

    if (cmd === "clear") {
      setGitLogRequested(false);
      if (matrixInterval) {
        clearInterval(matrixInterval);
        setMatrixInterval(null);
      }
      return { clear: true, lines: [] };
    }

    return {
      clear: false,
      lines: [`\x1b[31m${cmd}: command not found\x1b[0m. Type 'help' for available commands.`],
    };
  };

  // ─── ОТПРАВКА КОМАНДЫ ──────────────────────────────────────────────

  const handleSubmit = () => {
    if (stage !== "terminal") return;
    const cmd = input.trim();
    if (!cmd) {
      setHistory(prev => [...prev, { type: "prompt", text: input }]);
      edit("");
      return;
    }

    const result = runCommand(cmd);

    if (result.clear) {
      setHistory([]);
    } else {
      setHistory((prev) => [
        ...prev,
        { type: "prompt", text: input },
        ...result.lines.map((t) => ({ type: "output", text: t })),
      ]);
    }

    setCmdHistory((prev) => [cmd, ...prev]);
    edit("");
  };

  function edit(value) {
    historyIndex.current = -1;
    setInput(value);
  }

  function handleKey(event) {
    if (stage !== "terminal" || event.nativeEvent.isComposing || event.altKey || event.shiftKey) return;
    const { key, ctrlKey, metaKey, currentTarget: field } = event;
    if (metaKey || ctrlKey) {
      if ((metaKey && key === "k") || (ctrlKey && key === "l")) {
        setHistory([]);
      } else if (ctrlKey && key === "c" && field.selectionStart === field.selectionEnd) {
        clearInterval(matrixInterval);
        setMatrixInterval(null);
        setHistory(prev => [...prev, { type: "prompt", text: input + "^C" }]);
        edit("");
      } else if (ctrlKey && (key === "a" || key === "e")) {
        const pos = key === "a" ? 0 : input.length;
        field.setSelectionRange(pos, pos);
      } else return;
    } else if (key === "Enter") {
      handleSubmit();
    } else if (key === "ArrowUp" || key === "ArrowDown") {
      const index = historyIndex.current;
      const next = index + (key === "ArrowUp" ? 1 : -1);
      if (next >= -1 && next < cmdHistory.length) {
        if (index === -1) draft.current = input;
        historyIndex.current = next;
        setInput(next === -1 ? draft.current : cmdHistory[next]);
      }
    } else return;
    event.preventDefault();
  }

  // ─── ANSI ПАРСЕР ────────────────────────────────────────────────────

  const renderLine = (text) => {
    const ansiColorMap = {
      '31': '#ff5f56', // red
      '32': '#27c93f', // green
      '33': '#ffbd2e', // yellow
      '34': '#0a84ff', // blue
      '35': '#bf5af2', // purple
      '36': '#5ac8fa', // cyan
      '37': '#f2f2f7', // white
      '0': undefined,
    };

    const ansiEscape = '\x1b';
    const segments = [];
    let currentColor = undefined;
    let buffer = '';

    for (let i = 0; i < text.length; i++) {
      if (text[i] === ansiEscape && text[i + 1] === '[') {
        const endIdx = text.indexOf('m', i + 2);
        if (endIdx === -1) {
          buffer += text[i];
          continue;
        }

        if (buffer.length > 0) {
          segments.push({ text: buffer, color: currentColor });
          buffer = '';
        }

        const code = text.slice(i + 2, endIdx); 
        currentColor = ansiColorMap[code] !== undefined ? ansiColorMap[code] : currentColor;

        i = endIdx;
        continue;
      }
      buffer += text[i];
    }

    if (buffer.length > 0) {
      segments.push({ text: buffer, color: currentColor });
    }

    return (
      <span>
        {segments.map((seg, idx) => (
          <span key={idx} style={seg.color ? { color: seg.color } : {}}>
            {seg.text}
          </span>
        ))}
      </span>
    );
  };

  const handleExitSurprise = () => {
    if (syncSessionActive || surpriseLyricArmedRef.current) {
      surpriseLyricArmedRef.current = false;
      syncSessionActiveRef.current = false;
      disarmLyricFx();
    }
    setSyncSessionActive(false);
    setUnifiedScene({ mode: "gift-box", windowIndex: -1, startTime: null });
    setStage("terminal");
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleCloseTerminal = () => {
    if (syncSessionActive || surpriseLyricArmedRef.current) {
      surpriseLyricArmedRef.current = false;
      syncSessionActiveRef.current = false;
      disarmLyricFx();
    }
    setSyncSessionActive(false);
    setUnifiedScene({ mode: "gift-box", windowIndex: -1, startTime: null });
    onClose?.();
  };

  const syncedAudio = isSyncedGiftStage && isSyncedSongActive ? (getAudioElement?.() ?? null) : null;
  const showGiftBoxPlayAudio = Boolean(
    isSyncedGiftStage
      && isSyncedSongActive
      && (playbackError || (!hasPlayedInSession && (!syncedAudio || syncedAudio.paused))),
  );
  const activeStageConfig = isCatStoryOverlay
    ? SURPRISE_LAUNCH_CONFIG["bonus-cat-story"]
    : SURPRISE_LAUNCH_CONFIG[stage] || null;
  const isStageActive = Boolean(activeStageConfig);

  return (
    <div className={`terminal-container${isStageActive ? " terminal-container--stage" : ""}`}>
      {/* Шапка окна macOS */}
      <div className="terminal-window-header" onPointerDown={(e) => !e.target.closest('.terminal-btn') && onTitlePointerDown(e)}>
        <div className="terminal-traffic-lights">
          <button type="button" className="terminal-btn terminal-btn--close" onClick={handleCloseTerminal} aria-label="Close Terminal window" title="Close Terminal window" />
          <button type="button" className="terminal-btn terminal-btn--minimize" onClick={onMinimize} aria-label="Minimize Terminal window" title="Minimize Terminal window" />
          <button type="button" className="terminal-btn terminal-btn--zoom" onClick={handleZoom} aria-label="Zoom Terminal window" title="Zoom Terminal window" />
        </div>
        <span className="terminal-window-title">{activeStageConfig?.title ?? ("~ — Simulated zsh — " + dimensions)}</span>
      </div>

      {stage === "anniversary-gift" ? (
        <>
          <div
            className={`terminal-ascii-slot${isCatStoryOverlay ? " terminal-ascii-slot--hidden" : ""}`}
            style={isCatStoryOverlay ? { display: "none" } : undefined}
          >
            <AnniversaryGiftCanvas
              onExit={handleExitSurprise}
              active={!isCatStoryOverlay}
              showPlayAudio={showGiftBoxPlayAudio}
              onPlayAudio={resumePlayback}
            />
          </div>
          {isCatStoryOverlay && (
            <CatStoryCanvas
              onExit={handleExitSurprise}
              songId={syncSongId}
              startTime={unifiedScene.startTime ?? BONUS_BASE_START_TIME}
            />
          )}
        </>
      ) : stage === "bonus-cat-story" ? (
        <CatStoryCanvas
          onExit={handleExitSurprise}
          runId={payload?.runId}
          songId={payload?.songId || BONUS_SONG_ID}
          startTime={Number.isFinite(payload?.startTime) ? payload.startTime : getBonusStartTime()}
        />
      ) : (
        /* Тело терминала */
        <div className="terminal-window-body" ref={bodyRef} onClick={() => {
          if (!window.getSelection()?.toString()) inputRef.current?.focus();
        }}>
          <div className="terminal-history-area">
            {history.map((entry, i) => (
              <div key={i} className="terminal-output-line">
                {entry.type === "prompt" ? (
                  <span>{prompt}{entry.text}</span>
                ) : (
                  renderLine(entry.text)
                )}
              </div>
            ))}
          </div>
          <CommandLine inputRef={inputRef} value={input} readOnly={stage === "launching"}
            onEdit={edit} onKeyDown={handleKey} />
        </div>
      )}
    </div>
  );
}
