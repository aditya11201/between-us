import test from "node:test";
import assert from "node:assert/strict";
import { getVisiblePhotoSections } from "./photosViewModel.js";

const sections = [
  {
    id: "favorites",
    label: "Favorites",
    photos: [{ id: "favorites/sunset.jpg", name: "sunset.jpg" }],
  },
  {
    id: "travel",
    label: "Travel",
    photos: [{ id: "travel/japan.jpg", name: "japan.jpg" }],
  },
];

test("library view keeps all matching photo sections", () => {
  const visible = getVisiblePhotoSections("library", sections, "sunset");

  assert.deepEqual(visible.map((section) => section.id), ["favorites"]);
});

test("collections view keeps all matching photo sections like library", () => {
  const visible = getVisiblePhotoSections("collections", sections, "");

  assert.deepEqual(visible.map((section) => section.id), ["favorites", "travel"]);
});

test("album view isolates its matching folder", () => {
  const visible = getVisiblePhotoSections("section:travel", sections, "");

  assert.deepEqual(visible.map((section) => section.id), ["travel"]);
});

test("pinned Favorites view shows the favorites folder", () => {
  const visible = getVisiblePhotoSections("favorites", sections, "");

  assert.deepEqual(visible.map((section) => section.id), ["favorites"]);
});

test("pinned Videos view shows the virtual videos section", () => {
  const withVideos = [...sections, { id: "videos", label: "Videos", photos: [{ id: "travel/clip.mp4" }] }];
  const visible = getVisiblePhotoSections("videos", withVideos, "");

  assert.deepEqual(visible.map((section) => section.id), ["videos"]);
});

test("timeline groups valid catalog dates chronologically and keeps undated files", () => {
  const files = ["unknown.jpg", "31-02-26.webp", "01-03-26-1000(2).webp", "x-12-02-2026-0123.webp", "ChatGPT Image Jul 28, 2026, 07_22_52 PM.png", "20-12-25.jpg"];
  const albums = [{ id: "favorites", photos: files.map(name => ({ name, id: name })) }];
  const months = getVisiblePhotoSections("library", albums, "", "months");
  assert.deepEqual(months.map(item => item.label), ["December 2025", "February 2026", "March 2026", "July 2026", "Undated"]);
  assert.equal(months.at(-1).photos.length, 2);
  const years = getVisiblePhotoSections("library", albums, "", "years");
  assert.deepEqual(years.map(item => item.label), ["2025", "2026", "Undated"]);
  assert.equal(years[1].photos[0].name, files[3]);
});

test("photo type filters work inside search results and albums", () => {
  const albums = [{ id: "test", photos: ["a.jpg", "a.png", "b.png"].map(name => ({name})) }];
  assert.deepEqual(getVisiblePhotoSections("section:test", albums, "a", "all", "png")[0].photos, [{name:"a.png"}]);
});

test("Drive dates group media once even when it is liked and shown in Videos", () => {
  const clip = { id: "drive:test", name: "clip.mp4", sectionId: "travel", takenAt: "2026-03-01T12:00:00Z" };
  const albums = ["favorites", "videos", "travel"].map(id => ({ id, photos: [clip] }));
  const timeline = getVisiblePhotoSections("library", albums, "", "months");
  assert.equal(timeline[0].label, "March 2026");
  assert.deepEqual(timeline[0].photos, [clip]);
  assert.equal(getVisiblePhotoSections("collections", albums, "").length, 3);
});
