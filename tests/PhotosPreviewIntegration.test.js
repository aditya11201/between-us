import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { compile } from "sass";
import { createServer } from "vite";
import { waitForPreviewState as waitForPreviewStateShared } from "./testUtils/waitForCondition.js";
import { setupHarness, unmountMount } from "./testUtils/harness.js";
import { createDom } from "./testUtils/dom.js";

const { browserWindow, document, projectRoot } = setupHarness();
Object.assign(globalThis, {
  getComputedStyle: browserWindow.getComputedStyle.bind(browserWindow),
});

let vite;
let React;
let act;
let createRoot;
let AppWindow;
let WindowContext;
let PhotoCard;
let PhotoGrid;
let PhotoPreviewContent;
let PhotosContent;
let PhotosLibrary;
const catalog = Array.from({ length: 6 }, (_, index) => ({
  id: String(index), name: `fixture-${index}.webp`, url: `/fixture-${index}.webp`,
}));
const library = { catalog, sections: [{ id: "sample", label: "Sample", photos: catalog }] };
let photosStyle;
let dom;
const mountedRoots = [];

before(async () => {
  vite = await createServer({
    configFile: `${projectRoot}vite.config.js`,
    server: { hmr: false, middlewareMode: true, ws: false },
    appType: "custom",
  });

  ({ default: React, act } = await import("react"));
  ({ createRoot } = await import("react-dom/client"));
  ({ AppWindow, WindowContext } = await vite.ssrLoadModule(
    "/src/windows/AppWindow/AppWindow.jsx",
  ));
  ({ PhotoPreviewContent } = await vite.ssrLoadModule(
    "/src/features/photos/PhotoPreviewContent.jsx",
  ));
  ({ PhotoCard } = await vite.ssrLoadModule(
    "/src/features/photos/PhotoCard.jsx",
  ));
  ({ PhotoGrid } = await vite.ssrLoadModule(
    "/src/features/photos/PhotoGrid.jsx",
  ));
  ({ PhotosContent, PhotosLibrary } = await vite.ssrLoadModule(
    "/src/features/photos/PhotosContent.jsx",
  ));
  photosStyle = document.createElement("style");
  photosStyle.textContent = compile(
    `${projectRoot}src/styles/components/Photos/Photos.scss`,
  ).css;
  document.head.append(photosStyle);
  dom = createDom(act, browserWindow, document);
});

after(async () => {
  photosStyle?.remove();
  await vite.close();
  browserWindow.close();
});

afterEach(async () => {
  for (const { root, container } of mountedRoots.splice(0)) {
    await unmountMount(act, { root, container });
  }
});

function createWindowControls() {
  return {
    onClose: () => {},
    onMinimize: () => {},
    onZoom: () => {},
    onFocus: () => {},
    onTitlePointerDown: () => {},
  };
}

const pointerEvent = (type, clientX, clientY) => {
  const event = new browserWindow.MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX,
    clientY,
  });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    pointerType: { value: "touch" },
    isPrimary: { value: true },
  });
  return event;
};

async function renderPreview(photo, controls = createWindowControls()) {
  const { container, root } = createMountedRoot();

  await act(async () => {
    root.render(
      React.createElement(
        WindowContext.Provider,
        { value: controls },
        React.createElement(PhotoPreviewContent, { photo }),
      ),
    );
  });

  return { container, root };
}

function createMountedRoot() {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const mounted = { container, root };
  mountedRoots.push(mounted);
  return mounted;
}

function waitForPreviewState(container, predicate, description) {
  return waitForPreviewStateShared(act, container, predicate, description);
}

async function unmountRendered({ container, root }) {
  const mountedIndex = mountedRoots.findIndex((mounted) =>
    mounted.container === container && mounted.root === root,
  );
  if (mountedIndex >= 0) mountedRoots.splice(mountedIndex, 1);
  await unmountMount(act, { root, container });
}

function collectCssRules(rules = photosStyle.sheet.cssRules) {
  return [...rules].flatMap((rule) => [
    rule,
    ...(rule.cssRules ? collectCssRules(rule.cssRules) : []),
  ]);
}

function findStyleRule(selector, rules = photosStyle.sheet.cssRules) {
  return collectCssRules(rules).find((rule) =>
    typeof rule.selectorText === "string" &&
    rule.selectorText.split(",").some((candidate) => candidate.trim() === selector),
  );
}

function findConditionalRule(predicate) {
  return collectCssRules().find((rule) =>
    typeof rule.conditionText === "string" && predicate(rule.conditionText),
  );
}

test("keeps modified-click selection while opening the complete photo on double-click", async () => {
  const photo = {
    id: "favorites/double-click-fixture.webp",
    name: "double-click-fixture.webp",
    url: "/between-us/assets/double-click-fixture.webp",
  };
  const photos = [photo];
  const selectedPhotoIds = new Set();
  const openAppCalls = [];
  const { container, root } = createMountedRoot();

  const renderSection = () => root.render(
    React.createElement(PhotoGrid, {
      label: "Favorites",
      photos,
      columns: 5,
      selectedIds: new Set(selectedPhotoIds),
      onToggle: (photoId, additive) => {
        if (additive) {
          if (selectedPhotoIds.has(photoId)) selectedPhotoIds.delete(photoId);
          else selectedPhotoIds.add(photoId);
        } else {
          selectedPhotoIds.clear();
          selectedPhotoIds.add(photoId);
        }
      },
      onOpen: (photo) => openAppCalls.push([`preview:${photo.id}`, "Preview", photo]),
    }),
  );

  await act(async () => {
    renderSection();
  });

  const card = container.querySelector(".photos-card");
  assert.ok(card);

  await act(async () => {
    dom.dispatch(card, "click", { ctrlKey: true });
    renderSection();
  });
  assert.equal(card.getAttribute("aria-pressed"), "true");

  await dom.doubleClick(card);

  assert.equal(card.getAttribute("aria-pressed"), "true");
  assert.deepEqual(openAppCalls, [[`preview:${photo.id}`, "Preview", photo]]);
  await unmountRendered({ container, root });
});

