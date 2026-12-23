import test from "node:test";
import assert from "node:assert/strict";
import { mergePhotoLibrary } from "./photoLibraryModel.js";
import { listPhotos } from "./photosViewModel.js";

test("mergePhotoLibrary merges same-id Drive sections without duplicating photos", () => {
  const local = {
    catalog: [{ id: "favorites/sunset.webp", sectionId: "favorites", sectionLabel: "Favorites", name: "sunset.webp", url: "/assets/sunset.webp" }],
    sections: [{ id: "favorites", label: "Favorites", photos: [{ id: "favorites/sunset.webp" }] }],
  };
  const drive = {
    photos: [{ id: "drive:favorites/beach.jpg", sectionId: "favorites", sectionLabel: "Favorites", name: "beach.jpg", url: "https://lh3.googleusercontent.com/d/F1" }],
    sections: [{ id: "favorites", label: "Favorites", photos: [{ id: "drive:favorites/beach.jpg" }] }],
  };

  const merged = mergePhotoLibrary(local, drive);

  assert.deepEqual(merged.sections.map((s) => s.id), ["favorites"]);
  assert.deepEqual(merged.sections[0].photos.map((p) => p.id), ["favorites/sunset.webp", "drive:favorites/beach.jpg"]);
});

test("mergePhotoLibrary handles empty drive result", () => {
  const local = {
    catalog: [{ id: "a.jpg", sectionId: "favorites", sectionLabel: "Favorites", name: "a.jpg", url: "/a.jpg" }],
    sections: [{ id: "favorites", label: "Favorites", photos: [{ id: "a.jpg" }] }],
  };

  const merged = mergePhotoLibrary(local, { photos: [], sections: [] });

  assert.deepEqual(merged.catalog, local.catalog);
  assert.deepEqual(merged.sections, local.sections);
});

const photo = (id, more) => ({ id, name: id.split("/")[1], ...more });
const ids = photos => photos.map(({ id }) => id);

test("Favorites shows liked album photos without moving them", () => {
  const travel = [photo("travel/bali.jpg"), photo("travel/japan.png")];
  const sunset = photo("favorites/sunset.webp");
  const sections = [{ id: "travel", label: "Travel", photos: travel }, { id: "favorites", label: "Favorites", photos: [sunset] }];

  const lists = listPhotos([...travel, sunset], sections, new Set(["travel/japan.png", "favorites/sunset.webp"]));

  assert.deepEqual(ids(lists.favorites), ["travel/japan.png", "favorites/sunset.webp"]);
  assert.deepEqual(ids(lists.albums[0].photos), ["travel/bali.jpg", "travel/japan.png"]);
});

test("Videos collects videos across albums without moving them", () => {
  const travel = [photo("travel/b.jpg", { mediaType: "image" }), photo("travel/clip.mp4", { mediaType: "video" })];
  const lists = listPhotos(travel, [{ id: "travel", label: "Travel", photos: travel }], new Set());

  assert.deepEqual(ids(lists.videos), ["travel/clip.mp4"]);
  assert.deepEqual(ids(lists.albums[0].photos), ["travel/b.jpg", "travel/clip.mp4"]);
});
