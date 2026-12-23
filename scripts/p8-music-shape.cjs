// node scripts/p8-music-shape.cjs LOCAL_URL [webkit] [light], with Playwright on NODE_PATH.
// Compares positions and sizes with Music on macOS 26.5. The real library has one song, so repeated rows follow the first one.
// The real sidebar also has Home, iTunes Store and an account. They need Apple services, so the rows below them move up here.
// P8_SHOTS=dir saves screenshots.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const theme = process.argv.includes("light") ? "light" : "dark";
const engine = process.argv.includes("webkit") ? "webkit" : "chromium";
const shots = process.env.P8_SHOTS;
const TOLERANCE = 3;

// [name, selector, "box" or "text", expected]. Points from the window's top left corner.
const HOME = 32, STORE = 64;
const lights = [["close", 26], ["minimize", 49], ["zoom", 72]].map(([name, cx]) =>
  [`${name} button`, `.music-tl--${name}`, "box", { cx, cy: 26, width: 14, height: 14 }]);
const row = label => `.music-sidebar-item:has-text("${label}") >> nth=0`;
const sidebar = height => [
  ...lights,
  ["sidebar", ".music-sidebar", "box", { left: 8, top: 8, width: 200, height: height - 16 }],
  ...[["Search", 52], ["Radio", 116 - HOME], ["Recently Added", 180 - HOME], ["Artists", 212 - HOME], ["Albums", 244 - HOME],
    ["Songs", 276 - HOME], ["All Playlists", 404 - HOME - STORE]].flatMap(([label, top]) => [
    [`${label} row`, row(label), "box", { left: 18, top, width: 180, height: 32 }],
    [`${label} icon`, `${row(label)} >> .music-sidebar-icon svg`, "box", { cx: 46, cy: top + 16 }],
    [`${label} text`, `${row(label)} >> .music-sidebar-label`, "text", { left: 63, cy: top + 16 }],
  ]),
  ["Library title", ".music-sidebar-section-title >> nth=0", "text", { left: 24, cy: 170.5 - HOME }],
  ["Playlists title", ".music-sidebar-section-title >> nth=1", "text", { left: 24, cy: 394.5 - HOME - STORE }],
];
const toolbar = (title, right, sort = true) => [
  ["view title", ".music-toolbar-title", "text", { left: 228, cy: 26 }],
  ...(sort ? [["sort button", "[aria-label='Sort Options']", "box", { cx: right - 243, cy: 26, width: 36, height: 36 }]] : []),
  ["search field", ".music-find", "box", { left: right - 216, right: right - 9, cy: 26, height: 36 }],
  ["search text", ".music-find input", "box", { left: right - 183 }],
];
const player = (left, bottom) => [
  ["player", ".music-player", "box", { left, top: bottom - 73, width: 700, height: 54 }],
  ...[["Shuffle", 23], ["Previous song", 51], ["Play", 83], ["Next song", 115], ["More", 554], ["Lyrics", 599], ["Playing Next", 636], ["Volume", 673]].map(([name, x]) =>
    [`${name} button`, `.music-player [aria-label='${name}'] svg`, "box", { cx: left + x, cy: bottom - 46 }]),
  ["Repeat button", ".music-player [aria-label^=Repeat] svg", "box", { cx: left + 143, cy: bottom - 46 }],
  ["player artwork", ".music-now-playing-art", "box", { left: left + 166, top: bottom - 63, width: 34, height: 34 }],
  ["song title", ".music-now-playing-title", "text", { left: left + 208 }],
  ["progress line", ".music-progress input", "box", { left: left + 166, width: 406, cy: bottom - 23.5 }],
];
const grid = (top, art, columns, step) => [
  ["first artwork", ".music-card-art >> nth=0", "box", { left: 226, top: top + 10, width: art, height: art }],
  ["second artwork", ".music-card-art >> nth=1", "box", { left: 226 + step, top: top + 10 }],
  ["last artwork of the first row", `.music-card-art >> nth=${columns - 1}`, "box", { left: 226 + (columns - 1) * step, top: top + 10 }],
  ["first of the second row", `.music-card-art >> nth=${columns}`, "box", { left: 226 }],
  ["first title", ".music-card-title >> nth=0", "text", { left: 223, cy: top + 10 + art + 18 }],
];
const songs = [
  ["header row", ".music-table thead tr", "box", { left: 208, top: 52, height: 23 }],
  ...[["Title", 234], ["Time", 461], ["Artist", 520], ["Album", 645], ["Genre", 770]].map(([name, left]) =>
    [`${name} column`, `.music-table thead th:has-text("${name}")`, "box", { left }]),
  ["Time column end", ".music-table thead th:has-text('Time')", "box", { right: 520 }],
  ["Genre column end", ".music-table thead th:has-text('Genre')", "box", { right: 850 }],
  ["first row", ".music-table tbody tr >> nth=0", "box", { left: 208, top: 75, height: 22 }],
  ["second row", ".music-table tbody tr >> nth=1", "box", { top: 97, height: 22 }],
  ["tenth row", ".music-table tbody tr >> nth=9", "box", { top: 273, height: 22 }],
  ["first title", ".music-table tbody .music-track-main >> nth=0", "text", { left: 238, cy: 86 }],
  ["first artist", ".music-table tbody tr >> nth=0 >> td >> nth=3", "text", { left: 524 }],
];
const album = [
  ["back button", ".music-toolbar-back", "box", { cx: 234, cy: 26, width: 36, height: 36 }],
  ["search field", ".music-find", "box", { left: 764, right: 971, cy: 26, height: 36 }],
  ["artwork", ".music-detail-art", "box", { left: 248, top: 52, width: 270, height: 270 }],
  ["title", ".music-detail-title", "text", { left: 550, cy: 147 }],
  ["artist", ".music-detail-artist", "text", { left: 550, cy: 178 }],
  ["genre", ".music-detail-meta", "text", { left: 550, cy: 207 }],
  ["Play", ".music-detail-play", "box", { left: 550, top: 290, width: 130, height: 36 }],
  ["Shuffle", ".music-detail-shuffle", "box", { left: 690, top: 290, width: 130, height: 36 }],
  ["track row", ".music-track-row >> nth=0", "box", { top: 342, height: 54 }],
  ["track title", ".music-track-title >> nth=0", "text", { left: 292, cy: 369 }],
  ["track time", ".music-track-time >> nth=0", "text", { right: 891, cy: 369 }],
  ["track menu", ".music-track-row [aria-label^=More] svg >> nth=0", "box", { cx: 913, cy: 369 }],
];
const artistList = [
  ["view title", ".music-toolbar-title", "text", { left: 228, cy: 26 }],
  ["All Artists", ".music-artist-row >> nth=0", "box", { left: 218, top: 52, width: 280, height: 54 }],
  ["All Artists name", ".music-artist-name >> nth=0", "text", { left: 272, cy: 79 }],
  ["first artist", ".music-artist-row >> nth=1", "box", { left: 218, top: 106, width: 280, height: 54 }],
  ["artist list", ".music-artist-list", "box", { left: 208, right: 508.5 }],
];
const artistPage = right => [
  ["artist name", ".music-artist-heading", "text", { left: 549, cy: 81 }],
  ...[["play", 116.5], ["shuffle", 80.5]].map(([name, x]) =>
    [`${name} circle`, `.music-artist-${name}`, "box", { cx: right - x, cy: 81, width: 26, height: 26 }]),
  ["album artwork", ".music-artist-album-art >> nth=0", "box", { left: 539, top: 140, width: 117, height: 117 }],
  ["album title", ".music-artist-album-title >> nth=0", "text", { left: 540, cy: 307 }],
  ["artist's track", ".music-artist-track >> nth=0", "box", { top: 365, height: 55 }],
  ["artist's track title", ".music-artist-track .music-track-title >> nth=0", "text", { left: 573, cy: 392.5 }],
  ["artist's track time", ".music-artist-track .music-track-time >> nth=0", "text", { right: right - 90, cy: 392.5 }],
];
const searchEmpty = [
  ["search field", ".music-find", "box", { left: 372, right: 688, cy: 26, height: 36 }],
  ["magnifier", ".music-search-empty svg", "box", { cx: 594, cy: 258, width: 54 }],
  ["Searching Your Library", ".music-search-empty h1", "text", { cx: 594, cy: 323 }],
];
const searchResults = [
  ["Albums title", ".music-search-title >> nth=0", "text", { left: 248, cy: 77.5 }],
  ["first album", ".music-card-art >> nth=0", "box", { left: 248, top: 101, width: 174, height: 174 }],
  ["Songs title", ".music-search-title >> nth=1", "text", { left: 248, cy: 404.5 }],
  ["first song artwork", ".music-search-song img >> nth=0", "box", { left: 248, top: 436, width: 40, height: 40 }],
  ["first song", ".music-search-song >> nth=0", "box", { left: 248, top: 428, width: 308, height: 56 }],
];
const panel = [
  ["panel", ".music-panel", "box", { left: 980, top: 0, width: 258, height: 600 }],
  ["search field beside the panel", ".music-find", "box", { left: 764, right: 971 }],
];
const queue = [
  ["Continue Playing", ".music-panel-title", "text", { left: 996, cy: 70.5 }],
  ["Clear", ".music-panel-clear", "text", { right: 1223, cy: 71 }],
];
const noLyrics = [
  ["No Lyrics Available", ".music-panel-empty strong", "text", { cx: 1109, cy: 279 }],
  ["no lyrics text", ".music-panel-empty span", "text", { cx: 1109, cy: 312.5 }],
];
const volume = left => [
  ["volume slider", ".music-volume-slider", "box", { left: left + 597, right: left + 651, cy: 554 }],
];
const times = [
  ["elapsed", ".music-progress-time >> nth=0", "text", { left: 410, cy: 554 }],
  ["length", ".music-progress-time >> nth=1", "text", { right: 816, cy: 554 }],
];
const mini = [
  ["artwork", ".music-mini-info > :first-child", "box", { left: 16, top: 16, width: 42, height: 42 }],
  ["title", ".music-mini-info strong", "text", { left: 70, cy: 27 }],
  ["artist", ".music-mini-info span", "text", { left: 70, cy: 47 }],
  ["progress line", ".music-progress input", "box", { left: 16, right: 304, cy: 76.5 }],
  ["elapsed", ".music-progress-time >> nth=0", "text", { left: 16, cy: 91.5 }],
  ["remaining", ".music-progress-time >> nth=1", "text", { right: 303, cy: 91.5 }],
  ...[["Shuffle", 34], ["Previous song", 102], ["Play", 161], ["Next song", 217]].map(([name, cx]) =>
    [`${name} button`, `[aria-label='${name}'] svg`, "box", { cx, cy: 114 }]),
  ["Repeat button", "[aria-label^=Repeat] svg", "box", { cx: 286, cy: 114 }],
];
const miniTools = [
  ...lights,
  ...[["More", 149], ["Lyrics", 204], ["Playing Next", 239], ["Volume", 290]].map(([name, cx]) =>
    [`${name} button`, `[aria-label='${name}'] svg`, "box", { cx, cy: 26 }]),
];
const miniQueue = [
  ["panel", ".music-panel", "box", { left: 0, top: 146, width: 320, height: 600 }],
  ["Continue Playing", ".music-panel-title", "text", { left: 16, cy: 208.5 }],
  ["Clear", ".music-panel-clear", "text", { right: 304, cy: 209 }],
];