test("renders Drive video cards as muted metadata-only video targets", async () => {
  const photo = {
    id: "drive:videos/clip.mp4",
    name: "clip.mp4",
    url: "https://drive.google.com/uc?id=VIDEO_1",
    mediaType: "video",
  };
  const { container, root } = createMountedRoot();

  await act(async () => {
    root.render(
      React.createElement(PhotoCard, {
        photo,
        selected: false,
        onToggle: () => {},
        onDoubleClick: () => {},
      }),
    );
  });

  const card = container.querySelector(".photos-card");
  const video = card?.querySelector("video");
  assert.ok(card);
  assert.ok(video);
  assert.equal(card.querySelector("img"), null);
  assert.equal(video.getAttribute("src"), photo.url);
  assert.equal(video.muted, true);
  assert.equal(video.hasAttribute("playsinline"), true);
  assert.equal(video.getAttribute("preload"), "metadata");
  assert.equal(video.controls, false);
  assert.equal(card.getAttribute("aria-label"), photo.name);

  await unmountRendered({ container, root });
});

test("renders a photo payload in a contain-fit preview and delegates window controls", async () => {
  const calls = {
    close: 0,
    minimize: 0,
    zoom: 0,
    drag: 0,
  };
  const controls = {
    onClose: () => { calls.close += 1; },
    onMinimize: () => { calls.minimize += 1; },
    onZoom: () => { calls.zoom += 1; },
    onFocus: () => {},
    onTitlePointerDown: () => { calls.drag += 1; },
  };
  const photo = {
    id: "favorites/sunset.webp",
    name: "sunset.webp",
    url: "/between-us/assets/sunset.webp",
  };
  const { container, root } = await renderPreview(photo, controls);

  const image = container.querySelector(".photos-preview__image");
  assert.ok(container.querySelector(".photos-preview"));
  assert.equal(image.getAttribute("src"), photo.url);
  assert.equal(image.getAttribute("alt"), photo.name);
  assert.equal(image.style.objectFit, "contain");

  const titlebar = container.querySelector(".photos-preview__titlebar");
  await act(async () => {
    dom.dispatch(titlebar, "pointerdown", { button: 0 });
  });
  assert.equal(calls.drag, 1);

  await act(async () => {
    dom.dispatch(container.querySelector(".photos-preview__search"), "pointerdown", { button: 0 });
  });
  assert.equal(calls.drag, 1);

  const closeButton = container.querySelector('[aria-label="Close window"]');
  await act(async () => {
    dom.dispatch(closeButton, "pointerdown", { button: 0 });
    dom.dispatch(closeButton, "click");
    container.querySelector('[aria-label="Minimize window"]').click();
    container.querySelector('[aria-label="Zoom window"]').click();
  });

  assert.equal(calls.drag, 1);
  assert.equal(calls.close, 1);
  assert.equal(calls.minimize, 1);
  assert.equal(calls.zoom, 1);

  await unmountRendered({ container, root });
});

test("renders a normalized preview image in contain-fit mode", async () => {
  // Arrange: use a preview URL with surrounding whitespace to verify normalization.
  const photo = {
    id: "favorites/panorama.webp",
    name: "panorama.webp",
    url: "  /between-us/assets/panorama.webp  ",
  };
  const rendered = await renderPreview(photo);
  const image = rendered.container.querySelector(".photos-preview__image");
  assert.ok(image);

  // Assert: URL normalization and the rendered image contract are stable.
  assert.equal(image.getAttribute("src"), "/between-us/assets/panorama.webp");
  assert.equal(image.style.objectFit, "contain");
  assert.equal(
    browserWindow.getComputedStyle(image).objectFit,
    "contain",
  );

  await unmountRendered(rendered);
});

test("renders a Drive video in the preview stage and thumbnail strip", async () => {
  const photo = {
    id: "drive:videos/clip.mp4",
    name: "clip.mp4",
    url: "https://drive.google.com/uc?id=VIDEO_1",
    mediaType: "video",
  };
  const rendered = await renderPreview(photo);
  const video = rendered.container.querySelector(".photos-preview__video");
  const thumbnailVideo = rendered.container.querySelector(
    ".photos-preview__thumbnail video",
  );

  assert.ok(video);
  assert.equal(video.getAttribute("src"), photo.url);
  assert.equal(video.controls, true);
  assert.equal(video.hasAttribute("playsinline"), true);
  assert.equal(video.getAttribute("preload"), "metadata");
  assert.equal(rendered.container.querySelector(".photos-preview__image"), null);
  assert.ok(thumbnailVideo);
  assert.equal(
    rendered.container.querySelector(".photos-preview__thumbnail img"),
    null,
  );
  assert.equal(thumbnailVideo.muted, true);
  assert.equal(thumbnailVideo.hasAttribute("playsinline"), true);
  assert.equal(thumbnailVideo.getAttribute("preload"), "metadata");

  await unmountRendered(rendered);
});

test("renders an explicit fallback when the preview payload is missing", async () => {
  // Arrange: mount Preview without a photo payload.
  const rendered = await renderPreview();

  // Act: read the fallback rendered by the real component.
  const fallback = rendered.container.querySelector('[role="status"]');

  // Assert: missing data never leaves a broken image-only surface.
  assert.ok(fallback);
  assert.match(fallback.textContent, /Preview unavailable/);
  assert.match(fallback.textContent, /No photo is available to preview\./);
  assert.equal(rendered.container.querySelector("img"), null);
  assert.equal(rendered.container.querySelector(".photos-preview__thumbnail"), null);

  await unmountRendered(rendered);
});

test("renders a fallback for a missing or blank photo URL", async () => {
  for (const photo of [
    { id: "favorites/unknown.webp", name: "unknown.webp" },
    { id: "favorites/blank.webp", name: "blank.webp", url: "   " },
  ]) {
    // Arrange: provide a photo payload that cannot identify an image URL.
    const rendered = await renderPreview(photo);

    // Act: inspect the rendered preview state.
    const fallback = rendered.container.querySelector('[role="status"]');

    // Assert: both absent and whitespace-only URLs use the local fallback.
    assert.ok(fallback);
    assert.match(fallback.textContent, /Preview unavailable/);
    assert.match(fallback.textContent, /This photo could not be loaded\./);
    assert.equal(rendered.container.querySelector("img"), null);

    await unmountRendered(rendered);
  }
});

