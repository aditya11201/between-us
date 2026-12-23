import assert from "node:assert/strict";
import { test } from "node:test";
import { setupMusic } from "./testUtils/music.js";

const music = setupMusic();
const { browserWindow, document, find, all, byLabel, byText, texts, pick, mountMusic, playAt } = music;

const rows = () => all(".music-table tbody tr");
const playable = () => rows().filter(row => !row.hasAttribute("aria-disabled"));
const column = index => playable().map(row => row.cells[index].textContent);
const sorted = list => [...list].sort((a, b) => a.localeCompare(b));
const search = value => music.dom.fill(find(".music-find input"), value);
const stored = () => JSON.parse(browserWindow.localStorage.getItem("between-us.music.playlists"));
const key = (node, name, init) => music.act(async () => { music.dom.dispatch(node, "keydown", { key: name, ...init }); });

async function newPlaylist(name) {
  await music.section("All Playlists");
  await music.dom.click(byLabel("New Playlist"));
  const input = find('input[aria-label="Playlist name"]');
  if (name) await music.act(async () => { music.dom.setValue(input, name); });
  await key(input, "Enter");
}

test("Songs sorts by its headers and by the sort menu, and keeps songs without audio last", async () => {
  await mountMusic();
  const header = label => byText(".music-table th", label);
  assert.equal(header("Artist").getAttribute("aria-sort"), "ascending");
  assert.deepEqual(column(3), sorted(column(3)));

  await music.dom.click(header("Title").querySelector("button"));
  const titles = column(1);
  assert.deepEqual(titles, sorted(titles));
  await music.dom.click(header("Title").querySelector("button"));
  assert.equal(header("Title").getAttribute("aria-sort"), "descending");
  assert.equal(header("Artist").hasAttribute("aria-sort"), false);
  assert.deepEqual(column(1), titles.toReversed());

  await pick(byLabel("Sort Options"), "Time");
  await music.dom.click(byLabel("Sort Options"));
  assert.deepEqual(all('.music-menu [aria-checked="true"]').map(item => item.textContent), ["Time", "Descending"]);
  assert.equal(find('.music-menu [aria-checked="true"]').getAttribute("role"), "menuitemradio");
  await music.dom.click(byText(".music-menu button", "Ascending"));
  assert.ok(!find(".music-menu"));
  const seconds = column(2).map(time => time.split(":").reduce((sum, part) => sum * 60 + Number(part), 0));
  assert.deepEqual(seconds, seconds.toSorted((a, b) => a - b));

  const blocked = rows().map(row => row.hasAttribute("aria-disabled"));
  assert.equal(blocked.indexOf(true), playable().length);
  assert.ok(blocked.slice(playable().length).every(Boolean));
});

test("a song without audio cannot be played", async () => {
  const { audio, calls } = await mountMusic();
  const row = rows().find(item => item.getAttribute("aria-disabled") === "true");
  assert.ok(!row.querySelector("button.music-track-main"));
  await music.dom.doubleClick(row);
  await key(row, "Enter");
  await music.dom.click(row.querySelector('[aria-label^="More for"]'));
  for (const label of ["Play", "Play Next", "Play Last"]) assert.equal(byText(".music-menu button", label).disabled, true, label);
  assert.equal(calls.play, 0);
  assert.equal(audio.getAttribute("src"), null);
  assert.equal(music.player.activeSong, null);
});

test("rows keep one tab stop, arrow keys, Enter and a context menu", async () => {
  await mountMusic();
  const [first, second] = rows();
  assert.equal(all('.music-table tbody [tabindex="0"]').filter(node => node.tagName === "TR").length, 1);
  await music.act(async () => first.focus());
  await key(first, "ArrowDown");
  assert.equal(document.activeElement, second);
  assert.equal(second.getAttribute("aria-selected"), "true");
  assert.deepEqual([first.tabIndex, second.tabIndex], [-1, 0]);
  await key(second, "F10", { shiftKey: true });
  assert.ok(byText(".music-menu button", "Play Next"));
  await key(document.activeElement, "Escape");
  assert.equal(document.activeElement, second);
  await key(second, "Enter");
  assert.equal(music.player.activeSong.title, second.cells[1].textContent);
});

test("rows do not render again while a song plays", async () => {
  const { audio, emit } = await mountMusic();
  await playAt(audio, emit, 1);
  const reads = [];
  const song = music.player.librarySongs.at(-1);
  const { genre } = song;
  Object.defineProperty(song, "genre", { configurable: true, get: () => { reads.push(1); return genre; } });
  try {
    for (const seconds of [2, 3, 4]) {
      audio.currentTime = seconds;
      await music.act(async () => emit("timeupdate"));
    }
    assert.equal(music.player.currentTime, 4);
    assert.equal(reads.length, 0);
  } finally {
    Object.defineProperty(song, "genre", { configurable: true, enumerable: true, writable: true, value: genre });
  }
});

