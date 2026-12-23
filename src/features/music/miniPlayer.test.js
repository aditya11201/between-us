import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { createServer } from "vite";
import { setupHarness } from "../../../tests/testUtils/harness.js";

const { browserWindow, document } = setupHarness();
const viewport = { width: 1440, height: 900 };
const originalMatchMedia = browserWindow.matchMedia;

let vite;
let windowReducer;
let fitWindow;

before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  ({ windowReducer } = await vite.ssrLoadModule("/src/core/providers/WindowManagerProvider.jsx"));
  ({ fitWindow } = await vite.ssrLoadModule("/src/windows/AppWindow/windowGeometry.js"));
});

after(async () => {
  await vite.close();
  browserWindow.close();
});

afterEach(() => {
  browserWindow.matchMedia = originalMatchMedia;
  document.documentElement.classList.remove("reduce-motion");
  delete document.hidden;
});

const layoutTo = (state, layout) => windowReducer(state, { type: "LAYOUT", payload: { appId: "music", layout } });
const moveTo = (state, x, y) => windowReducer(state, { type: "UPDATE_RECT", payload: { appId: "music", rect: { x, y } } });

function shown(state) {
  const { x, y, width, height } = fitWindow(state.windows[0], viewport);
  return [x, y, width, height];
}

// The normal rectangle is 800 x 580 at (102, 96); the others fill the 1440 x 900 screen.
const fullStates = [
  [undefined, [102, 96, 800, 580]],
  ["right", [720, 28, 720, 776]],
  ["full", [0, 28, 1440, 872]],
];

function musicState(layout) {
  return { windows: [{ id: "music", x: 102, y: 96, width: 800, height: 580, layout, isMaximized: Boolean(layout) }] };
}

for (const [layout, fullRect] of fullStates) {
  test(`MiniPlayer and the ${layout ?? "normal"} Music window each keep their own place`, () => {
    const full = musicState(layout);
    assert.deepEqual(shown(full), fullRect);

    const mini = layoutTo(full, "mini");
    assert.deepEqual(shown(mini), [342, 205, 320, 146]);

    const moved = moveTo(mini, 820, 600);
    assert.deepEqual(shown(moved), [820, 600, 320, 146]);

    const restored = layoutTo(moved, null);
    assert.deepEqual(shown(restored), fullRect);
    assert.equal(restored.windows[0].layout, layout);
    assert.equal(restored.windows[0].isMaximized, Boolean(layout));

    assert.deepEqual(shown(layoutTo(restored, "mini")), [820, 600, 320, 146]);
  });
}

const setRect = (state, rect) => windowReducer(state, { type: "UPDATE_RECT", payload: { appId: "music", rect } });

test("the MiniPlayer first opens over the window as the screen shows it", () => {
  const wide = setRect(musicState(), { x: 230, width: 1238 });
  assert.deepEqual(shown(wide), [202, 96, 1238, 580]);
  const mini = windowReducer(wide, { type: "LAYOUT", payload: { appId: "music", layout: "mini", viewport } });
  assert.deepEqual(shown(mini), [661, 205, 320, 146]);
  assert.equal(layoutTo(mini, null).windows[0].x, 230);
});

test("a panel makes the MiniPlayer taller and leaves both places alone", () => {
  const mini = layoutTo(musicState(), "mini");
  const open = setRect(mini, { miniPanel: true });
  // It moves up only as far as the screen needs.
  assert.deepEqual(shown(open), [342, 58, 320, 746]);
  assert.deepEqual(shown(layoutTo(open, null)), [102, 96, 800, 580]);
  assert.deepEqual(shown(layoutTo(layoutTo(open, null), "mini")), [342, 58, 320, 746]);
  assert.deepEqual(shown(setRect(open, { miniPanel: false })), [342, 205, 320, 146]);
});

test("a rectangle update can depend on the remembered one, and never moves a zoomed window", () => {
  const widen = win => ({ width: Math.max(win.width, 1238) });
  assert.deepEqual(shown(setRect(musicState(), widen)), [102, 96, 1238, 580]);
  const wide = setRect(musicState(), { width: 1300 });
  assert.deepEqual(shown(setRect(wide, widen)), [102, 96, 1300, 580]);
  assert.deepEqual(shown(setRect(musicState("right"), widen)), [720, 28, 720, 776]);
  assert.equal(setRect(musicState("right"), widen).windows[0].width, 800);
});

test("Zoom and tiling also leave the MiniPlayer without losing either place", () => {
  const mini = moveTo(layoutTo(musicState(), "mini"), 40, 500);

  const zoomed = windowReducer(mini, { type: "MAXIMIZE", payload: { appId: "music" } });
  assert.deepEqual(shown(zoomed), [102, 96, 800, 580]);
  assert.deepEqual(shown(layoutTo(zoomed, "mini")), [40, 500, 320, 146]);

  const tiled = layoutTo(mini, "left");
  assert.deepEqual(shown(tiled), [0, 28, 720, 776]);
  assert.deepEqual(shown(layoutTo(tiled, "mini")), [40, 500, 320, 146]);
  assert.deepEqual(shown(layoutTo(tiled, null)), [102, 96, 800, 580]);
});