test("replaces an image-error event with the local preview fallback", async () => {
  // Arrange: mount a preview with a URL so an image element is initially present.
  const rendered = await renderPreview({
    id: "favorites/broken.webp",
    name: "broken.webp",
    url: "/between-us/assets/broken.webp",
  });
  const image = rendered.container.querySelector(".photos-preview__image");
  assert.ok(image);

  // Act: simulate the browser reporting a failed image load.
  await act(async () => {
    dom.dispatch(image, "error");
  });

  // Assert: the failed image is removed and the accessible fallback is shown.
  assert.equal(rendered.container.querySelector(".photos-preview__image"), null);
  const fallback = rendered.container.querySelector('[role="status"]');
  assert.ok(fallback);
  assert.match(fallback.textContent, /Preview unavailable/);
  assert.match(fallback.textContent, /This photo could not be loaded\./);

  await act(async () => fallback.querySelector("button").click());
  assert.equal(rendered.container.querySelector(".photos-preview__image").getAttribute("src"),
    "/between-us/assets/broken.webp");
  assert.equal(rendered.container.querySelector(".photos-preview__fallback"), null);

  await unmountRendered(rendered);
});

test("resets failed preview state on payload changes and removes the root cleanly", async () => {
  // Arrange: keep the surrounding document count so this test can detect leaks.
  const initialPreviewCount = document.body.querySelectorAll(".photos-preview").length;
  const firstPhoto = {
    id: "favorites/broken.webp",
    name: "broken.webp",
    url: "/between-us/assets/broken.webp",
  };
  const nextPhoto = {
    id: "favorites/mountain.webp",
    name: "mountain.webp",
    url: "/between-us/assets/mountain.webp",
  };
  const rendered = await renderPreview(firstPhoto);

  // Act: fail the first image, then update the same mounted root with a new payload.
  await act(async () => {
    dom.dispatch(rendered.container.querySelector("img"), "error");
  });
  await act(async () => {
    rendered.root.render(
      React.createElement(
        WindowContext.Provider,
        { value: createWindowControls() },
        React.createElement(PhotoPreviewContent, { photo: nextPhoto }),
      ),
    );
  });
  await waitForPreviewState(
    rendered.container,
    (root) =>
      root.querySelector(".photos-preview__image")?.getAttribute("src") ===
      nextPhoto.url,
    "new preview image after a payload change",
  );

  // Assert: a new URL gets a fresh image and never duplicates the Preview surface.
  const image = rendered.container.querySelector(".photos-preview__image");
  assert.ok(image);
  assert.equal(image.getAttribute("src"), nextPhoto.url);
  assert.equal(rendered.container.querySelectorAll(".photos-preview").length, 1);

  await unmountRendered(rendered);
  assert.equal(
    document.body.querySelectorAll(".photos-preview").length,
    initialPreviewCount,
  );
});

test("preview controls render and receive visible keyboard focus", async () => {
  const { container, root } = await renderPreview({
    id: "favorites/sunset.webp",
    name: "sunset.webp",
    url: "/between-us/assets/sunset.webp",
  });
  const preview = container.querySelector(".photos-preview");
  const buttons = container.querySelectorAll(".photos-preview__traffic-light");

  assert.ok(preview);
  assert.equal(buttons.length, 3);
  buttons[0].focus();
  assert.equal(document.activeElement, buttons[0]);

  await unmountRendered({ container, root });
});

test("Preview exposes the Image Viewer toolbar and a toggleable thumbnail sidebar", async () => {
  const photo = {
    id: "favorites/sunset.webp",
    name: "sunset.webp",
    url: "/between-us/assets/sunset.webp",
  };
  const rendered = await renderPreview(photo);

  for (const label of [
    "Zoom out",
    "Zoom in",
    "Fit to window",
    "Rotate Clockwise",
    "Show Info",
    "Share",
    "Search",
  ]) {
    assert.ok(
      rendered.container.querySelector(`[aria-label="${label}"]`),
      `Preview exposes ${label}`,
    );
  }

  assert.ok(rendered.container.querySelector(".photos-preview__sidebar"));
  const preview = rendered.container.querySelector(".photos-preview");
  assert.ok(preview.classList.contains("photos-preview--sidebar-open"));
  assert.equal(
    rendered.container.querySelector(".photos-preview__sidebar").parentElement,
    preview,
  );
  assert.ok(
    rendered.container.querySelector('[aria-label="Select sunset.webp"]'),
  );
  const titlebar = rendered.container.querySelector(".photos-preview__titlebar");
  const trafficLights = titlebar.querySelector(".photos-preview__traffic-lights");
  const sidebarToggle = titlebar.querySelector('[aria-label="Hide Sidebar"]');
  const title = titlebar.querySelector(".photos-preview__title");
  const titlebarChildren = [...titlebar.children];
  assert.ok(trafficLights);
  assert.equal(titlebar.querySelectorAll(".photos-preview__traffic-lights").length, 1);
  assert.equal(
    rendered.container.querySelector(".photos-preview__sidebar .photos-preview__traffic-lights"),
    null,
  );
  assert.equal(
    rendered.container.querySelector(".photos-preview__sidebar [aria-label=\"Hide Sidebar\"]"),
    null,
  );
  assert.ok(sidebarToggle);
  assert.ok(title);
  assert.ok(titlebarChildren.indexOf(trafficLights) < titlebarChildren.indexOf(sidebarToggle));
  assert.ok(titlebarChildren.indexOf(sidebarToggle) < titlebarChildren.indexOf(title));
  assert.ok(
    title.textContent === "sunset.webp",
  );
  const toolbar = rendered.container.querySelector(".photos-preview__toolbar");
  assert.ok(toolbar);
  assert.equal(toolbar.getAttribute("role"), "toolbar");
  assert.equal(
    rendered.container.querySelector(".photos-preview__titlebar").contains(toolbar),
    true,
  );
  assert.equal(sidebarToggle.getAttribute("aria-expanded"), "true");
  assert.ok(rendered.container.querySelector('input[type="search"]'));
  assert.ok(rendered.container.querySelector('[aria-label="Add images"]'));

  const hideSidebar = rendered.container.querySelector(
    '[aria-label="Hide Sidebar"]',
  );
  await act(async () => hideSidebar.click());
  assert.equal(rendered.container.querySelector(".photos-preview__sidebar"), null);
  assert.equal(preview.classList.contains("photos-preview--sidebar-open"), false);

  const showSidebar = rendered.container.querySelector(
    '[aria-label="Show Sidebar"]',
  );
  await act(async () => showSidebar.click());
  assert.ok(rendered.container.querySelector(".photos-preview__sidebar"));
  assert.ok(preview.classList.contains("photos-preview--sidebar-open"));
  assert.ok(rendered.container.querySelector('[aria-label="Hide Sidebar"]'));

  await unmountRendered(rendered);
});

