import test from "node:test";
import assert from "node:assert/strict";
import { fetchDrivePhotos, mapDriveFiles } from "./drivePhotos.js";

test("maps image files to photo objects with drive-prefixed ids", () => {
  const photos = mapDriveFiles(
    [
      { id: "FILE_B", name: "sunset.webp", mimeType: "image/webp" },
      { id: "FILE_A", name: "beach.jpg", mimeType: "image/jpeg" },
    ],
    "favorites",
    "Favorites",
  );

  assert.deepEqual(photos.map((photo) => photo.id), [
    "drive:favorites/beach.jpg",
    "drive:favorites/sunset.webp",
  ]);
  assert.equal(photos[0].sectionId, "favorites");
  assert.equal(photos[0].sectionLabel, "Favorites");
  assert.equal(photos[0].name, "beach.jpg");
  assert.equal(photos[0].url, "https://lh3.googleusercontent.com/d/FILE_A");
  assert.equal(photos[0].mediaType, "image");
  assert.equal(photos[0].driveFileId, "FILE_A");
});

test("prefers EXIF capture time over Drive creation time", () => {
  const [photo] = mapDriveFiles(
    [{
      id: "FILE_A",
      name: "photo.jpg",
      mimeType: "image/jpeg",
      createdTime: "2024-01-01T00:00:00.000Z",
      imageMediaMetadata: { time: "2024-02-01T00:00:00.000Z" },
    }],
    "root",
    "Drive Photos",
  );

  assert.equal(photo.takenAt, "2024-02-01T00:00:00.000Z");
});

test("keeps the capture time as a camera writes it, and the upload time beside it", () => {
  const file = { id: "A", name: "sample-01.jpg", mimeType: "image/jpeg", createdTime: "2026-06-01T00:00:00.000Z" };
  const [exif] = mapDriveFiles([{ ...file, imageMediaMetadata: { time: "2026:05:14 10:20:30" } }], "root", "Drive Photos");
  assert.equal(exif.takenAt, "2026-05-14T10:20:30.000Z");
  assert.equal(exif.capturedAt, "2026-05-14T10:20:30.000Z");
  assert.equal(exif.uploadedAt, "2026-06-01T00:00:00.000Z");
  const [broken] = mapDriveFiles([{ ...file, imageMediaMetadata: { time: "0000:00:00 00:00:00" } }], "root", "Drive Photos");
  assert.equal(broken.capturedAt, null);
  assert.equal(broken.takenAt, "2026-06-01T00:00:00.000Z");
});

test("falls back to Drive creation time when EXIF capture time is missing", () => {
  const [photo] = mapDriveFiles(
    [{
      id: "FILE_A",
      name: "photo.jpg",
      mimeType: "image/jpeg",
      createdTime: "2024-01-01T00:00:00.000Z",
    }],
    "root",
    "Drive Photos",
  );

  assert.equal(photo.takenAt, "2024-01-01T00:00:00.000Z");
});

test("sorts dated photos newest first with name as the tiebreaker", () => {
  const photos = mapDriveFiles(
    [
      { id: "A", name: "zeta.jpg", mimeType: "image/jpeg", createdTime: "2024-02-01T00:00:00.000Z" },
      { id: "B", name: "beta.jpg", mimeType: "image/jpeg", createdTime: "2024-03-01T00:00:00.000Z" },
      { id: "C", name: "alpha.jpg", mimeType: "image/jpeg", createdTime: "2024-02-01T00:00:00.000Z" },
    ],
    "root",
    "Drive Photos",
  );

  assert.deepEqual(photos.map((photo) => photo.name), ["beta.jpg", "alpha.jpg", "zeta.jpg"]);
});