const settle = () => new Promise(resolve => setImmediate(resolve));

function fakeWindow() {
  const animations = [];
  const transition = { transitionProperty: "width", finished: false, finish() { this.finished = true; } };
  const opening = { animationName: "window-open", finished: false, finish() { this.finished = true; } };
  return {
    animations, transition, opening,
    isConnected: true,
    style: { transform: "translate3d(10px, 20px, 0)" },
    animate(keyframes, options) {
      const { duration = options, fill } = options;
      const animation = { keyframes, duration, fill, state: "running" };
      animation.finished = new Promise((resolve, reject) => {
        animation.finish = () => { animation.state = "finished"; resolve(); };
        animation.cancel = () => {
          if (animation.state === "running") reject(new Error("AbortError"));
          animation.state = "idle";
        };
      });
      animations.push(animation);
      return animation;
    },
    getAnimations: () => [transition, opening],
    get visible() {
      return animations.every(({ state, fill }) => state === "idle" || (state === "finished" && fill !== "forwards"));
    },
  };
}

test("swapWindow fades out, commits while hidden, then shows the new window at once", async () => {
  const { swapWindow } = await import("./windowSwap.js");
  const element = fakeWindow();
  let commits = 0;
  const done = swapWindow(element, () => {
    assert.equal(element.visible, false);
    commits += 1;
  });

  const [fade] = element.animations;
  assert.equal(fade.duration, 165);
  assert.deepEqual(fade.keyframes, { opacity: 0, transform: "translate3d(10px, 20px, 0) scale(.98)" });
  await settle();
  assert.equal(commits, 0);

  fade.finish();
  await settle();
  assert.equal(commits, 1);
  assert.equal(element.visible, false);
  assert.equal(element.transition.finished, true);
  assert.equal(element.opening.finished, false);

  const hold = element.animations[1];
  assert.equal(hold.duration, 100);
  hold.finish();
  await done;
  assert.equal(element.visible, true);
  assert.equal(element.animations.length, 2);
});

test("swapWindow ignores a second call until the first one ends", async () => {
  const { swapWindow } = await import("./windowSwap.js");
  const element = fakeWindow();
  const commits = [];
  const done = swapWindow(element, () => commits.push("first"));
  swapWindow(element, () => commits.push("during fade"));
  element.animations[0].finish();
  await settle();
  swapWindow(element, () => commits.push("during hold"));
  element.animations[1].finish();
  await done;
  assert.deepEqual(commits, ["first"]);
  assert.equal(element.animations.length, 2);

  swapWindow(element, () => commits.push("next"));
  element.animations[2].finish();
  await settle();
  assert.deepEqual(commits, ["first", "next"]);
});

test("swapWindow commits at once when motion is reduced, hidden or unavailable", async () => {
  const { swapWindow } = await import("./windowSwap.js");
  const cases = {
    "reduced motion preference": () => {
      browserWindow.matchMedia = query => ({ matches: query === "(prefers-reduced-motion: reduce)" });
    },
    "reduce-motion class": () => {
      browserWindow.matchMedia = originalMatchMedia;
      document.documentElement.classList.add("reduce-motion");
    },
    "hidden page": () => {
      document.documentElement.classList.remove("reduce-motion");
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
    },
    "no element.animate": element => {
      delete document.hidden;
      delete element.animate;
    },
  };
  for (const [name, arrange] of Object.entries(cases)) {
    const element = fakeWindow();
    arrange(element);
    let commits = 0;
    swapWindow(element, () => { commits += 1; });
    assert.equal(commits, 1, name);
    assert.equal(element.animations.length, 0, name);
  }
});

test("swapWindow does not commit for a window that closed during the fade", async () => {
  const { swapWindow } = await import("./windowSwap.js");
  const element = fakeWindow();
  let commits = 0;
  const done = swapWindow(element, () => { commits += 1; });
  element.isConnected = false;
  element.animations[0].finish();
  await done;
  assert.equal(commits, 0);
  assert.equal(element.animations.length, 1);
});

test("swapWindow always ends committed and visible when an animation is cancelled or fails", async () => {
  const { swapWindow } = await import("./windowSwap.js");
  let commits = 0;
  const commit = () => { commits += 1; };

  const cancelled = fakeWindow();
  const done = swapWindow(cancelled, commit);
  cancelled.animations[0].cancel();
  await settle();
  assert.equal(commits, 1);
  cancelled.animations[1].cancel();
  await done;
  assert.equal(cancelled.visible, true);

  const failing = fakeWindow();
  failing.animate = () => { throw new Error("unsupported keyframes"); };
  await swapWindow(failing, commit);
  assert.equal(commits, 2);
  assert.equal(failing.visible, true);
});
