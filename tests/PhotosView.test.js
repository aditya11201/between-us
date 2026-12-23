import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { createServer } from "vite";
import { createDom } from "./testUtils/dom.js";
import { setupHarness, unmountMount } from "./testUtils/harness.js";

const { browserWindow, document, projectRoot } = setupHarness();
let vite, React, act, createRoot, PhotosLibrary, dom, mount;

const image = (number, album, time, more) => ({
  id: `${album}/${number}`, name: `sample-0${number}.jpg`, url: `/sample-0${number}.jpg`, mediaType: "image",
  sectionId: album.toLowerCase(), sectionLabel: album, capturedAt: time, takenAt: time, uploadedAt: "2026-12-21T12:00:00.000Z", ...more,
});
const garden = [image(1, "Garden", "2025:03:14 09:00:00"), image(2, "Garden", "2025:08:21 10:00:00"), image(3, "Garden", "2026:02:09 11:00:00")];
const coast = [
  image(4, "Coast", "2026:12:19 09:00:00"), image(5, "Coast", "2026:12:20 15:18:00", { name: "sample-05.png" }),
  image(6, "Coast", null, { name: "sample-06.mp4", mediaType: "video", uploadedAt: null }),
];
const catalog = [...coast, ...garden];
const sections = [{ id: "coast", label: "Coast", photos: coast }, { id: "garden", label: "Garden", photos: garden }];

before(async () => {
  vite = await createServer({ configFile: `${projectRoot}vite.config.js`, server: { hmr: false, middlewareMode: true, ws: false }, appType: "custom" });
  ({ default: React, act } = await import("react"));
  ({ createRoot } = await import("react-dom/client"));
  ({ PhotosLibrary } = await vite.ssrLoadModule("/src/features/photos/PhotosContent.jsx"));
  dom = createDom(act, browserWindow, document);
});

after(async () => {
  await vite.close();
  browserWindow.close();
});

afterEach(async () => {
  await unmountMount(act, mount);
  document.body.replaceChildren();
});

const find = selector => mount.container.querySelector(selector);
const all = selector => [...mount.container.querySelectorAll(selector)];
const texts = selector => all(selector).map(node => node.textContent);
const button = label => find(`.photos-main button[aria-label="${label}"], .photos-window-header button[aria-label="${label}"]`);
const press = label => dom.click(button(label));
const names = () => all(".photos-card").map(card => card.getAttribute("aria-label"));
const card = name => find(`.photos-card[aria-label^="${name}"]`);
const selected = () => all('.photos-card[aria-pressed="true"]').map(node => node.getAttribute("aria-label"));
const title = () => find(".photos-title").textContent;
const subtitle = () => find(".photos-subtitle").textContent.replaceAll("\u2009", " ");
const click = (node, init) => act(async () => { dom.dispatch(node, "click", init); });
const key = (node, name, init) => act(async () => { dom.dispatch(node, "keydown", { key: name, ...init }); });
const sidebar = label => dom.click(all(".photos-sidebar__item, .photos-sidebar__group-title").find(node => node.textContent === label));
const search = text => dom.fill(find(".photos-search input"), text);

async function choose(label, item) {
  await press(label);
  const entry = all(".context-menu button").find(node => node.textContent === item);
  assert.ok(entry, `${label} has ${item}`);
  assert.equal(entry.disabled, false, item);
  await dom.click(entry);
}

async function render(more = {}, props = {}) {
  function Host() {
    const [favoriteIds, setFavoriteIds] = React.useState(() => new Set());
    const library = {
      catalog, sections, status: "ready", refresh() {}, favoriteIds,
      toggleFavorite: id => setFavoriteIds(current => current.symmetricDifference(new Set([id]))), ...more,
    };
    return React.createElement(PhotosLibrary, { library: React.useMemo(() => library, [favoriteIds]), ...props });
  }
  const container = document.createElement("div");
  document.body.append(container);
  mount = { container, root: createRoot(container) };
  await act(async () => mount.root.render(React.createElement(Host)));
}