test("sorts undated photos last by name", () => {
  const photos = mapDriveFiles(
    [
      { id: "A", name: "zeta.jpg", mimeType: "image/jpeg" },
      { id: "B", name: "dated.jpg", mimeType: "image/jpeg", createdTime: "2024-01-01T00:00:00.000Z" },
      { id: "C", name: "alpha.jpg", mimeType: "image/jpeg" },
    ],
    "root",
    "Drive Photos",
  );

  assert.deepEqual(photos.map((photo) => photo.name), ["dated.jpg", "alpha.jpg", "zeta.jpg"]);
});

test("normalizes invalid date strings to null", () => {
  const [photo] = mapDriveFiles(
    [{ id: "A", name: "photo.jpg", mimeType: "image/jpeg", createdTime: "not-a-date" }],
    "root",
    "Drive Photos",
  );

  assert.equal(photo.takenAt, null);
});

test("maps video files to Drive API media URLs", async () => {
  const { setDriveConfigForTests } = await import("./driveConfig.js");
  setDriveConfigForTests({ folderId: "TEST_FOLDER", apiKey: "test-api-key" });

  const photos = mapDriveFiles(
    [{
      id: "VIDEO_1",
      name: "clip.mp4",
      mimeType: "video/mp4",
      webContentLink: "https://drive.google.com/uc?id=VIDEO_1",
    }],
    "root",
    "Drive Photos",
  );

  assert.equal(
    photos[0].url,
    "https://www.googleapis.com/drive/v3/files/VIDEO_1?alt=media&key=test-api-key",
  );
  assert.equal(photos[0].mediaType, "video");

  setDriveConfigForTests(null);
});

test("filters unsupported non-media files", () => {
  const photos = mapDriveFiles(
    [
      { id: "F1", name: "photo.png", mimeType: "image/png" },
      { id: "F2", name: "notes.txt", mimeType: "text/plain" },
      { id: "F3", name: "video.mp4", mimeType: "video/mp4" },
      { id: "F4", name: "document.pdf", mimeType: "application/pdf" },
    ],
    "root",
    "Drive Photos",
  );

  assert.deepEqual(photos.map((photo) => photo.name), ["photo.png", "video.mp4"]);
});

// mock fetch: folder root berisi 2 subfolder + 1 file root; favorites.json tidak ada
function makeFetchStub(responses) {
  return async (url) => {
    if (url.includes("favorites.json")) return { ok: true, json: async () => ({ files: [] }) };
    const match = responses.find(([test]) => test(url));
    if (!match) throw new Error(`unexpected fetch: ${url}`);
    return {
      ok: true,
      json: async () => match[1],
    };
  };
}

test("fetchDrivePhotos returns empty result when config is empty", async () => {
  // paksa config kosong — production config sudah terisi, jadi harus di-override eksplisit
  const { setDriveConfigForTests } = await import("./driveConfig.js");
  setDriveConfigForTests({ folderId: "", apiKey: "" });

  let called = false;
  const result = await fetchDrivePhotos(async () => {
    called = true;
    throw new Error("should not fetch");
  });

  assert.equal(called, false);
  assert.deepEqual(result, { photos: [], sections: [], favoriteIds: [], favoritesFileId: null });

  setDriveConfigForTests(null);
});