test("Preview gives each window unique panel ids and matching controls", async () => {
  const photo = {
    id: "favorites/sunset.webp",
    name: "sunset.webp",
    url: "/between-us/assets/sunset.webp",
  };
  const first = await renderPreview(photo);
  const second = await renderPreview(photo);
  const firstSidebar = first.container.querySelector(".photos-preview__sidebar");
  const secondSidebar = second.container.querySelector(".photos-preview__sidebar");
  const firstSidebarToggle = first.container.querySelector('[aria-label="Hide Sidebar"]');
  const secondSidebarToggle = second.container.querySelector('[aria-label="Hide Sidebar"]');

  assert.notEqual(firstSidebar.id, secondSidebar.id);
  assert.equal(firstSidebarToggle.getAttribute("aria-controls"), firstSidebar.id);
  assert.equal(secondSidebarToggle.getAttribute("aria-controls"), secondSidebar.id);

  await act(async () => {
    first.container.querySelector('[aria-label="Show Info"]').click();
    second.container.querySelector('[aria-label="Show Info"]').click();
  });

  const firstInspector = first.container.querySelector(".photos-preview__inspector");
  const secondInspector = second.container.querySelector(".photos-preview__inspector");
  assert.notEqual(firstInspector.id, secondInspector.id);
  assert.equal(
    first.container.querySelector('[aria-label="Show Info"]').getAttribute("aria-controls"),
    firstInspector.id,
  );
  assert.equal(
    second.container.querySelector('[aria-label="Show Info"]').getAttribute("aria-controls"),
    secondInspector.id,
  );

  await unmountRendered(first);
  await unmountRendered(second);
});

test("Preview returns focus to replacement controls when panels toggle", async () => {
  const rendered = await renderPreview({
    id: "favorites/sunset.webp",
    name: "sunset.webp",
    url: "/between-us/assets/sunset.webp",
  });
  const hideSidebar = rendered.container.querySelector('[aria-label="Hide Sidebar"]');
  hideSidebar.focus();

  await act(async () => hideSidebar.click());
  const showSidebar = rendered.container.querySelector('[aria-label="Show Sidebar"]');
  assert.ok(document.activeElement === showSidebar);

  showSidebar.focus();
  await act(async () => showSidebar.click());
  const visibleHideSidebar = rendered.container.querySelector('[aria-label="Hide Sidebar"]');
  assert.ok(document.activeElement === visibleHideSidebar);

  const showInfo = rendered.container.querySelector('[aria-label="Show Info"]');
  showInfo.focus();
  await act(async () => showInfo.click());
  const hideInfo = rendered.container.querySelector('[aria-label="Hide Info"]');
  hideInfo.focus();
  await act(async () => hideInfo.click());
  assert.ok(
    document.activeElement === rendered.container.querySelector('[aria-label="Show Info"]'),
  );

  await unmountRendered(rendered);
});

test("Preview keyboard shortcuts update zoom, rotation, and metadata visibility", async () => {
  const rendered = await renderPreview({
    id: "favorites/sunset.webp",
    name: "sunset.webp",
    url: "/between-us/assets/sunset.webp",
  });
  const preview = rendered.container.querySelector(".photos-preview");

  preview.focus();
  await act(async () => {
    dom.dispatch(preview, "keydown", { key: "+" });
  });
  await act(async () => {
    dom.dispatch(preview, "keydown", { key: "r" });
    rendered.container.querySelector('[aria-label="Show Info"]').click();
  });

  assert.equal(
    rendered.container.querySelector(".photos-preview__zoom-value").textContent,
    "150%",
  );
  assert.equal(
    rendered.container.querySelector(".photos-preview__image").style.transform,
    "rotate(90deg) scale(1.5)",
  );
  assert.equal(
    rendered.container.querySelector('[aria-label="Fit to window"]').getAttribute(
      "aria-pressed",
    ),
    "false",
  );
  assert.ok(rendered.container.querySelector(".photos-preview__inspector"));

  await unmountRendered(rendered);
});

test("Preview closes transient panels with Escape without intercepting browser shortcuts", async () => {
  const calls = { close: 0 };
  const rendered = await renderPreview(
    {
      id: "favorites/sunset.webp",
      name: "sunset.webp",
      url: "/between-us/assets/sunset.webp",
    },
    { ...createWindowControls(), onClose: () => { calls.close += 1; } },
  );
  const preview = rendered.container.querySelector(".photos-preview");
  const searchInput = rendered.container.querySelector('input[type="search"]');
  const rotateButton = rendered.container.querySelector(
    '[aria-label="Rotate Clockwise"]',
  );

  searchInput.focus();
  await act(async () => {
    dom.dispatch(searchInput, "keydown", { key: "Escape" });
  });
  assert.ok(rendered.container.querySelector('input[type="search"]'));

  preview.focus();
  const browserShortcut = await act(async () =>
    dom.dispatch(preview, "keydown", { ctrlKey: true, key: "r" }),
  );
  assert.equal(browserShortcut.defaultPrevented, false);

  await act(async () => {
    dom.dispatch(preview, "keydown", { key: "Escape" });
  });
  assert.equal(calls.close, 0);

  await unmountRendered(rendered);
});

