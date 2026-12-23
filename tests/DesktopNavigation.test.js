import test from "node:test";
import assert from "node:assert/strict";
import { historyFor, step, visit } from "../src/core/navigation.js";
import { fitWindow, resizeWindow } from "../src/windows/AppWindow/windowGeometry.js";

test("Back then a new location replaces Forward only on the tab being navigated", () => {
  const first = visit(historyFor("recents"), "applications");
  const second = visit(step(first, -1), "desktop");
  assert.equal(step(second, 1), second);
  assert.equal(second.entries[second.index], "desktop");
  assert.equal(step(first, -1).entries[0], "recents");
  assert.equal(first.entries[first.index], "applications");
  assert.equal(visit(first, "applications"), first);
});

const win = { id: "finder", x: 110, y: 90, width: 730, height: 460 };
const view = { width: 1440, height: 900, dockSpace: 84 };

test("dragging northwest keeps the opposite corner fixed even at the minimum size", () => {
  for (const amount of [-600, 42, 600]) {
    const rect = resizeWindow(win, "nw", amount, amount, view);
    assert.equal(rect.x + rect.width, win.x + win.width);
    assert.equal(rect.y + rect.height, win.y + win.height);
    assert.ok(rect.width >= 520 && rect.height >= 320);
    assert.ok(rect.x >= 0 && rect.y >= 28);
  }
});

test("tiled windows respect the Dock, including when auto-hide reclaims space", () => {
  for (const dockSpace of [4, 84, 106]) {
    const viewport = { ...view, dockSpace };
    const left = fitWindow({ ...win, isMaximized: true, layout: "left" }, viewport);
    const right = fitWindow({ ...win, isMaximized: true, layout: "right" }, viewport);
    assert.equal(left.x + left.width, right.x);
    assert.equal(right.x + right.width, view.width);
    assert.equal(left.y + left.height, view.height - dockSpace);
    assert.deepEqual(fitWindow(win, viewport), win);
  }
});
