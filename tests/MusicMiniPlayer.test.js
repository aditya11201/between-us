import assert from "node:assert/strict";
import { test } from "node:test";
import { setupMusic } from "./testUtils/music.js";

const music = setupMusic();
const { browserWindow, find, all, byLabel, byText, texts, openMenu, choose, pick, windowSize, mountMusic, playAt } = music;
const times = () => texts(".music-progress-time");
const queueIds = () => music.player.upcoming.map(song => song.id);

test("going to the MiniPlayer and back leaves the audio session, queue and section alone", async () => {
  const { audio, calls, emit } = await mountMusic();
  await playAt(audio, emit, 83);
  const last = music.player.upcoming.at(-1);
  await music.act(async () => music.player.changeQueue("next", last));
  const queue = queueIds();
  assert.equal(queue[0], last.id);
  await music.section("Albums");
  await music.dom.click(byLabel("Playing Next"));

  const before = { ...calls };
  const songId = music.player.activeId;
  const fullSize = windowSize();
  assert.deepEqual(times(), ["1:23", "3:33"]);

  await music.dom.click(byLabel("Open MiniPlayer"));
  assert.deepEqual(windowSize(), ["320px", "146px"]);
  assert.deepEqual(times(), ["1:23", "\u22122:10"]);

  await pick(byLabel("More"), "Switch from MiniPlayer");
  assert.deepEqual(windowSize(), fullSize);
  assert.deepEqual(times(), ["1:23", "3:33"]);

  assert.equal(find("audio"), audio);
  assert.deepEqual(calls, before);
  assert.equal(audio.paused, false);
  assert.equal(audio.currentTime, 83);
  assert.equal(music.player.activeId, songId);
  assert.deepEqual(queueIds(), queue);
  assert.equal(find(".music-sidebar-item.active").textContent, "Albums");
  assert.equal(byLabel("Playing Next").getAttribute("aria-pressed"), "true");
  assert.equal(all(".music-queue-row").length, queue.length);
});

test("the Window menu names the switch after the window that shows", async () => {
  await mountMusic();
  const fullSize = windowSize();

  await choose("Window", "Switch to MiniPlayer");
  assert.deepEqual(windowSize(), ["320px", "146px"]);

  const labels = (await openMenu("Window")).map(node => node.textContent);
  assert.ok(!labels.includes("Switch to MiniPlayer"));
  await music.dom.click(find('.menuBar__left button[aria-label="Window"]'));
  await choose("Window", "Switch from MiniPlayer");
  assert.deepEqual(windowSize(), fullSize);

  await choose("Window", "Switch to MiniPlayer");
  await choose("Song", "Artists");
  assert.deepEqual(windowSize(), fullSize);
  assert.ok(find('section[aria-label="Artists"]'));
});

test("the green button swaps windows from the MiniPlayer and still zooms the full window", async () => {
  const { audio, emit } = await mountMusic();
  await playAt(audio, emit, 1);
  const fullSize = windowSize();
  await music.dom.click(byLabel("Open MiniPlayer"));

  const shell = find(".app-window");
  const finishers = [];
  shell.getAnimations = () => [];
  shell.animate = () => ({ finished: new Promise(resolve => finishers.push(resolve)), cancel() {} });

  await music.dom.click(byLabel("Zoom Music"));
  assert.equal(finishers.length, 1);
  assert.deepEqual(windowSize(), ["320px", "146px"]);
  await music.act(async () => finishers[0]());
  assert.deepEqual(windowSize(), fullSize);
  await music.act(async () => finishers[1]());

  await music.dom.click(byLabel("Zoom Music"));
  assert.equal(finishers.length, 2);
  assert.equal(windowSize()[0], `${browserWindow.innerWidth}px`);
});

test("the full window and the MiniPlayer each keep their own panel", async () => {
  browserWindow.happyDOM.setViewport({ width: 1600, height: 1000 });
  const { audio, emit } = await mountMusic();
  await playAt(audio, emit, 1);
  assert.deepEqual(windowSize(), ["980px", "600px"]);

  // The first panel widens the window. Another panel or none leaves it.
  await choose("Song", "Playing Next");
  assert.deepEqual(windowSize(), ["1238px", "600px"]);
  assert.ok(find('.music-panel[aria-label="Playing Next"]'));
  await music.dom.click(byLabel("Lyrics"));
  assert.equal(all(".music-panel").length, 1);
  assert.ok(find('.music-panel[aria-label="Lyrics"]'));
  assert.deepEqual(windowSize(), ["1238px", "600px"]);

  await music.dom.click(byLabel("Open MiniPlayer"));
  assert.ok(!find(".music-panel"));
  assert.deepEqual(windowSize(), ["320px", "146px"]);
  await music.dom.click(byLabel("Playing Next"));
  assert.deepEqual(windowSize(), ["320px", "746px"]);

  await music.dom.click(byLabel("Zoom Music"));
  assert.deepEqual(windowSize(), ["1238px", "600px"]);
  assert.ok(find('.music-panel[aria-label="Lyrics"]'));
  await music.dom.click(byLabel("Lyrics"));
  assert.ok(!find(".music-panel"));
  assert.deepEqual(windowSize(), ["1238px", "600px"]);

  await music.dom.click(byLabel("Open MiniPlayer"));
  assert.deepEqual(windowSize(), ["320px", "746px"]);
  await music.dom.click(byLabel("Playing Next"));
  assert.deepEqual(windowSize(), ["320px", "146px"]);
});

test("the MiniPlayer menu opens the song's album and artist in the full window", async () => {
  const { audio, emit } = await mountMusic();
  await playAt(audio, emit, 1);
  const { artist, album } = music.player.activeSong;

  await music.dom.click(byLabel("Open MiniPlayer"));
  await pick(byLabel("More"), "Show Album in Library");
  assert.ok(!find(".music-mini"));
  assert.equal(find(".music-detail-title").textContent, album);
  assert.equal(find(".music-detail-artist").textContent, artist);

  await music.dom.click(byLabel("Open MiniPlayer"));
  await pick(byLabel("More"), "Show Artist in Library");
  assert.equal(find(".music-artist-heading").textContent, artist);
  assert.equal(byText(".music-artist-row", artist).getAttribute("aria-current"), "true");
});