test("All Photos has every photo once, oldest first, and fills the last row", async () => {
  await render();
  assert.equal(title(), "Library");
  assert.deepEqual(names(), ["sample-06.mp4", "sample-01.jpg", "sample-02.jpg", "sample-03.jpg", "sample-04.jpg", "sample-05.png"]);
  assert.equal(subtitle(), "14 Mar 2025 – 20 Dec 2026");
  assert.equal(find(".photos-count").textContent, "5 Photos, 1 Video");
  assert.equal(find(".photos-grid").style.getPropertyValue("--start"), "5");
});

test("an album opens at its first photo, and Back returns to the view before with its scroll position", async () => {
  await render();
  await sidebar("Collections");
  find(".photos-stage").scrollTop = 120;
  await dom.click(all(".photos-cover").find(node => node.textContent === "Garden"));
  assert.equal(title(), "Garden");
  assert.equal(subtitle(), "3 Photos · March 2025 – February 2026");
  assert.deepEqual(names(), ["sample-01.jpg", "sample-02.jpg", "sample-03.jpg"]);
  assert.equal(find(".photos-grid").style.getPropertyValue("--start"), "1");
  assert.equal(find(".photos-stage").scrollTop, 0);
  assert.equal(find(".photos-sidebar__item--selected").textContent, "Garden");
  await sidebar("Screenshots");
  assert.equal(subtitle(), "No Items");
  assert.equal(button("Square thumbnails").disabled, true);
  await press("Back");
  assert.equal(title(), "Garden");
  await press("Back");
  assert.equal(title(), "Collections");
  assert.equal(find(".photos-stage").scrollTop, 120);
  assert.equal(button("Back"), null);
});

test("the second line and a status name the selection, and empty space or Escape clears it", async () => {
  await render();
  await click(card("sample-01"));
  assert.deepEqual(selected(), ["sample-01.jpg"]);
  assert.equal(find(".photos-visually-hidden").textContent, "1 Photo Selected");
  await click(card("sample-02"), { metaKey: true });
  assert.equal(all(".photos-card--selected").length, 2);
  assert.equal(subtitle(), "14 Mar 2025 – 20 Dec 2026 · 2 Photos Selected");
  assert.equal(find(".photos-visually-hidden").getAttribute("role"), "status");
  assert.equal(find(".photos-visually-hidden").textContent, "2 Photos Selected");
  await click(find(".photos-grid"));
  assert.deepEqual(selected(), []);
  assert.equal(subtitle(), "14 Mar 2025 – 20 Dec 2026");

  await click(card("sample-03"));
  await key(card("sample-03"), "ArrowRight");
  assert.deepEqual(selected(), ["sample-04.jpg"]);
  assert.equal(document.activeElement, card("sample-04"));
  await key(card("sample-04"), "ArrowRight", { shiftKey: true });
  assert.deepEqual(selected(), ["sample-04.jpg", "sample-05.png"]);
  await key(card("sample-05"), "Escape");
  assert.deepEqual(selected(), []);
  assert.ok(button("Hide Sidebar"));
});

test("a selection does not render the other cards again", async () => {
  const watched = garden[2];
  const { name } = watched;
  let reads = 0;
  await render();
  Object.defineProperty(watched, "name", { configurable: true, get() { reads += 1; return name; } });
  try {
    await click(card("sample-01"));
    await click(card("sample-02"), { metaKey: true });
    assert.equal(reads, 0);
    await click(card("sample-03"));
    assert.ok(reads > 0);
  } finally {
    Object.defineProperty(watched, "name", { configurable: true, enumerable: true, writable: true, value: name });
  }
});

test("thumbnails are fitted until Square thumbnails is on, and have five sizes", async () => {
  await render();
  const grid = () => find(".photos-grid");
  assert.equal(button("Square thumbnails").getAttribute("aria-pressed"), "false");
  assert.equal(grid().hasAttribute("data-square"), false);
  await press("Square thumbnails");
  assert.equal(button("Square thumbnails").getAttribute("aria-pressed"), "true");
  assert.equal(grid().hasAttribute("data-square"), true);

  const columns = () => grid().style.getPropertyValue("--columns");
  assert.equal(columns(), "5");
  const seen = [];
  while (!button("Smaller thumbnails").disabled) { await press("Smaller thumbnails"); seen.push(columns()); }
  while (!button("Larger thumbnails").disabled) { await press("Larger thumbnails"); seen.push(columns()); }
  assert.deepEqual(seen, ["7", "9", "7", "5", "3", "1"]);
});