test("the toolbar field filters the open view and the album page plays", async () => {
  const { calls } = await mountMusic();
  await music.section("Albums");
  const cards = all(".music-card").length;
  const title = find(".music-card-title").textContent;
  await search(title);
  assert.ok(all(".music-card").length < cards);
  await music.dom.click(find(".music-card-main"));
  assert.equal(find(".music-detail-title").textContent, title);
  assert.equal(find(".music-find input").value, "");
  assert.match(find(".music-detail-footer").textContent, /^\d+ songs?, \d+ minutes?$/);
  await music.dom.click(find(".music-detail-play"));
  assert.equal(music.player.activeSong.album, title);
  assert.equal(calls.load > 0, true);

  // Back brings the filter back too.
  await music.dom.click(byLabel("Back"));
  assert.equal(find(".music-find input").value, title);
  await search("zzzz");
  assert.equal(find(".music-search-empty").textContent, "No Results for “zzzz”");
  await music.dom.click(byLabel("Clear search"));
  assert.equal(all(".music-card").length, cards);
});

test("Search finds albums and songs, and its titles open the view with the same text", async () => {
  await mountMusic();
  const title = playable()[0].cells[1].textContent;
  await music.section("Search");
  const input = find(".music-find input");
  assert.equal(document.activeElement, input);
  assert.equal(find(".music-search-empty h1").textContent, "Searching Your Library");
  await search(title);
  assert.deepEqual(texts(".music-search-title").map(text => text.trim()), ["Albums", "Songs"]);
  assert.equal(find(".music-search-song .music-track-main").textContent, title);
  await music.dom.doubleClick(find(".music-search-song"));
  assert.equal(music.player.activeSong.title, title);
  await music.dom.click(byText(".music-search-title button", "Songs "));
  assert.equal(find(".music-sidebar-item.active").textContent, "Songs");
  assert.equal(find(".music-find input").value, title);
  assert.deepEqual(column(1), [title]);
});

test("Artists shows the chosen artist, or all of them", async () => {
  await mountMusic();
  await music.section("Artists");
  assert.equal(find(".music-artist-empty").textContent, "Select an Artist");
  const names = texts(".music-artist-name");
  assert.equal(names[0], "All Artists");
  await music.dom.click(all(".music-artist-row")[2]);
  assert.deepEqual(texts(".music-artist-heading"), [names[2]]);
  await music.dom.click(find(".music-artist-play"));
  assert.equal(music.player.activeSong.artist, names[2]);
  await music.dom.click(all(".music-artist-row")[0]);
  assert.deepEqual(texts(".music-artist-heading"), names.slice(1));
});

test("the built-in playlists list every song and stay locked", async () => {
  await mountMusic();
  await music.section("All Playlists");
  assert.deepEqual(texts(".music-card-title"), ["It's About You", "My Sweeteners", "vit u"]);
  for (const [title, count] of [["It's About You", 6], ["My Sweeteners", 34], ["vit u", 50]]) {
    await music.section(title);
    assert.equal(find(".music-detail-title").textContent, title);
    assert.equal(all(".music-track-row").length, count);
    assert.ok(!find(".music-detail-title button"));
    await music.dom.click(byLabel("More for this playlist"));
    const items = texts(".music-menu button");
    assert.ok(!items.includes("Rename") && !items.includes("Delete"));
    await music.dom.click(byLabel("More for this playlist"));
    assert.ok(!find(".music-menu"));
  }
  assert.match(find(".music-detail-meta").textContent, /50 songs · Audio coming soon/);
  assert.equal(find(".music-detail-play").disabled, true);
});

