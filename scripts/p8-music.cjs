// node scripts/p8-music.cjs LOCAL_URL [webkit], with Playwright on NODE_PATH.
// P8_SHOTS=dir saves screenshots.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const shots = process.env.P8_SHOTS;
const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} instead of ${expected}`);

async function start(page, errors) {
  page.on("pageerror", error => errors.push(error.message));
  await require("./drive-fixture.cjs")(page);
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  page.setDefaultTimeout(8000);
  await page.getByRole("button", { name: "Launch Music app" }).click();
  const win = page.locator('[data-window-id="music"]');
  const button = name => win.getByRole("button", { name, exact: true });
  await win.locator(".music-table tbody tr").first().waitFor();
  return {
    win, button,
    music: win.locator(".music"),
    rect: () => win.evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    }),
    opacity: selector => win.locator(selector).evaluate(el => Number(getComputedStyle(el).opacity)),
    settled: () => page.waitForTimeout(450),
    away: () => page.mouse.move(5, 500),
    section: name => win.locator(`.music-sidebar-item:has-text("${name}")`).first().click(),
    // A menu in the menu bar, or the one that a button in Music opens.
    menu: async (opener, item) => {
      await (typeof opener === "string" ? page.getByRole("button", { name: opener, exact: true }) : opener).click();
      await page.locator("[role=menuitem], [role=menuitemradio], [role=menuitemcheckbox]").getByText(item, { exact: true }).click();
    },
  };
}

async function verifySwitch(page, engine) {
  const errors = [];
  const { win, button, music, rect, opacity, settled, away, menu } = await start(page, errors);
  const shot = async name => shots && win.screenshot({ path: `${shots}/${engine}-${name}.png` });
  const isMini = () => music.evaluate(el => el.classList.contains("music-mini"));

  // Play from the middle of the list, so the queue has songs before and after.
  await button("Volume").click();
  await button("Mute").click();
  assert.ok(await button("Unmute").isVisible());
  await win.locator(".music-table tbody tr").nth(2).dblclick();
  await page.waitForFunction(() => document.querySelector("audio:not([loop])").currentTime > 0.2);
  await page.evaluate(() => {
    const audio = document.querySelector("audio:not([loop])");
    audio.currentTime = 40;
    window.media = { audio, events: [] };
    for (const type of ["pause", "emptied", "loadstart", "seeking"]) audio.addEventListener(type, () => window.media.events.push(type));
  });
  // WebKit's media clock stands still for about 300 ms after a seek.
  await page.waitForFunction(() => window.media.audio.currentTime > 40.8);
  const media = () => page.evaluate(() => ({
    same: window.media.audio === document.querySelector("audio:not([loop])"),
    time: window.media.audio.currentTime, paused: window.media.audio.paused, events: [...window.media.events],
    playing: [...document.querySelectorAll("audio, video")].filter(el => !el.paused).length,
    clock: performance.now(),
  }));
  await page.evaluate(() => { window.media.events.length = 0; });
  const audible = async (before, message) => {
    const now = await media();
    assert.ok(now.same && !now.paused, message);
    assert.deepEqual(now.events, [], message);
    assert.equal(now.playing, 1, `${message}: two sounds`);
    near(now.time - before.time, (now.clock - before.clock) / 1000, 0.25, `${message}: song position`);
  };

  // The queue opens beside the content. The window grows for it, once, to the right.
  const small = await rect();
  assert.deepEqual([small.width, small.height], [980, 600]);
  let before = await media();
  await button("Playing Next").click();
  await settled();
  const full = await rect();
  assert.deepEqual([full.width, full.height], [1238, 600]);
  assert.equal(await button("Playing Next").getAttribute("aria-pressed"), "true");
  const queue = () => win.locator(".music-queue-row").evaluateAll(rows => rows.map(row => row.textContent));
  const songs = await queue();
  assert.ok(songs.length >= 2);
  await button("Lyrics").click();
  await settled();
  assert.deepEqual(await rect(), full);
  assert.equal(await win.locator(".music-panel").count(), 1);
  assert.equal(await win.locator(".music-queue-row").count(), 0);
  await button("Playing Next").click();
  await settled();
  await audible(before, "opening panels");
  console.log("PASS queue and lyrics panels widen the window once");

  // Records what is on screen in each frame of the switch.
  const record = press => win.evaluate((el, press) => new Promise(resolve => {
    const frames = [];
    const begin = performance.now();
    const read = () => {
      const style = getComputedStyle(el);
      return {
        at: performance.now() - begin, opacity: Number(style.opacity), scale: Number(style.scale) || 1,
        width: el.offsetWidth, height: el.offsetHeight,
        mini: el.querySelector(".music").classList.contains("music-mini"),
        x: new DOMMatrix(style.transform).e,
      };
    };
    el.querySelector(`[aria-label="${press}"]`).click();
    requestAnimationFrame(function sample() {
      frames.push(read());
      if (performance.now() - begin < 600) requestAnimationFrame(sample);
      else resolve(frames);
    });
  }), press);
  const checkSwap = (frames, from, to, message) => {
    const visible = frames.filter(frame => frame.opacity > 0.01);
    for (const frame of visible) {
      const size = frame.mini ? [320, 146] : [full.width, full.height];
      near(frame.width, size[0], 1, `${message}: width while visible`);
      near(frame.height, size[1], 1, `${message}: height while visible`);
      if (frame.opacity > 0.99 && frame.mini === to) near(frame.x, frames.at(-1).x, 1, `${message}: position while visible`);
    }
    assert.ok(visible.some(frame => frame.mini === from && frame.opacity < 0.9), `${message}: no fade`);
    assert.ok(frames.some(frame => frame.opacity <= 0.01), `${message}: no gap`);
    const gone = frames.find(frame => frame.opacity <= 0.01).at;
    const shown = frames.find(frame => frame.mini === to && frame.opacity > 0.99).at;
    console.log(`${message}: gone after ${Math.round(gone)} ms, shown after ${Math.round(shown)} ms`);
    assert.ok(gone > 90 && gone < 260, `${message}: fade took ${gone}`);
    assert.ok(shown - gone > 40 && shown < 420, `${message}: shown after ${shown}`);
    assert.equal(frames.at(-1).opacity, 1);
  };

  await away();
  await shot("full");
  before = await media();
  checkSwap(await record("Open MiniPlayer"), false, true, "to MiniPlayer");
  await audible(before, "to MiniPlayer");
  let mini = await rect();
  assert.deepEqual([mini.width, mini.height], [320, 146]);
  near(mini.x + mini.width / 2, full.x + full.width / 2, 1, "first position is centred");
  assert.ok(mini.y > full.y && mini.y < full.y + full.height / 2);

  // At rest: song and progress. Under the pointer: window and toolbar buttons.
  await away();
  await settled();
  await shot("mini");
  assert.equal(await opacity(".music-mini-info"), 1);
  assert.equal(await opacity(".music-traffic-lights"), 0);
  assert.equal(await opacity(".music-mini-tools"), 0);
  const times = await win.locator(".music-progress-time").allInnerTexts();
  assert.match(times[0], /^0:4\d$/);
  assert.match(times[1], /^−\d:\d\d$/);
  const seconds = text => text.replace("−", "").split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
  const length = await page.evaluate(() => window.media.audio.duration);
  near(seconds(times[0]) + seconds(times[1]), length, 2, "elapsed and remaining add up");
  await page.mouse.move(mini.x + 100, mini.y + 45);
  await settled();
  await shot("mini-hover");
  assert.equal(await opacity(".music-mini-info"), 0);
  assert.equal(await opacity(".music-traffic-lights"), 1);
  assert.equal(await opacity(".music-mini-tools"), 1);
  console.log("PASS MiniPlayer size, remaining time and hover controls");

  // Its panels open downwards and leave the place and the full window alone.
  before = await media();
  await button("Playing Next").click();
  await settled();
  const tall = await rect();
  assert.deepEqual([tall.width, tall.height], [320, 746]);
  assert.deepEqual(await queue(), songs);
  await button("Lyrics").click();
  await settled();
  assert.equal(await win.locator(".music-lyric-line[aria-current=true]").count(), 1);
  await shot("mini-lyrics");
  await button("Lyrics").click();
  await settled();
  assert.deepEqual(await rect(), mini);
  await audible(before, "MiniPlayer panels");
  console.log("PASS MiniPlayer panels open downwards and close to the same place");

  // Drag it away. Escape puts it back.
  await page.mouse.move(mini.x + 100, mini.y + 45);
  await page.mouse.down();
  await page.mouse.move(mini.x + 200, mini.y + 145, { steps: 4 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await settled();
  near((await rect()).x, mini.x, 1, "Escape cancels the drag");
  await page.mouse.move(mini.x + 100, mini.y + 45);
  await page.mouse.down();
  await page.mouse.move(mini.x + 370, mini.y + 330, { steps: 6 });
  await page.mouse.up();
  await settled();
  mini = await rect();

  before = await media();
  checkSwap(await record("Zoom Music"), true, false, "to full window");
  await audible(before, "to full window");
  assert.deepEqual(await rect(), full);
  assert.deepEqual(await queue(), songs);

  // The Window menu names the way back, and the MiniPlayer returns to where it was left.
  await menu("Window", "Switch to MiniPlayer");
  await settled();
  assert.ok(await isMini());
  assert.deepEqual(await rect(), mini);
  await menu("Window", "Switch from MiniPlayer");
  await settled();
  assert.equal(await isMini(), false);
  assert.deepEqual(await rect(), full);
  await button("More").click();
  const above = await page.locator(".music-menu").evaluate(el => el.getBoundingClientRect().bottom);
  assert.ok(above <= (await win.locator(".music-player").boundingBox()).y + 1, "the player's menu opens above it");
  await page.keyboard.press("Escape");
  await menu(button("More"), "Switch to MiniPlayer");
  await settled();
  assert.ok(await isMini());
  await page.mouse.move(mini.x + 100, mini.y + 45);
  await menu(button("More"), "Switch from MiniPlayer");
  await settled();
  assert.deepEqual(await rect(), full);
  console.log("PASS both positions are remembered, queue and panel stay, menus switch");

  // Tiled before, tiled after. A Song menu command also leaves the MiniPlayer.
  await menu("Window", "Tile Right");
  await settled();
  const tiled = await rect();
  await button("Open MiniPlayer").click();
  await settled();
  assert.deepEqual(await rect(), mini);
  await page.mouse.move(mini.x + 100, mini.y + 45);
  await button("Zoom Music").click();
  await settled();
  assert.deepEqual(await rect(), tiled);
  await menu("Window", "Return to Previous Size");
  await settled();
  await button("Open MiniPlayer").click();
  await settled();
  await menu("Song", "Albums");
  await settled();
  assert.equal(await isMini(), false);
  assert.ok(await win.locator(".music-sidebar-item.active", { hasText: "Albums" }).isVisible());

  // Two quick presses are one switch, and the window never stays hidden.
  // The second press goes in while the window is visibly fading. A timer can fire after the switch on a busy machine.
  await win.evaluate(el => new Promise(resolve => {
    const toggle = el.querySelector('[aria-label="Open MiniPlayer"]');
    toggle.click();
    toggle.click();
    requestAnimationFrame(function press() {
      const opacity = Number(getComputedStyle(el).opacity);
      if (opacity === 1) return requestAnimationFrame(press);
      toggle.click();
      resolve();
    });
  }));
  await page.waitForTimeout(700);
  assert.ok(await isMini());
  assert.equal(await opacity(":scope"), 1);
  await audible(await media(), "after every switch");

  // Keyboard users see the hidden buttons as soon as one has focus.
  await away();
  await button("Pause").focus();
  if (engine === "chromium") {
    for (let i = 0; i < 12 && !(await button("Lyrics").evaluate(el => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await settled();
    assert.equal(await opacity(".music-mini-tools"), 1);
    await page.keyboard.press("Enter");
    await settled();
    assert.equal((await rect()).height, 746);
    await page.keyboard.press("Enter");
    await settled();
    assert.equal((await rect()).height, 146);
  }
  await button("Zoom Music").evaluate(el => el.click());
  await settled();
  assert.equal(await isMini(), false);
  console.log("PASS tiled window, green button, Song menu, double press and keyboard");

  await page.emulateMedia({ reducedMotion: "reduce" });
  const instant = await record("Open MiniPlayer");
  assert.ok(instant.every(frame => frame.opacity === 1 && frame.scale === 1));
  assert.ok(instant.slice(2).every(frame => frame.mini && frame.width === 320));
  assert.deepEqual(errors, []);
  console.log("PASS Reduce Motion switches at once");
}

async function verifyViews(page, engine) {
  const errors = [];
  const { win, button, rect, opacity, settled, away, section, menu } = await start(page, errors);
  const audio = read => page.evaluate(`(() => { const audio = document.querySelector("audio:not([loop])"); return ${read}; })()`);
  const column = async index => win.locator(`.music-table tbody tr:not([aria-disabled=true]) td:nth-child(${index})`).allInnerTexts();
  const sorted = list => [...list].sort((a, b) => a.localeCompare(b));

  // Sorting: by Artist first, then by header and by menu, and songs without audio stay last.
  assert.deepEqual(await column(4), sorted(await column(4)));
  await win.locator("thead").getByText("Title", { exact: true }).click();
  const titles = await column(2);
  assert.equal(titles.length, 6);
  assert.deepEqual(titles, sorted(titles));
  assert.equal(await win.locator("th:has-text('Title')").getAttribute("aria-sort"), "ascending");
  await menu(button("Sort Options"), "Descending");
  assert.deepEqual(await column(2), sorted(titles).reverse());
  await menu(button("Sort Options"), "Time");
  await menu(button("Sort Options"), "Ascending");
  const minutes = (await column(3)).map(text => text.trim().split(":").reduce((sum, part) => sum * 60 + Number(part), 0));
  assert.ok(minutes.every(Boolean));
  assert.deepEqual(minutes, [...minutes].sort((a, b) => a - b));
  const states = await win.locator(".music-table tbody tr").evaluateAll(rows => rows.map(row => row.getAttribute("aria-disabled") === "true"));
  assert.ok(states.length > 80);
  assert.deepEqual(states, [...states].sort((a, b) => a - b));
  await win.locator(".music-table tbody tr[aria-disabled=true]").first().dblclick({ force: true });
  await page.waitForTimeout(300);
  assert.equal(await audio("audio.getAttribute('src')"), null);
  console.log("PASS sorting, and songs without audio do not play");

  // The filter, then an album from the grid.
  const find = win.locator(".music-find input");
  await find.fill("Risk");
  assert.equal(await win.locator(".music-table tbody tr:not([aria-disabled=true])").count(), 1);
  await find.fill("");
  await section("Albums");
  await win.locator(".music-card-main").first().click();
  await win.locator(".music-detail-title").waitFor();
  await win.locator(".music-detail-play").click();
  await page.waitForFunction(() => document.querySelector("audio:not([loop])").currentTime > 0.1);
  await button("Volume").click();
  await button("Mute").click();
  assert.equal(await audio("audio.muted"), true);
  await win.locator(".music-volume-slider").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await audio("audio.muted"), false);
  await button("Mute").click();
  await page.evaluate(() => document.activeElement.blur());
  await away();
  await settled();
  assert.ok(await button("Lyrics").isVisible());
  assert.ok(await button("Playing Next").isVisible());
  assert.ok(await button("Volume").isVisible());
  await win.locator(".music-toolbar-back").click();
  await win.locator(".music-card-main").first().waitFor();
  console.log("PASS filter, album page, volume");

  // Artists: a list, and the chosen artist beside it.
  await section("Artists");
  await win.locator(".music-artist-empty").waitFor();
  const name = await win.locator(".music-artist-name").nth(1).innerText();
  await win.locator(".music-artist-row").nth(1).click();
  assert.equal(await win.locator(".music-artist-heading").innerText(), name);
  await win.locator(".music-artist-row").first().click();
  assert.equal(await win.locator(".music-artist-heading").count(), 6);

  // Search finds albums and songs, and a song plays from there.
  await section("Search");
  await win.locator(".music-search-empty").waitFor();
  assert.ok(await find.evaluate(el => el === document.activeElement));
  await page.keyboard.type("perfect");
  assert.equal(await win.locator(".music-search-song").count(), 1);
  await find.fill("zzzz");
  await win.getByText("No Results for “zzzz”").waitFor();
  await find.fill("perfect");
  await win.locator(".music-search-song").first().dblclick();
  await page.waitForFunction(() => document.querySelector(".music-now-playing-title")?.textContent === "Perfect");
  console.log("PASS artists and search");

  // Lyrics: the current line follows the song, and a click on a line goes there.
  await page.waitForFunction(() => document.querySelector("audio:not([loop])").currentTime > 0.1);
  await button("Lyrics").click();
  await win.locator(".music-lyric-line").nth(8).click();
  await page.waitForFunction(() => {
    const lines = [...document.querySelectorAll(".music-lyric-line")];
    return lines.findIndex(line => line.getAttribute("aria-current") === "true") === 8;
  });
  assert.ok(await audio("audio.currentTime") > 5);
  await settled();
  const inside = await win.locator(".music-lyric-line[aria-current=true]").evaluate(el => {
    const line = el.getBoundingClientRect(), panel = el.closest(".music-panel").getBoundingClientRect();
    return line.top > panel.top && line.bottom < panel.bottom;
  });
  assert.ok(inside, "current line is in view");
  await button("Lyrics").click();
  console.log("PASS lyrics follow the song and seek");

  // Playlists: create, name, add, remove, delete.
  await section("All Playlists");
  const cards = await win.locator(".music-card").count();
  await button("New Playlist").click();
  const field = win.getByRole("textbox", { name: "Playlist name" });
  await field.fill("Sample mix");
  await field.press("Enter");
  await win.locator(".music-sidebar-item:has-text('Sample mix')").waitFor();
  await section("Songs");
  await win.locator(".music-table tbody tr").nth(1).hover();
  await menu(win.getByRole("button", { name: /^More for / }).first(), "Add to Sample mix");
  await section("Sample mix");
  assert.equal(await win.locator(".music-track-row").count(), 1);
  await menu(win.getByRole("button", { name: /^More for (?!this)/ }).first(), "Remove from Playlist");
  assert.equal(await win.locator(".music-track-row").count(), 0);
  page.once("dialog", dialog => dialog.accept());
  await menu(button("More for this playlist"), "Delete");
  await section("All Playlists");
  assert.equal(await win.locator(".music-card").count(), cards);
  console.log("PASS playlists can be made, named, filled, emptied and deleted");

  // Half a screen: everything stays inside, play and volume stay reachable.
  await section("Songs");
  await menu("Window", "Tile Left");
  await settled();
  assert.equal((await rect()).width, 720);
  for (const panel of [null, "Playing Next"]) {
    if (panel) await button(panel).click();
    await settled();
    assert.equal((await rect()).width, 720);
    const outside = await win.evaluate(el => {
      const frame = el.getBoundingClientRect();
      return [...el.querySelectorAll(".music-player button, .music-find, .music-toolbar button, .music-panel button")].filter(item => {
        const box = item.getBoundingClientRect();
        return box.width && (box.left < frame.left || box.right > frame.right + 1);
      }).map(item => item.getAttribute("aria-label") ?? item.className);
    });
    assert.deepEqual(outside, []);
    for (const label of [/^(Play|Pause)$/, /^(Volume|Mute|Unmute)$/]) await win.locator(".music-player").getByRole("button", { name: label }).first().click({ trial: true });
  }
  assert.deepEqual(errors, []);
  console.log("PASS half screen window");
}

(async () => {
  const engine = process.argv[3] === "webkit" ? "webkit" : "chromium";
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({ args: ["--mute-audio"] }));
  const open = async () => (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference", locale: "en-US" })).newPage();
  try {
    await verifySwitch(await open(), engine);
    await verifyViews(await open(), engine);
  } finally {
    await browser.close();
  }
})();
