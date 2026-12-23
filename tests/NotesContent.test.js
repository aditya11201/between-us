import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { createServer } from "vite";
import { Window } from "happy-dom";

const projectRoot = new URL("../", import.meta.url).pathname;
const browserWindow = new Window({ url: "http://localhost/" });
const { document } = browserWindow;

Object.assign(globalThis, {
  window: browserWindow,
  document,
  Element: browserWindow.Element,
  HTMLElement: browserWindow.HTMLElement,
  Event: browserWindow.Event,
  MouseEvent: browserWindow.MouseEvent,
  IS_REACT_ACT_ENVIRONMENT: true,
});

let vite;
let React;
let act;
let createRoot;
let NotesContent;
let CalculatorContent;
let WindowContext;
const mountedRoots = [];

async function renderWindowContent(Component = NotesContent, isActive = true) {
  const container = document.createElement("div");
  container.className = "app-window";
  document.body.append(container);
  const root = createRoot(container);
  const mount = { container, root };
  mountedRoots.push(mount);

  await act(async () => {
    root.render(
      React.createElement(
        WindowContext.Provider,
        { value: { isActive, onClose() {}, onMinimize() {}, onZoom() {}, onTitleMouseDown() {} } },
        React.createElement(Component),
      ),
    );
  });

  return mount;
}

async function unmount(mount) {
  await act(async () => mount.root.unmount());
  mount.container.remove();
}

before(async () => {
  vite = await createServer({
    configFile: `${projectRoot}vite.config.js`,
    server: { hmr: false, middlewareMode: true, ws: false },
    appType: "custom",
  });
  ({ default: React } = await import("react"));
  ({ act } = React);
  ({ createRoot } = await import("react-dom/client"));
  ({ NotesContent } = await vite.ssrLoadModule("/src/features/notes/NotesContent.jsx"));
  ({ CalculatorContent } = await vite.ssrLoadModule("/src/features/calculator/CalculatorContent.jsx"));
  ({ WindowContext } = await vite.ssrLoadModule("/src/windows/index.js"));
});

afterEach(async () => {
  for (const mount of mountedRoots.splice(0)) await unmount(mount);
  document.body.replaceChildren();
  browserWindow.sessionStorage.clear();
});

after(async () => {
  await vite.close();
  browserWindow.close();
});

test("opens Notes with the new north note", async () => {
  const mount = await renderWindowContent();
  const note = "I am a wanderer who has spent my life gazing at maps, while you are the north that keeps me from losing my way. Perhaps the universe is too vast to ever be possessed, yet somehow, every step I take always finds its way toward the same direction. Just as the sun never asks the Earth to revolve around it, you never asked me to make you the center of everything. And yet, without even realizing it, your name became the axis around which all my happiness revolves.";

  assert.match(mount.container.textContent, /Reason for Being/);
  assert.equal(mount.container.querySelector(".notes-editor").value, note);
});