test("the filter menu shows favourites, kinds and the formats that exist", async () => {
  await render();
  await press("Filter");
  assert.deepEqual(texts(".context-menu button"), ["All Items", "Favorites", "Photos", "Videos", "JPG", "MP4", "PNG"]);
  assert.deepEqual(texts('.context-menu [aria-checked="true"]'), ["All Items"]);
  await press("Filter");
  assert.equal(find(".context-menu"), null);
  await choose("Filter", "PNG");
  assert.deepEqual(names(), ["sample-05.png"]);
  assert.equal(find(".photos-count").textContent, "1 Photo");
  assert.equal(button("Filter").hasAttribute("data-on"), true);
  await choose("Filter", "Videos");
  assert.deepEqual(names(), ["sample-06.mp4"]);
  await choose("Filter", "Favorites");
  assert.equal(find(".photos-empty-state h2").textContent, "No Results");
  assert.equal(find(".photos-empty-state__subtitle").textContent, "Try another search or filter.");
  await choose("Filter", "All Items");
  assert.equal(names().length, 6);
  assert.equal(button("Filter").hasAttribute("data-on"), false);
});

test("Info follows the selection and closes in three ways", async () => {
  await render();
  const info = () => find(".photos-info");
  await press("Info");
  assert.equal(button("Info").getAttribute("aria-pressed"), "true");
  assert.match(info().textContent, /^Info.*No Selection$/);
  await click(card("sample-05"));
  assert.equal(find(".photos-info__name").textContent, "sample-05.png");
  assert.deepEqual(texts(".photos-info dd"), ["20 December 2026 at 15:18", "PNG Image", "Coast"]);
  const picture = card("sample-05").querySelector("img");
  Object.defineProperties(picture, { naturalWidth: { value: 1200 }, naturalHeight: { value: 1600 } });
  await act(async () => picture.dispatchEvent(new browserWindow.Event("load")));
  await click(card("sample-04"), { metaKey: true });
  assert.match(info().textContent, /2 Photos Selected$/);
  await click(card("sample-05"));
  assert.equal(texts(".photos-info dd")[2], "1200 × 1600");

  await press("Close Info");
  assert.equal(info(), null);
  await press("Info");
  await key(card("sample-05"), "Escape");
  assert.equal(info(), null);
  assert.deepEqual(selected(), ["sample-05.png"]);
  await press("Info");
  await press("Info");
  assert.equal(info(), null);
});

test("Rotate turns the chosen photos to the left in the grid, the covers and the single photo", async () => {
  await render();
  for (const label of ["Share", "Favorite", "Rotate"]) assert.equal(button(label).disabled, true, label);
  await click(card("sample-06"));
  assert.equal(button("Rotate").disabled, true, "a video does not turn");
  await click(card("sample-03"));
  await press("Rotate");
  assert.equal(card("sample-03").querySelector("img").style.rotate, "-90deg");
  assert.equal(card("sample-03").querySelector("img").hasAttribute("data-turned"), true);
  assert.ok(!card("sample-04").querySelector("img").style.rotate);
  const cover = all(".photos-sidebar__item").find(node => node.textContent === "Garden").querySelector("img");
  assert.equal(cover.style.rotate, "-90deg");
  await dom.doubleClick(card("sample-03"));
  assert.match(find(".photos-detail img").style.transform, /^rotate\(-90deg\)/);
  for (let i = 0; i < 3; i++) await press("Rotate");
  assert.match(find(".photos-detail img").style.transform, /^rotate\(0deg\)/);
});

test("the heart on a photo and Favorite in the toolbar change the favourites", async () => {
  await render();
  await dom.click(find('[aria-label="Like sample-01.jpg"]'));
  assert.ok(find('[aria-label="Unlike sample-01.jpg"]').classList.contains("photos-card__favorite--active"));
  assert.deepEqual(selected(), []);
  await click(card("sample-01"));
  assert.equal(button("Favorite").getAttribute("aria-pressed"), "true");
  await click(card("sample-02"), { metaKey: true });
  assert.equal(button("Favorite").getAttribute("aria-pressed"), "false");
  await press("Favorite");
  assert.equal(all(".photos-card__favorite--active").length, 2);
  await sidebar("Favorites");
  assert.deepEqual(names(), ["sample-01.jpg", "sample-02.jpg"]);
  await dom.click(find('[aria-label="Unlike sample-01.jpg"]'));
  assert.deepEqual(names(), ["sample-02.jpg"]);
});