test("Dropped images start at a fresh fit state instead of inheriting the previous image transform", async () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: () => "blob://preview-test",
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => {},
  });

  try {
    const rendered = await renderPreview({
      id: "favorites/original.webp",
      name: "original.webp",
      url: "/between-us/assets/original.webp",
    });
    const preview = rendered.container.querySelector(".photos-preview");
    const image = rendered.container.querySelector(".photos-preview__image");
    await act(async () => {
      rendered.container.querySelector('[aria-label="Zoom in"]').click();
      rendered.container.querySelector('[aria-label="Rotate Clockwise"]').click();
    });

    const dropEvent = new browserWindow.Event("drop", { bubbles: true });
    Object.defineProperty(dropEvent, "dataTransfer", {
      value: {
        files: [new browserWindow.File(["image"], "dropped.png", { type: "image/png" })],
      },
    });
    await act(async () => preview.dispatchEvent(dropEvent));

    assert.equal(
      rendered.container.querySelector(".photos-preview__title").textContent,
      "dropped.png",
    );
    assert.equal(image.style.transform, "rotate(0deg) scale(1)");
    await unmountRendered(rendered);
  } finally {
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        value: originalCreateObjectURL,
      });
    } else {
      delete URL.createObjectURL;
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        value: originalRevokeObjectURL,
      });
    } else {
      delete URL.revokeObjectURL;
    }
  }
});

test("Share resolves bundled image URLs before copying them", async () => {
  const originalClipboard = browserWindow.navigator.clipboard;
  let copiedUrl = "";
  Object.defineProperty(browserWindow.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (value) => { copiedUrl = value; } },
  });

  try {
    const rendered = await renderPreview({
      id: "favorites/sunset.webp",
      name: "sunset.webp",
      url: "/between-us/assets/sunset.webp",
    });
    await act(async () => {
      rendered.container.querySelector('[aria-label="Share"]').click();
    });

    assert.equal(copiedUrl, "http://localhost/between-us/assets/sunset.webp");
    await unmountRendered(rendered);
  } finally {
    Object.defineProperty(browserWindow.navigator, "clipboard", {
      configurable: true,
      value: originalClipboard,
    });
  }
});

test("Filtered thumbnail keyboard navigation selects the visible image", async () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let objectUrlIndex = 0;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: () => `blob://filtered-${objectUrlIndex++}`,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => {},
  });

  try {
    const rendered = await renderPreview({
      id: "favorites/original.webp",
      name: "original.webp",
      url: "/between-us/assets/original.webp",
    });
    const preview = rendered.container.querySelector(".photos-preview");
    const dropEvent = new browserWindow.Event("drop", { bubbles: true });
    Object.defineProperty(dropEvent, "dataTransfer", {
      value: {
        files: [
          new browserWindow.File(["one"], "first.png", { type: "image/png" }),
          new browserWindow.File(["two"], "second.png", { type: "image/png" }),
        ],
      },
    });
    await act(async () => preview.dispatchEvent(dropEvent));
    await act(async () => {
      rendered.container.querySelector('[aria-label="Select original.webp"]').click();
    });

    const searchInput = rendered.container.querySelector('input[type="search"]');
    await dom.fill(searchInput, "second");
    assert.ok(rendered.container.querySelector('[aria-label="Select second.png"]'));
    preview.focus();
    await act(async () => {
      dom.dispatch(preview, "keydown", { key: "ArrowRight" });
    });

    assert.equal(
      rendered.container.querySelector(".photos-preview__title").textContent,
      "second.png",
    );
    await unmountRendered(rendered);
  } finally {
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        value: originalCreateObjectURL,
      });
    } else {
      delete URL.createObjectURL;
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        value: originalRevokeObjectURL,
      });
    } else {
      delete URL.revokeObjectURL;
    }
  }
});

test("Fit to window keeps a rotated image inside the available stage", async () => {
  const rendered = await renderPreview({
    id: "favorites/panorama.webp",
    name: "panorama.webp",
    url: "/between-us/assets/panorama.webp",
  });
  const image = rendered.container.querySelector(".photos-preview__image");
  const stage = rendered.container.querySelector(".photos-preview__stage");
  stage.style.padding = "40px";
  Object.defineProperties(stage, {
    clientWidth: { configurable: true, value: 680 },
    clientHeight: { configurable: true, value: 480 },
  });
  Object.defineProperties(image, {
    naturalWidth: { configurable: true, value: 1200 },
    naturalHeight: { configurable: true, value: 600 },
  });

  await act(async () => dom.dispatch(image, "load"));
  await act(async () => {
    rendered.container.querySelector('[aria-label="Rotate Clockwise"]').click();
  });
  await act(async () => {
    rendered.container.querySelector('[aria-label="Fit to window"]').click();
  });

  assert.equal(
    image.style.transform,
    "rotate(90deg) scale(0.666)",
  );

  await unmountRendered(rendered);
});