async function editNote(container, index, value) {
  const note = container.querySelectorAll(".notes-list-item")[index];
  await act(async () => note.click());
  const editor = container.querySelector("textarea");
  const setValue = Object.getOwnPropertyDescriptor(browserWindow.HTMLTextAreaElement.prototype, "value").set;
  await act(async () => {
    setValue.call(editor, value);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test("closing and reopening Notes restores selected note and distinct drafts, including blank text", async () => {
  const first = await renderWindowContent();
  await editNote(first.container, 0, "");
  await editNote(first.container, 1, "second draft");
  await act(async () => first.root.render(null));
  const { container } = await renderWindowContent();
  assert.equal(container.querySelector("textarea").value, "second draft");
  await act(async () => container.querySelector(".notes-list-item").click());
  assert.equal(container.querySelector("textarea").value, "");
  assert.equal(document.activeElement, container.querySelector("textarea"));
});

test("invalid session data falls back to the built-in note", async () => {
  browserWindow.sessionStorage.setItem("between-us.notes.v1", "{");
  const { container } = await renderWindowContent();
  assert.match(container.querySelector("textarea").value, /^I am a wanderer/);
});

test("Notes retains edits in memory when session storage is unavailable", async () => {
  Object.defineProperty(browserWindow, "sessionStorage", {
    configurable: true,
    get() { throw new Error("blocked"); },
  });
  try {
    const first = await renderWindowContent();
    await editNote(first.container, 0, "offline edit");
    await act(async () => first.root.render(null));
    const { container } = await renderWindowContent();
    assert.equal(container.querySelector("textarea").value, "offline edit");
  } finally {
    delete browserWindow.sessionStorage;
    await act(async () => mountedRoots.at(-1).root.render(null));
    await renderWindowContent();
  }
});

async function press(target, key, options = {}) {
  const event = new browserWindow.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  await act(async () => target.dispatchEvent(event));
  return event.defaultPrevented;
}

test("calculator accepts only local, unmodified numeric input and leaves Notes typing alone", async () => {
  const { container } = await renderWindowContent(CalculatorContent);
  const value = container.querySelector(".calculator__value");
  for (const key of ["2", "3", "Backspace"]) await press(container, key);
  assert.equal(value.textContent, "2");
  const notes = await renderWindowContent();
  const editor = notes.container.querySelector("textarea");
  for (const key of ["7", "Escape", "Backspace", "Enter", "Tab", "ArrowUp", "Delete", "+", " "]) {
    assert.equal(await press(editor, key), false);
  }
  for (const options of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { isComposing: true }]) {
    assert.equal(await press(container, "7", options), false);
  }
  assert.equal(await press(container, "F1"), false);
  assert.equal(value.textContent, "2");
  for (const key of ["+", "8", "Enter"]) await press(container, key);
  assert.equal(value.textContent, "10");
  for (const key of ["Escape", "0", ",", "0", "5"]) await press(container, key);
  assert.equal(value.textContent, "0.05");
  await act(async () => container.querySelector('[aria-label="Delete"]').click());
  assert.equal(value.textContent, "0.0");
});

test("calculator ignores stale focus after losing activation", async () => {
  const { container } = await renderWindowContent(CalculatorContent, false);
  assert.equal(await press(container, "8"), false);
  assert.equal(container.querySelector(".calculator__value").textContent, "0");
});

test("Notes searches edited bodies without overwriting or switching the editor", async () => {
  const { container } = await renderWindowContent();
  await editNote(container, 0, "Find-this-only-in-edits");
  await editNote(container, 1, "Current draft");
  const search = container.querySelector('[type="search"]');
  assert.ok(search);
  await act(async () => {
    Object.getOwnPropertyDescriptor(browserWindow.HTMLInputElement.prototype, "value").set.call(search, "FIND-THIS");
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.equal(container.querySelectorAll(".notes-list-item").length, 1);
  assert.equal(container.querySelector("textarea").value, "Current draft");
  assert.equal(await press(search, "Enter"), true);
  assert.equal(container.querySelector("textarea").value, "Find-this-only-in-edits");
  await press(search, "Escape");
  assert.equal(container.querySelectorAll(".notes-list-item").length, 4);
});

test("Calculator sign and delete preserve entered fractional zeroes", async () => {
  const { container } = await renderWindowContent(CalculatorContent);
  const value = container.querySelector(".calculator__value");
  for (const key of ["1", ",", "0", "0"]) await press(container, key);
  await act(async () => [...container.querySelectorAll("button")].find(button => button.textContent === "+/−").click());
  const negative = places => `(-${(1).toLocaleString(undefined, { minimumFractionDigits: places })})`;
  assert.equal(value.textContent, negative(2));
  await press(container, "Backspace");
  assert.equal(value.textContent, negative(2));
  await press(container, "Backspace");
  assert.equal(value.textContent, negative(1));
});

test("Notes keeps the old selection and blank drafts when creating a folder and reopening a new note", async () => {
  browserWindow.sessionStorage.setItem("between-us.notes.v1", JSON.stringify({
    activeId: 2, drafts: { 2: "" },
  }));
  const first = await renderWindowContent();
  const { container } = first;
  const click = async element => act(async () => element.click());
  const add = () => click(container.querySelector('[aria-label="Add Folder"]'));
  assert.equal(container.querySelector("textarea").value, "");
  assert.equal(container.querySelector(".active .notes-item-title").textContent, "Home");
  await add();
  const field = container.querySelector('[aria-label="Folder Name"]');
  field.value = "Travel";
  await press(field, "Enter");
  assert.equal(container.querySelector(".notes-folder.active span").textContent, "Travel");
  assert.equal(container.querySelector("textarea"), null);
  await click(container.querySelector('[aria-label="New Note"]'));
  assert.equal(document.activeElement, container.querySelector("textarea"));
  await editNote(container, 0, "Kyoto\nDay one");
  assert.equal(container.querySelector(".notes-item-title").textContent, "Kyoto");
  assert.equal(container.querySelector(".notes-item-preview").textContent, "Day one");
  await act(async () => first.root.render(null));

  const reopened = (await renderWindowContent()).container;
  const folders = reopened.querySelectorAll(".notes-folder");
  assert.equal(reopened.querySelector("textarea").value, "Kyoto\nDay one");
  assert.equal(reopened.querySelectorAll(".notes-list-item").length, 1);
  await click(folders[0]);
  assert.equal(reopened.querySelectorAll(".notes-list-item").length, 5);
  assert.equal(reopened.querySelector("textarea").value, "Kyoto\nDay one");
  await click(folders[1]);
  assert.equal(reopened.querySelectorAll(".notes-list-item").length, 4);
  await click(reopened.querySelectorAll(".notes-list-item")[1]);
  assert.equal(reopened.querySelector("textarea").value, "");
});

test("Escape cancels a new folder and arrow keys move the selection without replacing drafts", async () => {
  const { container } = await renderWindowContent();
  await editNote(container, 0, "Keep this draft");
  await act(async () => container.querySelector('[aria-label="Add Folder"]').click());
  const field = container.querySelector('[aria-label="Folder Name"]');
  field.value = "Cancelled";
  await press(field, "Escape");
  assert.equal(container.querySelector('[aria-label="Folder Name"]'), null);
  assert.equal(container.querySelectorAll(".notes-folder").length, 2);
  const rows = container.querySelectorAll(".notes-list-item");
  await press(rows[0], "ArrowDown");
  assert.equal(document.activeElement, rows[1]);
  assert.match(container.querySelector("textarea").value, /^I'm falling/);
  await press(rows[1], "ArrowUp");
  assert.equal(container.querySelector("textarea").value, "Keep this draft");
});