test("Collections opens its pages and closes its sections", async () => {
  await render();
  await sidebar("Collections");
  assert.deepEqual(texts(".photos-collection__title"), ["Pinned", "Albums", "Recent Days", "Media Types"]);
  const section = index => all(".photos-collection")[index];
  const covers = index => [...section(index).querySelectorAll(".photos-cover__name")].map(node => node.textContent);
  assert.deepEqual(covers(1), ["Coast", "Garden"]);
  assert.equal(covers(2).length, 5);
  assert.equal(covers(2).at(-1), "14 Mar 2025");
  assert.deepEqual(covers(3), ["Videos", "Photos"]);
  await press("Close Albums");
  assert.deepEqual(covers(1), []);
  assert.equal(button("Open Albums").getAttribute("aria-expanded"), "false");
  await press("Open Albums");

  await dom.click(section(1).querySelector(".photos-collection__title"));
  assert.deepEqual([title(), subtitle(), all(".photos-cover").length], ["Albums", "2 Albums", 2]);
  await press("Back");
  await dom.click(section(2).querySelector(".photos-collection__title"));
  assert.deepEqual([title(), subtitle()], ["Days", "5 Items"]);
  await dom.click(all(".photos-cover").at(-1));
  assert.deepEqual([title(), subtitle(), names().join()], ["14 Mar 2025", "1 Photo · March 2025", "sample-01.jpg"]);
  await press("Back");
  assert.equal(title(), "Days");
  await sidebar("Utilities");
  assert.deepEqual([title(), subtitle()], ["Utilities", "No Items"]);
  await sidebar("People & Pets");
  assert.equal(find(".photos-people-card h2").textContent, "No People");
});

test("the groups of the sidebar open and close, and Albums can refresh Drive", async () => {
  let refreshed = 0;
  await render({ refresh: () => { refreshed += 1; } });
  const rows = () => texts(".photos-sidebar__item");
  const inSidebar = label => find(`.photos-sidebar button[aria-label="${label}"]`);
  assert.deepEqual(rows().slice(-3), ["All Albums", "Coast", "Garden"]);
  assert.equal(all(".photos-sidebar__cover img").length, 2);
  await dom.click(inSidebar("Close Albums"));
  assert.equal(rows().includes("Garden"), false);
  await dom.click(inSidebar("Open Sharing"));
  assert.deepEqual(rows().slice(-4), ["Shared Albums", "Family", "Trip to Bali", "Activity"]);
  assert.equal(inSidebar("Close Pinned"), null);
  await dom.click(inSidebar("Album options"));
  await dom.click(all(".context-menu button").find(node => node.textContent === "Refresh Drive Albums"));
  assert.equal(refreshed, 1);
});

test("a year opens Months, a month opens All Photos, and undated photos come first", async () => {
  await render();
  await dom.click(all(".photos-segment")[0]);
  assert.deepEqual(texts(".photos-period__name"), ["Undated", "2025", "2026"]);
  await dom.click(all(".photos-period")[1]);
  assert.equal(all(".photos-segment")[1].getAttribute("aria-pressed"), "true");
  assert.deepEqual(texts(".photos-month__title"), ["Undated", "Mar 2025", "Aug 2025", "Feb 2026", "Dec 2026"]);
  assert.deepEqual(texts(".photos-period__name"), ["14", "21", "9", "19"]);
  await dom.click(all(".photos-period")[4]);
  assert.equal(all(".photos-segment")[2].getAttribute("aria-pressed"), "true");
  assert.equal(names().length, 6);
});