test("fetchDrivePhotos walks one level of subfolders", async () => {
  // aktifkan config untuk test
  const { setDriveConfigForTests } = await import("./driveConfig.js");

  setDriveConfigForTests({ folderId: "ROOT", apiKey: "test-api-key" });

  const responses = [
    [
      (url) => url.includes("q=%27ROOT%27+in+parents"),
      { files: [
        { id: "SUB1", name: "Favorites", mimeType: "application/vnd.google-apps.folder" },
        { id: "SUB2", name: "my-trips", mimeType: "application/vnd.google-apps.folder" },
        { id: "FILE_ROOT", name: "cat.png", mimeType: "image/png" },
        {
          id: "VIDEO_ROOT",
          name: "clip.mp4",
          mimeType: "video/mp4",
          webContentLink: "https://drive.google.com/uc?id=VIDEO_ROOT",
        },
      ] },
    ],
    [
      (url) => url.includes("q=%27SUB1%27+in+parents"),
      { files: [{ id: "FILE_A", name: "sunset.webp", mimeType: "image/webp" }] },
    ],
    [
      (url) => url.includes("q=%27SUB2%27+in+parents"),
      { files: [] },
    ],
  ];

  const result = await fetchDrivePhotos(makeFetchStub(responses));

  // total media: cat.png + clip.mp4 (root) + sunset.webp (favorites) = 3; my-trips kosong
  assert.equal(result.photos.length, 3);
  assert.deepEqual(result.sections.map((s) => s.id), ["drive-photos", "favorites"]);
  assert.equal(result.sections[0].photos.length, 2);
  assert.equal(result.sections[0].label, "Drive Photos");
  assert.equal(result.sections[0].photos[0].mediaType, "image");
  assert.equal(result.sections[0].photos[1].mediaType, "video");
  assert.equal(
    result.sections[0].photos[1].url,
    "https://www.googleapis.com/drive/v3/files/VIDEO_ROOT?alt=media&key=test-api-key",
  );
  assert.equal(result.sections[1].photos[0].id, "drive:favorites/sunset.webp");
  assert.deepEqual(result.favoriteIds, []);
  assert.equal(result.favoritesFileId, null);

  setDriveConfigForTests(null);
});

test("fetchDrivePhotos reads favorites.json alongside folder listing", async () => {
  const { setDriveConfigForTests } = await import("./driveConfig.js");
  setDriveConfigForTests({ folderId: "ROOT", apiKey: "test-api-key" });

  const fetchImpl = async (url) => {
    if (url.includes("favorites.json")) return { ok: true, json: async () => ({ files: [{ id: "JSON_1" }] }) };
    if (url.includes("alt=media")) return { ok: true, text: async () => '["drive:drive-photos/a.jpg"]' };
    return { ok: true, json: async () => ({ files: [] }) };
  };
  const result = await fetchDrivePhotos(fetchImpl);

  assert.deepEqual(result.favoriteIds, ["drive:drive-photos/a.jpg"]);
  assert.equal(result.favoritesFileId, "JSON_1");

  setDriveConfigForTests(null);
});

test("Drive follows folder pages, deduplicates repeated IDs and retains same-name files", async t => {
  const { setDriveConfigForTests } = await import("./driveConfig.js");
  setDriveConfigForTests({ folderId: "ROOT", apiKey: "test" });
  t.after(() => setDriveConfigForTests(null));
  const image = id => ({ id, name: "demo.jpg", mimeType: "image/jpeg" });
  const result = await fetchDrivePhotos(makeFetchStub([
    [url => url.includes("pageToken=next"), { files: [image("a"), image("b")] }],
    [url => url.includes("ROOT"), { files: [{ id: "sub", name: "Album", mimeType: "application/vnd.google-apps.folder" }] }],
    [url => url.includes("sub"), { files: [image("a")], nextPageToken: "next" }],
  ]));
  assert.deepEqual(result.photos.map(photo => photo.driveFileId), ["a", "b"]);
  assert.equal(new Set(result.photos.map(photo => photo.id)).size, 2);
});

test("Drive fails on a repeated token and can recover to an empty album", async t => {
  const { setDriveConfigForTests } = await import("./driveConfig.js");
  setDriveConfigForTests({ folderId: "ROOT", apiKey: "test" });
  t.after(() => setDriveConfigForTests(null));
  await assert.rejects(fetchDrivePhotos(makeFetchStub([
    [() => true, { files: [], nextPageToken: "loop" }],
  ])), /Repeated Drive page token/);
  await assert.rejects(fetchDrivePhotos(async () => ({ ok: false, status: 503 })), /503/);
  const result = await fetchDrivePhotos(makeFetchStub([[() => true, { files: [] }]]));
  assert.deepEqual(result.photos, []);
  assert.deepEqual(result.sections[0].photos, []);
});
