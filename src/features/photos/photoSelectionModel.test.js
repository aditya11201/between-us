import test from "node:test";
import assert from "node:assert/strict";
import {
  updatePhotoSelection,
  clearPhotoSelection,
  rotateLeft,
  selectionText,
} from "./photoSelectionModel.js";

test("single click replaces the current selection", () => {
  const next = updatePhotoSelection(
    new Set(["favorites/old.jpg"]),
    "travel/new.jpg",
    false,
  );

  assert.deepEqual([...next], ["travel/new.jpg"]);
});

test("additive click toggles one photo without mutating the input", () => {
  const current = new Set(["favorites/old.jpg"]);
  const next = updatePhotoSelection(current, "travel/new.jpg", true);

  assert.deepEqual([...current], ["favorites/old.jpg"]);
  assert.deepEqual([...next], ["favorites/old.jpg", "travel/new.jpg"]);
});

test("additive click removes an already selected photo", () => {
  const next = updatePhotoSelection(
    new Set(["favorites/old.jpg"]),
    "favorites/old.jpg",
    true,
  );

  assert.deepEqual([...next], []);
});

test("clear selection returns a fresh empty set", () => {
  const cleared = clearPhotoSelection();
  assert.equal(cleared.size, 0);
});

test("selection text counts photos and videos", () => {
  const image = { mediaType: "image" }, video = { mediaType: "video" };
  assert.equal(selectionText([]), "");
  assert.equal(selectionText([image]), "1 Photo Selected");
  assert.equal(selectionText([image, image, image]), "3 Photos Selected");
  assert.equal(selectionText([video, video]), "2 Videos Selected");
  assert.equal(selectionText([image, video]), "2 Items Selected");
});

test("rotate turns the chosen photos to the left and leaves the others", () => {
  const first = rotateLeft(new Map([["b", -90]]), ["a", "b"]);
  assert.deepEqual([...first], [["b", -180], ["a", -90]]);
  let turned = first;
  for (let i = 0; i < 3; i++) turned = rotateLeft(turned, ["a"]);
  assert.equal(turned.get("a"), 0);
  assert.equal(turned.get("b"), -180);
  assert.equal(first.get("a"), -90);
});
