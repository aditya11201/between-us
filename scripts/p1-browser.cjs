// Run against a local production preview with Playwright on NODE_PATH.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

async function verify(page) {
  const url = new URL(process.argv[2] || "http://127.0.0.1:4173/between-us/");
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", e => {
    if (["error", "warning"].includes(e.type())) errors.push(e.text().slice(0, 100));
  });
  page.on("response", r => {
    if (r.status() >= 400) errors.push(r.status());
  });
  const find = selector => page.locator(selector);
  const click = selector => find(selector).first().click();
  const launch = name => click('[aria-label="Launch ' + name + ' app"]');
  const active = find(".app-window--active");
  const button = name => active.getByRole("button", { name, exact: true }).click();
  const press = key => page.keyboard.press(key);
  const menu = name => page.getByRole("menuitem", { name, exact: true }).click();
  const panel = name => find(".settings-sidebar").getByText(name, { exact: true }).click();
  const screenshot = async (name, selector) => {
    if (process.env.P1_SHOTS) await find(selector).screenshot({ path: process.env.P1_SHOTS + "/" + name + ".png" });
  };
  await require("./drive-fixture.cjs")(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  await launch("Finder");
  const folder = () => find(".finder-toolbar-title").innerText();
  assert.equal(await folder(), "Recents");
  await find(".finder-sidebar-item").filter({ hasText: "Applications" }).click();
  await button("Back");
  assert.equal(await folder(), "Recents");
  await button("Forward");
  assert.equal(await folder(), "Applications");
  await click(".finder-tab-add");
  await click('.menuBar [aria-label="Go"]');
  await menu("Downloads");
  await find(".finder-toolbar-title").filter({hasText:"Downloads"}).waitFor();
  assert.equal(await folder(), "Downloads");
  await click(".finder-tab");
  await button("Back");
  assert.equal(await folder(), "Recents");
  await find(".finder-tab").nth(1).click();
  assert.equal(await folder(), "Downloads");
  await button("Back");
  await screenshot("finder", ".finder-toolbar");
  console.log("PASS independent Finder tab history and Go");

  const box = () => active.boundingBox();
  const initial = await box();
  for (const [edge, dx, dy] of [["w",-21,0],["n",0,-12],["s",0,25],["e",32,0]]) {
    const handle = await find(".edge-" + edge).boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2 + dx, handle.y + handle.height / 2 + dy, { steps: 3 });
    await page.mouse.up();
  }
  const resized = await box();
  assert.equal(resized.width, initial.width + 53);
  assert.equal(resized.height, initial.height + 37);
  const green = find(".finder-traffic-light--maximize");
  for (const [label, x, width] of [["Tile Left",0,720],["Tile Right",720,720],["Fill Desktop",0,1440]]) {
    await green.click({button:"right"});
    await menu(label);
    assert.equal((await box()).x, x);
    assert.equal((await box()).width, width);
  }
  await green.click();
  assert.deepEqual(await box(), resized);
  await green.click();
  await green.click();
  assert.deepEqual(await box(), resized);
  console.log("PASS four resize edges, tiling, fill and zoom restore");

  await launch("Safari");
  await click('.sf__toolbar-right [aria-label="New Tab"]');
  await find('[aria-label="Address"]').fill("games");
  await press("Enter");
  await page.getByRole("tab", { name: /Games/i }).waitFor();
  await button("Bookmark");
  await button("Tab Overview");
  await screenshot("overview", ".sf-overview");
  await click(".sf-overview > button");
  await find(".sf__bookmark-btn").filter({hasText:/Games/i}).click();
  assert.equal(await find('[aria-label=Bookmark]').getAttribute("aria-pressed"), "true");
  await button("Bookmark");
  assert.ok(await find('.sf [aria-label=Share]').isDisabled());
  const sample = "https://aditya11201.github.io/unsent/";
  await page.route(sample, route => route.fulfill({ contentType: "text/html", body: "<p>Sample</p>" }));
  await find('[aria-label="Address"]').fill(sample);
  await press("Enter");
  await button("Share");
  assert.ok(await find('.sf-share__panel').isVisible());
  await press("Escape");
  assert.equal(await find('.sf :focus').getAttribute("aria-label"), "Share");
  await button("Back");
  assert.ok(await find('.sf [aria-label=Share]').isDisabled());
  console.log("PASS Safari overview, local bookmarks, Share eligibility and focus");

  await page.mouse.click(1360, 620, {button:"right"});
  await menu("Change Wallpaper...");
  await click(".wallpaper-card");
  const background = () => find(".desktop").evaluate(el => el.style.backgroundImage);
  const custom = await background();
  await panel("Appearance");
  await button("Light");
  await find("html.light-theme").waitFor({state:"attached"});
  assert.equal(await background(), custom);
  await button("Back");
  await find(".wallpaper-card.selected").waitFor();
  await button("Forward");
  await screenshot("appearance", ".settings-content");
  await panel("Displays");
  const slider = find('.settings-content [aria-label="Display brightness"]');
  await slider.press("Home");
  await slider.press("End");
  await click(".menuBar__controlCenterBtn");
  const shared = find('.cc-panel [aria-label="Display brightness"]');
  assert.equal(await shared.getAttribute("aria-valuenow"), "100");
  await shared.press("ArrowLeft");
  assert.equal(await shared.getAttribute("aria-valuenow"), await slider.inputValue());
  await press("Escape");
  await panel("Desktop & Dock");
  await find('[aria-label="Dock size"]').press("End");
  await screenshot("preferences", ".settings-content");
  const dock = find(".dock-container");
  const hide = find('.settings-content input[aria-label^="Automatically hide"]');
  await hide.press("Space");
  await page.mouse.move(950, 290);
  await page.waitForFunction(() => document.querySelector(".dock-container").getBoundingClientRect().top >= innerHeight - 5);
  await page.mouse.move(750, 899);
  await page.waitForFunction(() => document.querySelector(".dock-container").getBoundingClientRect().bottom <= innerHeight);
  await screenshot("dock", ".dock-container");
  assert.ok((await dock.boundingBox()).height > 68);
  await hide.press("Space");
  await click(".menuBar__controlCenterBtn");
  await click('.cc-panel [title="Calculator"]');
  await find(".calculator").waitFor();
  console.log("PASS Settings history, wallpaper, theme, shared brightness, Dock size, auto-hide and Control Center");
  const choose = async (name, action) => {
    await click('.menuBar [aria-label="' + name + '"]');
    await menu(action);
  };
  await launch("Music");
  await find(".music").waitFor();
  await choose("Song", "Songs");
  assert.equal(await find(".music-table tbody tr:not([aria-disabled=true])").count(), 6);
  await launch("Mail");
  await find(".mail").waitFor();
  await choose("Message", "New Message");
  await find("#mail-compose-message").fill("local test");
  await launch("Settings");
  await choose("View", "Wallpaper");
  await find(".wallpaper-card.selected").waitFor();
  await launch("Safari");
  const tabs = await find(".sf__tab").count();
  await choose("File", "New Tab");
  assert.equal(await find(".sf__tab").count(), tabs + 1);
  console.log("PASS Music, Mail, Settings and Safari menu actions");

  await launch("Photos");
  for (const i of [0, 1]) {
    await find(".photos-card").nth(i).click({button:"right"});
    await menu("Open in Preview");
    await active.locator(".photos-preview").waitFor();
    await choose("Window", "Minimize");
  }
  const preview = find('[aria-label="Launch Preview app"]');
  await preview.click({button:"right"});
  const entries = find(".context-menu [role=menuitem]");
  assert.equal(await entries.count(), 2);
  await entries.first().click();
  const first = await active.getAttribute("data-window-id");
  await preview.click({button:"right"});
  await entries.last().click();
  assert.notEqual(await active.getAttribute("data-window-id"), first);
  assert.equal(await find(".photos-preview").count(), 2);
  console.log("PASS Dock window list and independent Preview restore");
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}, reducedMotion:"reduce", colorScheme:"dark"});
    page.setDefaultTimeout(20000);
    await verify(page);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
