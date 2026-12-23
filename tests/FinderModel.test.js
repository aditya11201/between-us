import test from "node:test";
import assert from "node:assert/strict";
import { createTab, emptySelection, selectFile, sortFiles } from "../src/features/finder/finderModel.js";
import { step, visit } from "../src/core/navigation.js";

test("Finder extends and contracts from the same file after reordering", () => {
  const files = ["a", "b", "c", "d"];
  const first = selectFile(emptySelection, files, "b");
  const range = selectFile(first, files, "d", { shiftKey: true });
  assert.deepEqual(range, { anchor: "b", focus: "d", names: ["b", "c", "d"] });
  const reversed = [...files].reverse();
  assert.deepEqual(selectFile(range, reversed, "c", { shiftKey: true }).names, ["c", "b"]);
  assert.deepEqual(selectFile(range, reversed, "a", { shiftKey: true }).names, ["b", "a"]);
  assert.deepEqual(selectFile(range, ["a"], "a", { shiftKey: true }).names, ["a"]);
});

test("Finder command-click toggles disjoint items and clears the final anchor", () => {
  const files = ["a", "b", "c"];
  const toggle = (selection, name) => selectFile(selection, files, name, { metaKey: true });
  const pair = toggle(toggle(emptySelection, "a"), "c");
  assert.deepEqual(pair.names, ["a", "c"]);
  const one = toggle(pair, "c");
  assert.equal(one.anchor, "a");
  assert.deepEqual(toggle(one, "a"), emptySelection);
});

test("Finder sorting respects units, recency and numeric names without changing the catalog", () => {
  const files = [
    { name: "File 10", modified: "Just now", size: "900 KB" },
    { name: "File 2", modified: "Today", size: "2 MB" },
    { name: "File 1", modified: "Last week", size: "--" },
  ];
  const sorted = (key, descending = false) => sortFiles(files, { key, descending }).map(file => file.name);
  assert.deepEqual(sorted("name"), ["File 1", "File 2", "File 10"]);
  assert.deepEqual(sorted("modified", true), ["File 10", "File 2", "File 1"]);
  assert.deepEqual(sorted("size"), ["File 1", "File 10", "File 2"]);
  assert.equal(files[0].name, "File 10");
});

test("Finder visiting a new folder after Back truncates only that tab's history", () => {
  const tab = createTab(1, "desktop");
  const second = createTab(2, "documents");
  const back = step(visit(tab.history, "projects"), -1);
  const next = visit(back, "applications");
  assert.deepEqual(next.entries, ["desktop", "applications"]);
  assert.equal(step(next, 1), next);
  assert.deepEqual(second.history.entries, ["documents"]);
});