// The stage centre is at (440, 290). The 1200 x 800 image is drawn at 600 x 400,
// so at zoom Z the pan limits are 300 * (Z - 1) and 200 * (Z - 1).
async function renderMeasuredPreview() {
  const rendered = await renderPreview(
    { id: "favorites/lake.webp", name: "lake.webp", url: "/between-us/assets/lake.webp" },
    { ...createWindowControls(), isActive: true },
  );
  const image = rendered.container.querySelector(".photos-preview__image");
  const stage = rendered.container.querySelector(".photos-preview__stage");
  const captured = new Set();
  stage.getBoundingClientRect = () => ({ left: 100, top: 50, width: 680, height: 480 });
  Object.defineProperties(stage, {
    clientWidth: { configurable: true, value: 600 },
    clientHeight: { configurable: true, value: 400 },
  });
  Object.defineProperties(image, {
    clientWidth: { configurable: true, value: 600 },
    clientHeight: { configurable: true, value: 400 },
    naturalWidth: { configurable: true, value: 1200 },
    naturalHeight: { configurable: true, value: 800 },
    setPointerCapture: { value: id => captured.add(id) },
    hasPointerCapture: { value: id => captured.has(id) },
  });
  await act(async () => dom.dispatch(image, "load"));

  const send = async (type, init, extra) => {
    const event = new browserWindow.MouseEvent(type, { bubbles: true, cancelable: true, ...init });
    for (const [key, value] of Object.entries(extra)) Object.defineProperty(event, key, { value });
    await act(async () => image.dispatchEvent(event));
    return event;
  };
  return {
    ...rendered,
    image,
    press: label => act(async () => rendered.container.querySelector(`[aria-label="${label}"]`).click()),
    pinch: (factor, clientX, clientY) =>
      send("wheel", { ctrlKey: true, clientX, clientY }, { deltaX: 0, deltaY: -100 * Math.log(factor) }),
    scroll: (deltaX, deltaY) => send("wheel", {}, { deltaX, deltaY }),
    gesture: (type, scale, clientX, clientY) => send(type, { clientX, clientY }, { scale }),
    zoomText: () => rendered.container.querySelector(".photos-preview__zoom-value").textContent,
  };
}

function assertPlacement(image, zoom, x, y) {
  const scale = Number(image.style.transform.match(/scale\((.+)\)/)[1]);
  const offset = image.style.translate.split(" ").map(Number.parseFloat);
  const actual = [scale, offset[0], offset[1] ?? 0];
  [zoom, x, y].forEach((expected, index) => assert.ok(
    Math.abs(actual[index] - expected) < 1e-6,
    `zoom, x, y are ${actual} instead of ${[zoom, x, y]}`,
  ));
}

test("Preview pinch keeps the image point under the pointer", async () => {
  // (540, 340) is 100 right of and 50 below the centre. Doubling pushes the
  // centre the same distance the other way, so the point stays put.
  const wheel = await renderMeasuredPreview();
  const event = await wheel.pinch(2, 540, 340);
  assert.equal(event.defaultPrevented, true);
  assertPlacement(wheel.image, 2, -100, -50);
  assert.equal(wheel.image.style.transition, "none");

  const webkit = await renderMeasuredPreview();
  await webkit.gesture("gesturestart", 1, 540, 340);
  await webkit.gesture("gesturechange", 1.5, 540, 340);
  await webkit.gesture("gesturechange", 2, 540, 340);
  await webkit.gesture("gestureend", 2, 540, 340);
  assertPlacement(webkit.image, 2, -100, -50);
});

test("Preview toolbar zoom uses the centre after a pinch at the 400% limit", async () => {
  const preview = await renderMeasuredPreview();
  await preview.pinch(10, 440, 290);
  await preview.pinch(2, 640, 390);
  assertPlacement(preview.image, 4, 0, 0);

  await preview.press("Zoom out");
  assertPlacement(preview.image, 3, 0, 0);
  assert.notEqual(preview.image.style.transition, "none");
});

test("Preview scroll pans to the image edge and zooming out leaves no gap", async () => {
  const preview = await renderMeasuredPreview();
  assert.equal((await preview.scroll(30, 20)).defaultPrevented, false);
  assertPlacement(preview.image, 1, 0, 0);
  assert.equal(preview.image.dataset.pannable, "false");

  await preview.pinch(2, 440, 290);
  assert.equal(preview.image.dataset.pannable, "true");
  assert.equal((await preview.scroll(30, 20)).defaultPrevented, true);
  assertPlacement(preview.image, 2, -30, -20);
  await preview.scroll(6000, 6000);
  assertPlacement(preview.image, 2, -300, -200);

  await preview.press("Zoom out");
  assertPlacement(preview.image, 1.5, -150, -100);
});

test("Preview rotation turns the offset with the image and stays inside it", async () => {
  const preview = await renderMeasuredPreview();
  await preview.pinch(2, 440, 290);
  await preview.scroll(6000, 6000);
  await preview.press("Rotate Clockwise");

  // (-300, -200) turns to (200, -300). The turned image is 800 wide, so x stops at 100.
  assert.match(preview.image.style.transform, /^rotate\(90deg\)/);
  assertPlacement(preview.image, 2, 100, -300);
  assert.notEqual(preview.image.style.transition, "none");
});

test("Preview pinch finds its point again once a letterboxed image fills the view", async () => {
  const pinches = [
    (preview, scale) => preview.gesture("gesturechange", scale, 440, 320),
    (preview, scale, previous) => preview.pinch(scale / previous, 440, 320),
  ];
  for (const pinch of pinches) {
    const preview = await renderMeasuredPreview();
    // Drawn at 600 x 200, so the 400px high view leaves no vertical room before 200%.
    Object.defineProperty(preview.image, "naturalHeight", { configurable: true, value: 400 });
    await act(async () => dom.dispatch(preview.image, "load"));
    await preview.gesture("gesturestart", 1, 440, 320);
    if (pinch === pinches[1]) await preview.gesture("gestureend", 1, 440, 320);

    await pinch(preview, 1.5, 1);
    assertPlacement(preview.image, 1.5, 0, 0);
    await pinch(preview, 3, 1.5);
    // The pointer is 30 below the centre. Three times the size pushes the centre up by 60.
    assertPlacement(preview.image, 3, 0, -60);
  }
});

test("Preview pans until the image edge meets the edge of the padded stage", async () => {
  const preview = await renderMeasuredPreview();
  Object.defineProperties(preview.image.parentElement, {
    clientWidth: { configurable: true, value: 680 },
    clientHeight: { configurable: true, value: 480 },
  });
  await act(async () => dom.dispatch(preview.image, "load"));
  await preview.pinch(2, 440, 290);
  await preview.scroll(6000, 6000);
  // Drawn at 1200 x 800 in a 680 x 480 stage.
  assertPlacement(preview.image, 2, -260, -160);
});