test("search looks at all photos and album names, and Back or Escape clears it", async () => {
  await render();
  assert.equal(find(".photos-search"), null);
  await press("Search");
  assert.equal(document.activeElement, find(".photos-search input"));
  await search("garden");
  assert.deepEqual([title(), subtitle(), names().length], ["Search", "Results for: garden", 3]);
  assert.equal(document.activeElement, find(".photos-search input"));
  await search("sample-05");
  assert.deepEqual(names(), ["sample-05.png"]);
  await search("zzqx");
  assert.equal(find(".photos-empty-state h2").textContent, "No Results");
  await key(find(".photos-search input"), "Escape");
  assert.equal(title(), "Library");
  assert.equal(find(".photos-search"), null);
  assert.equal(document.activeElement, button("Search"));

  await sidebar("Garden");
  await search("sample-04");
  assert.deepEqual(names(), ["sample-04.jpg"]);
  await press("Back");
  assert.equal(title(), "Garden");
  assert.equal(find(".photos-search input").value, "");
});

test("one photo shows its date and place, steps, and keeps thumbnails off until asked", async () => {
  const opened = [];
  await render({}, { openApp: (...call) => opened.push(call) });
  await dom.doubleClick(card("sample-05"));
  assert.equal(all(".photos-title").length, 1);
  assert.equal(title(), "20 December 2026 at 15:18");
  assert.equal(subtitle(), "6 of 6");
  assert.equal(button("Next photo").disabled, true);
  assert.equal(find(".photos-filmstrip"), null);
  await choose("More", "Show Thumbnails");
  assert.equal(all(".photos-filmstrip button").length, 6);
  await choose("More", "Open in Preview");
  assert.equal(opened[0][0], "preview:Coast/5");
  assert.equal(opened[0][2].gallery.length, 6);
  await press("Previous photo");
  assert.equal(subtitle(), "5 of 6");
  assert.equal(document.activeElement, find(".photos-detail"));
  await press("Zoom in");
  assert.equal(find(".photos-detail-zoom").value, "1.5");
  await press("Back to grid");
  assert.equal(title(), "Library");
  assert.equal(document.activeElement, card("sample-04"));

  await dom.doubleClick(card("sample-06"));
  assert.equal(title(), "sample-06.mp4");
  assert.ok(find(".photos-detail video"));
  assert.equal(button("Zoom in").disabled, true);
});

test("the slideshow starts from the menu at the chosen photo", async () => {
  await render();
  await press("More");
  assert.deepEqual(all(".context-menu button").map(node => [node.textContent, node.disabled]),
    [["Start Slideshow", false], ["Open in Preview", true], ["Refresh Drive Albums", false]]);
  await press("More");
  await click(card("sample-02"));
  await choose("More", "Start Slideshow");
  assert.equal(subtitle(), "3 of 6");
  assert.ok(button("Stop slideshow"));
  await key(find(".photos-detail"), "Escape");
  assert.ok(button("Start slideshow"));
  assert.ok(find(".photos-detail"));
});

test("loading and errors keep the saved photos and offer Retry", async () => {
  let retries = 0;
  await render({ status: "error", refresh: () => { retries += 1; } });
  assert.match(find(".photos-drive-status").textContent, /Drive unavailable\. Showing saved results\./);
  assert.equal(names().length, 6);
  await dom.click(find(".photos-drive-status button"));
  assert.equal(retries, 1);
  await unmountMount(act, mount);

  await render({ catalog: [], sections: [], status: "loading" });
  assert.equal(find(".photos-empty-state h2").textContent, "Loading photos…");
  assert.equal(subtitle(), "No Items");
  await unmountMount(act, mount);

  await render({ catalog: [], sections: [], status: "error", refresh: () => { retries += 1; } });
  assert.equal(find(".photos-empty-state h2").textContent, "Drive unavailable");
  await dom.click(find(".photos-empty-state button"));
  assert.equal(retries, 2);
});

test("a folder that is gone after a refresh leads back to the library", async () => {
  await render();
  await sidebar("Garden");
  const library = { catalog: coast, sections: [sections[0]], status: "ready", refresh() {}, favoriteIds: new Set(), toggleFavorite() {} };
  const { root, container } = mount;
  mount = { container, root };
  await act(async () => root.render(React.createElement(PhotosLibrary, { library })));
  assert.equal(title(), "Library");
});
