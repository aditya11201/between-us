import test from "node:test";
import assert from "node:assert/strict";
import { loadLayout, placeIcons, dropIcons, selectIcon } from "../src/windows/desktopLayout.js";

const items = [{ path: "a" }, { path: "b" }];
const placed = { a: { x: 400, y: 0 }, b: { x: 400, y: 100 } };

test("invalid desktop data falls back to distinct icon positions", () => {
  for (const saved of ["?", '{"a":{"x":2,"y":0}}', null]) {
    assert.deepEqual(placeIcons(loadLayout(items, saved), 400, 400), placed);
  }
});

test("dragging onto a folder swaps positions and preserves proportions across resize", () => {
  const saved = dropIcons(placed, ["a"], 0, 100, 400, 400);
  assert.deepEqual(placeIcons(saved, 800, 800), { a: {x:800,y:200}, b: {x:800,y:0} });
});

test("group drag preserves separation at the desktop boundary", () => {
  const saved = dropIcons(placed, ["a","b"], -600, 500, 400, 400);
  assert.deepEqual(placeIcons(saved, 400, 400), { a: {x:0,y:300}, b: {x:0,y:400} });
});

test("Command toggles one icon and Shift selects a reverse range from the anchor", () => {
  const order = ["a","b","c"];
  assert.deepEqual(selectIcon(order, ["a","b"], "a", "a", {metaKey:true}), ["b"]);
  assert.deepEqual(selectIcon(order, ["c"], "c", "a", {shiftKey:true}), order);
});
