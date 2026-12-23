import test from "node:test";
import assert from "node:assert/strict";
import {
  PHOTO_PREVIEW_PREFIX,
  clampOffset,
  clampZoom,
  getDrawnScale,
  getPanLimits,
  getPhotoPreviewWindowId,
  isPhotoPreviewWindow,
  rotateOffset,
  scaleOffset,
  stepZoom,
} from "./photoPreviewModel.js";

test("photo preview IDs use the required prefix", () => {
  const photoId = "travel/japan.png";

  assert.equal(PHOTO_PREVIEW_PREFIX, "preview:");
  assert.equal(getPhotoPreviewWindowId(photoId), "preview:travel/japan.png");
  assert.equal(photoId, "travel/japan.png");
});

test("distinct photo IDs produce distinct preview window IDs", () => {
  const firstPhotoId = "favorites/sunset.webp";
  const secondPhotoId = "travel/japan.png";

  assert.notEqual(
    getPhotoPreviewWindowId(firstPhotoId),
    getPhotoPreviewWindowId(secondPhotoId),
  );
});

test("preview detection accepts dynamic IDs and rejects ordinary app IDs", () => {
  assert.equal(isPhotoPreviewWindow("preview:travel/japan.png"), true);
  assert.equal(isPhotoPreviewWindow("photos"), false);
  assert.equal(isPhotoPreviewWindow("finder"), false);
});

test("preview identity functions preserve their input values", () => {
  const photoId = "favorites/portrait.JPG";
  const ordinaryWindowId = "photos";

  getPhotoPreviewWindowId(photoId);
  isPhotoPreviewWindow(ordinaryWindowId);

  assert.equal(photoId, "favorites/portrait.JPG");
  assert.equal(ordinaryWindowId, "photos");
});

test("zoom stays between 25% and 400% and keeps the small steps of a slow pinch", () => {
  assert.equal(clampZoom(0.1), 0.25);
  assert.equal(clampZoom(9), 4);
  assert.equal(clampZoom(1.004), 1.004);
});

test("zoom steps follow the Preview list, also from a value between two entries", () => {
  assert.equal(stepZoom(0.61, 1), 0.75);
  assert.equal(stepZoom(0.61, -1), 0.5);
  assert.equal(stepZoom(1, 1), 1.5);
  assert.equal(stepZoom(1, -1), 0.75);
  assert.equal(stepZoom(4, 1), 4);
  assert.equal(stepZoom(4, -1), 3);
  assert.equal(stepZoom(0.25, -1), 0.25);
  assert.equal(stepZoom(0.25, 1), 0.5);
});

test("a zoom step always changes the percentage on screen", () => {
  // A pinch can stop at 199.99%, which already reads 200%.
  assert.equal(stepZoom(1.9999, 1), 3);
  assert.equal(stepZoom(2.0001, -1), 1.5);
});

test("a zoom keeps the image point under an off-centre anchor", () => {
  const anchor = { x: 100, y: 50 };
  // At scale 1 with the image centre at (30, -20), image point (70, 70) is under the anchor.
  const offset = scaleOffset({ x: 30, y: -20 }, 2, anchor);

  assert.equal(offset.x + 70 * 2, 100);
  assert.equal(offset.y + 70 * 2, 50);
});

test("a zoom without an anchor keeps the centre of the view", () => {
  assert.deepEqual(scaleOffset({ x: 30, y: -20 }, 1.5), { x: 45, y: -30 });
});

test("pan limits are half the overflow, upright and at 90 degrees", () => {
  const frame = { width: 600, height: 400 };
  const image = { width: 1200, height: 800 };

  assert.equal(getDrawnScale(frame, image, 2), 1);
  assert.deepEqual(getPanLimits(frame, image, 1, 0), { x: 300, y: 200 });
  assert.deepEqual(getPanLimits(frame, image, 1, 90), { x: 100, y: 400 });
  assert.deepEqual(getPanLimits(frame, image, 1, 270), { x: 100, y: 400 });
});

test("an axis that fits the view cannot pan", () => {
  const frame = { width: 600, height: 400 };
  // Drawn at 900 x 300.
  assert.deepEqual(getPanLimits(frame, { width: 1200, height: 400 }, 0.75, 0), { x: 150, y: 0 });
  assert.equal(getDrawnScale(frame, { width: 0, height: 0 }, 4), 0);
});

test("a fitted image never pans, whatever the window width", () => {
  for (let width = 300; width < 900; width += 1) {
    const frame = { width, height: 5000 };
    const image = { width: 1300, height: 900 };
    assert.deepEqual(
      getPanLimits(frame, image, getDrawnScale(frame, image, 1), 0),
      { x: 0, y: 0 },
      `width ${width}`,
    );
  }
});

test("an offset past the limits stops at the edge", () => {
  assert.deepEqual(clampOffset({ x: -500, y: 40 }, { x: 300, y: 200 }), { x: -300, y: 40 });
  assert.deepEqual(clampOffset({ x: 500, y: 999 }, { x: 300, y: 200 }), { x: 300, y: 200 });
});

test("an offset turns clockwise with the image", () => {
  for (const [degrees, x, y] of [[90, 20, 10], [180, -10, 20], [-270, 20, 10]]) {
    const turned = rotateOffset({ x: 10, y: -20 }, degrees);
    assert.ok(Math.abs(turned.x - x) < 1e-9, `${degrees} x: ${turned.x}`);
    assert.ok(Math.abs(turned.y - y) < 1e-9, `${degrees} y: ${turned.y}`);
  }
});
