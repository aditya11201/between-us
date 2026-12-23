import assert from "node:assert/strict";
import { after, afterEach, before } from "node:test";
import { createServer } from "vite";
import { createDom } from "./dom.js";
import { setupHarness, unmountMount } from "./harness.js";
import { waitForPreviewState } from "./waitForCondition.js";

function stubAudio(audio, browserWindow) {
  const calls = { play: 0, pause: 0, load: 0 };
  let paused = true;
  let currentTime = 0;
  Object.defineProperties(audio, {
    duration: { get: () => 213 },
    paused: { get: () => paused },
    currentTime: { get: () => currentTime, set: value => { currentTime = value; } },
  });
  const emit = type => audio.dispatchEvent(new browserWindow.Event(type));
  audio.load = () => { calls.load += 1; };
  audio.play = () => {
    calls.play += 1;
    paused = false;
    emit("play");
    return Promise.resolve();
  };
  audio.pause = () => {
    calls.pause += 1;
    paused = true;
    emit("pause");
  };
  return { calls, emit };
}

// The real Music window with the menu bar and a silent audio element.
export function setupMusic() {
  const { browserWindow, document, projectRoot } = setupHarness();
  globalThis.CustomEvent = browserWindow.CustomEvent;
  const music = { browserWindow, document };
  let vite, React, createRoot, mount;

  before(async () => {
    vite = await createServer({
      configFile: `${projectRoot}vite.config.js`,
      server: { hmr: false, middlewareMode: true, ws: false },
      appType: "custom",
    });
    ({ default: React } = await import("react"));
    ({ createRoot } = await import("react-dom/client"));
    music.act = React.act;
    music.dom = createDom(React.act, browserWindow, document);
    music.providers = await vite.ssrLoadModule("/src/core/providers/index.js");
    Object.assign(music, await vite.ssrLoadModule("/src/core/appCommands.js"));
    Object.assign(music, await vite.ssrLoadModule("/src/features/music/MusicProvider.jsx"));
    Object.assign(music, await vite.ssrLoadModule("/src/features/menubar/MenuBar.jsx"));
    Object.assign(music, await vite.ssrLoadModule("/src/windows/index.js"));
    await vite.ssrLoadModule("/src/features/music/MusicContent.jsx");
  });

  after(async () => {
    await vite.close();
    browserWindow.close();
  });

  afterEach(async () => {
    await unmountMount(music.act, mount);
    document.body.replaceChildren();
    browserWindow.localStorage.clear();
  });

  function Shell() {
    const manager = music.providers.useWindowManager();
    music.player = music.usePlayer();
    const [registry] = React.useState(() => new Map());
    return React.createElement(music.AppCommands.Provider, { value: registry },
      React.createElement("button", { id: "open-music", onClick: () => manager.openApp("music", "Music") }),
      React.createElement(music.MenuBar, {
        activeApp: manager.activeWin, windows: manager.windows, minimizedApps: manager.minimizedApps,
        openApp: manager.openApp, onLayout: manager.layoutWindow,
      }),
      React.createElement(music.WindowList));
  }

  const find = selector => mount.container.querySelector(selector);
  const all = selector => [...mount.container.querySelectorAll(selector)];
  const byLabel = label => find(`.music button[aria-label="${label}"]`);
  const byText = (selector, text) => all(selector).find(node => node.textContent === text);
  const texts = selector => all(selector).map(node => node.textContent);

  async function openMenu(name) {
    await music.dom.click(find(`.menuBar__left button[aria-label="${name}"]`));
    return all('.menuBar__left [role="menuitem"]');
  }

  return Object.assign(music, {
    find, all, byLabel, byText, texts, openMenu,
    windowSize: () => [find(".app-window").style.width, find(".app-window").style.height],

    async mountMusic() {
      const container = document.createElement("div");
      document.body.append(container);
      mount = { container, root: createRoot(container) };
      const { ThemeProvider, DisplaySettingsProvider, WindowManagerProvider } = music.providers;
      await music.act(async () => mount.root.render(
        [ThemeProvider, DisplaySettingsProvider, WindowManagerProvider, music.MusicProvider]
          .reduceRight((child, Provider) => React.createElement(Provider, null, child), React.createElement(Shell)),
      ));
      const audio = find("audio");
      const stub = stubAudio(audio, browserWindow);
      await music.dom.click(find("#open-music"));
      await waitForPreviewState(music.act, container, node => node.querySelector(".music"), "Music window");
      return { audio, ...stub };
    },

    async playAt(audio, emit, seconds) {
      await music.dom.click(find(".music-table .music-track-main"));
      await music.act(async () => emit("loadedmetadata"));
      audio.currentTime = seconds;
      await music.act(async () => emit("timeupdate"));
      assert.equal(audio.paused, false);
    },

    // An item in the menu bar.
    async choose(menu, label) {
      const item = (await openMenu(menu)).find(node => node.textContent === label);
      assert.ok(item, `${menu} has ${label}`);
      assert.equal(item.disabled, false);
      await music.dom.click(item);
    },

    // An item in a menu that a button in the window opens.
    async pick(button, label) {
      await music.dom.click(button);
      const item = all(".music-menu button").find(node => node.textContent === label);
      assert.ok(item, `the menu has ${label}`);
      assert.equal(item.disabled, false);
      await music.dom.click(item);
    },

    section: label => music.dom.click(byText(".music-sidebar-item", label)),
  });
}