test("Preview drags a rotated image that overflows at 100%", async () => {
  const preview = await renderMeasuredPreview();
  await preview.press("Zoom in");
  await preview.press("Rotate Clockwise");
  await preview.press("Actual Size");
  await act(async () => {
    preview.image.dispatchEvent(pointerEvent("pointerdown", 440, 290));
    preview.image.dispatchEvent(pointerEvent("pointermove", 480, 350));
  });
  assertPlacement(preview.image, 1, 0, 60);
  await act(async () => preview.image.dispatchEvent(pointerEvent("pointermove", 480, 900)));
  assertPlacement(preview.image, 1, 0, 100);
});

test("Preview zoom and pan in one window leave the other window alone", async () => {
  const first = await renderMeasuredPreview();
  const second = await renderMeasuredPreview();
  await first.pinch(3, 540, 340);
  const { transform, translate } = first.image.style;

  await second.pinch(2, 440, 290);
  await second.scroll(50, 40);
  assertPlacement(second.image, 2, -50, -40);
  assert.equal(first.image.style.transform, transform);
  assert.equal(first.image.style.translate, translate);
});

test("Preview Actual Size returns to 100% and a centred image", async () => {
  const preview = await renderMeasuredPreview();
  await preview.pinch(3, 540, 340);
  await preview.scroll(-6000, 6000);
  await preview.press("Actual Size");

  assert.equal(preview.zoomText(), "100%");
  assertPlacement(preview.image, 1, 0, 0);
});

test("Preview keeps its centre when the window resizes, without easing", async () => {
  const observers = [];
  globalThis.ResizeObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target) { this.target = target; observers.push(this); }
    disconnect() { this.target = null; }
  };
  try {
    const preview = await renderMeasuredPreview();
    const resize = () => act(async () => observers
      .filter(({ target }) => target === preview.image).forEach(observer => observer.callback()));
    await preview.pinch(3, 440, 290);
    await preview.scroll(300, 200);
    await preview.press("Zoom out");
    assertPlacement(preview.image, 2, -200, -400 / 3);

    // The first callback reports the size that is already known.
    await resize();
    assert.notEqual(preview.image.style.transition, "none");

    for (const el of [preview.image, preview.image.parentElement]) {
      Object.defineProperties(el, {
        clientWidth: { configurable: true, value: 300 },
        clientHeight: { configurable: true, value: 200 },
      });
    }
    await resize();
    assertPlacement(preview.image, 2, -100, -200 / 3);
    assert.equal(preview.image.style.transition, "none");
  } finally {
    for (const { root, container } of mountedRoots.splice(0)) await unmountMount(act, { root, container });
    delete globalThis.ResizeObserver;
  }
});

test("Photos Sass exposes preview control sizing and focus styles", () => {
  const previewRule = findStyleRule(".photos-preview");
  const titlebarRule = findStyleRule(".photos-preview__titlebar");
  const controlGroupRule = findStyleRule(".photos-preview__traffic-lights");
  const sidebarRule = findStyleRule(".photos-preview__sidebar");
  const titleRule = findStyleRule(".photos-preview__title");
  const openTitleRule = findStyleRule(
    ".photos-preview--sidebar-open .photos-preview__title",
  );
  const buttonRule = findStyleRule(".photos-preview__traffic-light");
  const focusRule = findStyleRule(
    ".photos-preview__traffic-light:focus-visible",
  );
  const dotRule = findStyleRule(".photos-preview__traffic-light::before");

  assert.ok(previewRule);
  assert.ok(titlebarRule);
  assert.ok(controlGroupRule);
  assert.ok(sidebarRule);
  assert.ok(titleRule);
  assert.equal(openTitleRule, undefined);
  assert.ok(buttonRule);
  assert.equal(previewRule.style.containerType, "inline-size");
  assert.equal(previewRule.style.containerName, "photos-preview");
  assert.equal(titlebarRule.style.display, "flex");
  assert.equal(titlebarRule.style.flexBasis, "60px");
  assert.equal(titlebarRule.style.minHeight, "60px");
  assert.equal(controlGroupRule.style.position, "static");
  assert.equal(controlGroupRule.style.gap, "0");
  assert.equal(controlGroupRule.style.marginRight, "4px");
  assert.equal(sidebarRule.style.top, "68px");
  assert.equal(sidebarRule.style.bottom, "8px");
  assert.equal(sidebarRule.style.left, "8px");
  assert.equal(sidebarRule.style.width, "232px");
  assert.equal(titleRule.style.minWidth, "0");
  assert.equal(titleRule.style.maxWidth, "340px");
  assert.equal(titleRule.style.flexBasis, "auto");
  assert.equal(titleRule.style.marginLeft, "6px");
  assert.equal(titleRule.style.fontSize, "15px");
  assert.equal(titleRule.style.fontWeight, "700");
  assert.equal(buttonRule.style.width, "44px");
  assert.equal(buttonRule.style.height, "44px");
  assert.equal(buttonRule.style.flexBasis, "44px");
  assert.equal(buttonRule.style.marginRight, "-25px");

  assert.ok(focusRule);
  assert.equal(focusRule.style.outlineStyle, "solid");
  assert.equal(focusRule.style.outlineWidth, "2px");
  assert.equal(focusRule.style.outlineOffset, "2px");

  assert.ok(dotRule);
  assert.equal(dotRule.style.position, "absolute");
  assert.equal(dotRule.style.width, "11px");
  assert.equal(dotRule.style.height, "11px");
});