(async () => {
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({ args: ["--mute-audio"] }));
  const wrong = [], broken = [];
  let checked = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, deviceScaleFactor: 2, reducedMotion: "reduce", locale: "en-US" });
    await page.addInitScript(theme => localStorage.setItem("theme", theme), theme);
    await require("./drive-fixture.cjs")(page);
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await require("./enter-desktop.cjs")(page);
    await page.addStyleTag({ content: ".desktop__brightness-overlay { display: none !important; }" });
    page.setDefaultTimeout(6000);
    await page.getByRole("button", { name: "Launch Music app" }).click({ timeout: 8000 });
    const win = page.locator('[data-window-id="music"]');
    await win.locator(".music-table tbody tr").first().waitFor({ timeout: 8000 });
    const button = name => win.getByRole("button", { name, exact: true });
    const open = label => win.locator(row(label)).click();
    const away = () => page.mouse.move(5, 500);

    async function state(name, [width, height], checks, prepare) {
      try { await prepare?.(); } catch (error) { broken.push(`${name}: ${error.message.split("\n")[0]}`); }
      await page.waitForTimeout(250);
      if (shots) await win.screenshot({ path: `${shots}/${engine}-${theme}-${name}.png` });
      const box = await win.boundingBox();
      checked += 2;
      for (const [side, value] of [["width", width], ["height", height]]) {
        if (Math.abs(box[side] - value) > 0.5) wrong.push(`${name}: window ${side} is ${box[side]}, Music has ${value}`);
      }
      for (const [label, selector, kind, expected] of checks) {
        const target = win.locator(selector).first();
        const found = await target.count() && await target.evaluate((el, kind) => {
          let rect = el.getBoundingClientRect();
          if (kind === "text") {
            const range = document.createRange();
            range.selectNodeContents(el);
            rect = range.getBoundingClientRect();
          }
          if (!rect.width) return null;
          const origin = el.closest(".app-window").getBoundingClientRect();
          const left = rect.left - origin.left, top = rect.top - origin.top;
          return { left, top, width: rect.width, height: rect.height, right: left + rect.width, cx: left + rect.width / 2, cy: top + rect.height / 2 };
        }, kind);
        for (const [side, value] of Object.entries(expected)) {
          checked++;
          const actual = found?.[side];
          if (actual === undefined || Math.abs(actual - value) > TOLERANCE) {
            wrong.push(`${name}: ${label} ${side} is ${actual === undefined ? "missing" : actual.toFixed(1)}, Music has ${value}`);
          }
        }
      }
    }

    const load = async title => {
      await win.locator(".music-table tbody tr", { hasText: title }).dblclick();
      await page.waitForFunction(() => document.querySelector("audio:not([loop])").currentTime > 0, null, { timeout: 8000 });
      await button("Pause").click();
      await page.evaluate(() => { document.querySelector("audio:not([loop])").currentTime = 25; document.activeElement.blur(); });
      await away();
    };
    const full = [980, 600], wide = [1238, 600];
    await state("songs", full, [...sidebar(600), ...toolbar("Songs", 980), ...songs, ...player(244, 600)], () => load("Perfect"));
    await state("recently-added", full, [...toolbar("Recently Added", 980, false), ...grid(87, 162.5, 4, 190)], async () => { await open("Recently Added"); await away(); });
    await state("albums", full, [...toolbar("Albums", 980), ...grid(58, 162.5, 4, 190)], async () => { await open("Albums"); await away(); });
    await state("album", full, [...album, ...player(244, 600)], async () => { await win.locator(".music-card-main").first().click(); await away(); });
    await state("artists", full, [...artistList, ["Select an Artist", ".music-artist-empty", "text", { cx: 744.5, cy: 299.5 }]], async () => { await open("Artists"); await away(); });
    await state("artist", full, [...artistList, ...artistPage(980)], async () => { await win.locator(".music-artist-row").nth(1).click(); await away(); });
    await state("search", full, searchEmpty, async () => { await open("Search"); await away(); });
    await state("volume", full, volume(244), async () => { await button("Volume").click(); });
    await state("progress", full, times, async () => {
      const box = await win.boundingBox();
      await page.mouse.move(box.x + 620, box.y + 576);
    });
    await state("queue", wide, [...sidebar(600), ...panel, ...queue, ...player(244, 600)], async () => { await open("Songs"); await button("Playing Next").click(); await away(); });
    await state("no-lyrics", wide, [...panel, ...noLyrics], async () => { await load("Mangu"); await button("Lyrics").click(); await away(); });
    await state("panel-closed", wide, [...toolbar("Songs", 1238), ...songs, ...player(373, 600)], async () => { await button("Lyrics").click(); await away(); });
    await state("albums-wide", wide, grid(58, 177.5, 5, 204), async () => { await open("Albums"); await away(); });
    await state("search-results", wide, searchResults, async () => { await open("Search"); await win.locator(".music-find input").fill("e"); await away(); });
    await state("mini", [320, 146], mini, async () => { await button("Open MiniPlayer").click(); await away(); });
    await state("mini-hover", [320, 146], miniTools, async () => { await win.hover({ position: { x: 100, y: 45 } }); });
    await state("mini-queue", [320, 746], miniQueue, async () => { await button("Playing Next").click(); });
  } finally {
    await browser.close();
  }
  const lines = [...broken, ...wrong];
  if (lines.length) console.log(lines.join("\n"));
  console.log(`${engine} ${theme}: ${checked - wrong.length} of ${checked} measurements within ${TOLERANCE} px`);
  assert.equal(lines.length, 0);
})();