test("playlists can be made, named, filled, emptied and deleted", async () => {
  await mountMusic();
  await newPlaylist();
  assert.equal(find(".music-detail-title").textContent, "New Playlist");
  await newPlaylist("Sample");
  assert.deepEqual(stored().map(playlist => playlist.name), ["New Playlist", "Sample"]);
  assert.equal(find(".music-sidebar-item.active").textContent, "Sample");

  // A name that is taken stays in the field with a message. Escape keeps the old name.
  await music.dom.click(find(".music-detail-title button"));
  let input = find('input[aria-label="Playlist name"]');
  await music.act(async () => { music.dom.setValue(input, "new playlist"); });
  await key(input, "Enter");
  assert.equal(find('[role="alert"]').textContent, "Playlist name already exists");
  await key(input, "Escape");
  assert.equal(find(".music-detail-title").textContent, "Sample");

  // Leaving the field saves.
  await pick(byLabel("More for this playlist"), "Rename");
  input = find('input[aria-label="Playlist name"]');
  await music.act(async () => { music.dom.setValue(input, "Sample mix"); });
  await music.act(async () => { input.blur(); });
  assert.equal(find(".music-detail-title").textContent, "Sample mix");
  assert.equal(find(".music-detail-empty").textContent, "No songs in this playlist yet");

  await music.section("Songs");
  const [first, second] = playable();
  await pick(first.querySelector('[aria-label^="More for"]'), "Add to Sample mix");
  await pick(second.querySelector('[aria-label^="More for"]'), "Add to Sample mix");
  await music.dom.click(first.querySelector('[aria-label^="More for"]'));
  assert.equal(byText(".music-menu button", "Add to Sample mix").disabled, true);
  assert.equal(byText(".music-menu button", "Remove from Playlist"), undefined);
  const names = [first, second].map(row => row.querySelector(".music-track-title").textContent);
  await music.section("Sample mix");
  assert.deepEqual(texts(".music-track-title"), names);
  await pick(find('.music-track-row [aria-label^="More for"]'), "Remove from Playlist");
  assert.deepEqual(texts(".music-track-title"), [names[1]]);
  assert.equal(stored()[1].songIds.length, 1);
  assert.deepEqual(Object.keys(stored()[1]), ["id", "name", "songIds", "createdAt", "updatedAt"]);

  const answers = [false, true];
  browserWindow.confirm = () => answers.shift();
  await pick(byLabel("More for this playlist"), "Delete");
  assert.equal(stored().length, 2);
  await pick(byLabel("More for this playlist"), "Delete");
  assert.deepEqual(stored().map(playlist => playlist.name), ["New Playlist"]);
  assert.equal(find(".music-sidebar-item.active").textContent, "All Playlists");
});

test("the volume button opens the slider, then mutes, and leaving closes it", async () => {
  const { audio } = await mountMusic();
  const slider = find(".music-volume-slider");
  assert.equal(slider.getAttribute("aria-label"), "Volume");
  await music.dom.click(byLabel("Volume"));
  assert.equal(audio.muted, false);
  await music.dom.click(byLabel("Mute"));
  assert.equal(audio.muted, true);
  await music.dom.click(byLabel("Unmute"));
  assert.equal(audio.muted, false);
  await music.act(async () => {
    find(".music-volume").dispatchEvent(new browserWindow.PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }));
  });
  assert.ok(byLabel("Volume"));

  // The keyboard reaches the closed slider, which opens it.
  await music.act(async () => slider.focus());
  assert.ok(byLabel("Mute"));
  await music.act(async () => slider.blur());
  assert.ok(byLabel("Volume"));
});

test("the queue panel plays, moves, removes and clears songs", async () => {
  const { audio, emit } = await mountMusic();
  await playAt(audio, emit, 1);
  await music.dom.click(byLabel("Playing Next"));
  const queue = () => texts(".music-queue-row strong");
  const songs = queue();
  assert.ok(songs.length > 3);
  const more = index => all(".music-queue-row")[index].querySelector("button");
  await pick(more(2), "Play Next");
  assert.deepEqual(queue().slice(0, 3), [songs[2], songs[0], songs[1]]);
  await pick(more(0), "Play Last");
  assert.equal(queue().at(-1), songs[2]);
  await pick(more(0), "Remove from Queue");
  assert.equal(queue()[0], songs[1]);
  assert.equal(find(".music-panel").hasAttribute("aria-description"), false);
  await music.dom.click(byLabel("Shuffle"));
  assert.equal(find(".music-panel").getAttribute("aria-description"), "Shuffle is on");
  const [next] = queue();
  await key(all(".music-queue-row")[0], "Enter");
  assert.equal(music.player.activeSong.title, next);
  await music.dom.click(find(".music-panel-clear"));
  assert.equal(find(".music-panel-empty").textContent, "There’s no music in the queue.");
  assert.equal(find(".music-panel-clear").disabled, true);
});

test("lyrics mark the current line and go to the line that is clicked", async () => {
  const { audio, emit } = await mountMusic();
  await playAt(audio, emit, 1);
  await music.dom.click(byLabel("Lyrics"));
  const lines = all(".music-lyric-line");
  assert.equal(lines.length, music.player.lyricLines.length);
  await music.dom.click(lines[5]);
  assert.ok(Math.abs(audio.currentTime - music.player.lyricLines[5].time) < 0.05);
  assert.deepEqual(all('.music-lyric-line[aria-current="true"]'), [lines[5]]);
  assert.equal(find('[aria-live="polite"].music-lyric-live').textContent, lines[5].textContent);

  const silent = music.player.librarySongs.find(song => song.src && !song.lyrics);
  await music.act(async () => music.player.handleCardSelect(silent.id));
  assert.equal(find(".music-panel-empty strong").textContent, "No Lyrics Available");
});

test("Go to Current Song selects its row in Songs", async () => {
  const { audio, emit } = await mountMusic();
  await playAt(audio, emit, 1);
  const { title } = music.player.activeSong;
  await search("zzzz");
  await music.section("Radio");
  await pick(byLabel("More"), "Go to Current Song");
  const row = rows().find(item => item.getAttribute("aria-selected") === "true");
  assert.equal(row.cells[1].textContent, title);
  assert.equal(document.activeElement, row);
});