test("Photos Sass exposes preview selectors and responsive styles", () => {
  for (const selector of [
    ".photos-preview",
    ".photos-preview__titlebar",
    ".photos-preview__traffic-lights",
    ".photos-preview__traffic-light",
    ".photos-preview__stage",
    ".photos-preview__image",
    ".photos-preview__fallback",
  ]) {
    assert.ok(findStyleRule(selector), `compiled Sass exposes ${selector}`);
  }

  const narrowLayoutRule = findConditionalRule((condition) =>
    condition.includes("photos-preview") && condition.includes("max-width: 360px"),
  );
  assert.ok(narrowLayoutRule);
  const narrowTitlebarRule = findStyleRule(
    ".photos-preview__titlebar",
    narrowLayoutRule.cssRules,
  );
  const narrowTitleRule = findStyleRule(
    ".photos-preview__title",
    narrowLayoutRule.cssRules,
  );
  const narrowStageRule = findStyleRule(
    ".photos-preview__stage",
    narrowLayoutRule.cssRules,
  );
  assert.ok(narrowTitlebarRule);
  assert.ok(narrowTitleRule);
  assert.ok(narrowStageRule);
  assert.equal(narrowTitlebarRule.style.display, "flex");
  assert.equal(narrowTitlebarRule.style.padding, "0px 10px");
  assert.equal(narrowTitleRule.style.textAlign, "left");
  assert.equal(narrowStageRule.style.padding, "16px");
});

test("Photos Sass disables preview transitions for reduced motion", () => {
  // The per-file block was deduped into the single global rule in
  // base/globals.scss (loaded by the app entry, not by this file's
  // standalone Photos.scss compile). Assert the global rule covers it.
  const css = compile(
    `${projectRoot}src/styles/base/globals.scss`,
  ).css;
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(
    css,
    /\*, \*::before, \*::after\s*\{[\s\S]*?transition: none !important;/,
  );
});

for (const width of [600, 980]) {
test(`Photos pointer drag keeps the full ${width}px window inside a smaller desktop`, async () => {
  Object.defineProperty(browserWindow, "innerHeight", { configurable: true, value: 650 });
  Object.defineProperty(browserWindow, "innerWidth", {
    configurable: true,
    value: 812,
  });

  try {
    const { container, root } = createMountedRoot();
    await act(async () => {
      root.render(
        React.createElement(
          AppWindow,
          {
            win: { id: "photos", x: 120, y: 64, width, height: 350, zIndex: 101 },
            isActive: true,
            onClose: () => {},
            onMinimize: () => {},
            onFocus: () => {},
          },
          React.createElement(PhotosContent, {
            onClose: () => {},
            onMinimize: () => {},
            onMaximize: () => {},
            openApp: () => {},
          }),
        ),
      );
    });

    const appWindow = container.querySelector(".app-window");
    const titlebar = container.querySelector(".photos-window-header");

    await act(async () => {
      titlebar.dispatchEvent(pointerEvent("pointerdown", 140, 80));
      document.dispatchEvent(pointerEvent("pointermove", 220, 80));
    });
    assert.equal(appWindow.style.transform, width === 980 ? "translate3d(0px, 64px, 0)" : "translate3d(200px, 64px, 0)");

    await act(async () => {
      document.dispatchEvent(pointerEvent("pointermove", 2000, 80));
    });
    assert.equal(appWindow.style.transform, width === 980 ? "translate3d(0px, 64px, 0)" : "translate3d(212px, 64px, 0)");

    await act(async () => {
      document.dispatchEvent(pointerEvent("pointermove", -1000, 80));
    });
    assert.equal(appWindow.style.transform, "translate3d(0px, 64px, 0)");

    await act(async () => {
      document.dispatchEvent(pointerEvent("pointerup", -1000, 80));
    });
    assert.equal(appWindow.style.transform, "translate3d(0px, 64px, 0)");
  } finally {
    delete browserWindow.innerWidth;
    delete browserWindow.innerHeight;
  }
});
}

test("Photos selects a range from the last anchor and navigates the displayed photos", async () => {
  const { container, root } = createMountedRoot();
  await act(async () => root.render(React.createElement(PhotosLibrary, { library })));
  const cards = [...container.querySelectorAll(".photos-card")];
  const click = (index, options = {}) => act(async () => {
    cards[index].dispatchEvent(new browserWindow.MouseEvent("click", { bubbles: true, ...options }));
  });
  await click(0);
  await click(2, { metaKey: true });
  assert.equal(container.querySelectorAll(".photos-card--selected").length, 2);
  await click(5, { shiftKey: true });
  assert.deepEqual(cards.filter(card => card.getAttribute("aria-pressed") === "true").map(card => cards.indexOf(card)), [2, 3, 4, 5]);
  await act(async () => cards[2].dispatchEvent(new browserWindow.MouseEvent("dblclick", { bubbles: true })));
  const press = key => act(async () => {
    container.querySelector(".photos-detail").dispatchEvent(new browserWindow.KeyboardEvent("keydown", { key, bubbles: true }));
  });
  await press("ArrowRight");
  assert.equal(container.querySelector(".photos-detail img").src, cards[3].querySelector("img").src);
  await press("Escape");
  assert.equal(document.activeElement, cards[3]);
  assert.equal(cards[3].getAttribute("aria-pressed"), "true");
  await unmountRendered({ container, root });
});

test("filmstrip selects the current photo and Escape stops the slideshow before returning to grid", async () => {
  const { container, root } = createMountedRoot();
  await act(async () => root.render(React.createElement(PhotosLibrary, { library })));
  const cards = container.querySelectorAll(".photos-card");
  await act(async () => cards[0].dispatchEvent(new browserWindow.MouseEvent("dblclick", { bubbles: true })));
  await act(async () => container.querySelector('[aria-label="More"]').click());
  await act(async () => [...container.querySelectorAll(".context-menu button")].find(item => item.textContent === "Show Thumbnails").click());
  const strip = container.querySelectorAll(".photos-filmstrip button");
  assert.equal(strip.length, cards.length);
  await act(async () => strip[1].click());
  assert.equal(container.querySelector(".photos-detail img").src, cards[1].querySelector("img").src);
  await act(async () => container.querySelector('[aria-label="Start slideshow"]').click());
  assert.ok(container.querySelector('[aria-label="Stop slideshow"]'));
  const escape = () => act(async () => container.querySelector(".photos-detail").dispatchEvent(
    new browserWindow.KeyboardEvent("keydown", { bubbles: true, key: "Escape" }),
  ));
  await escape();
  assert.ok(container.querySelector('[aria-label="Start slideshow"]'));
  await escape();
  assert.equal(document.activeElement, cards[1]);
  await unmountRendered({ container, root });
});
