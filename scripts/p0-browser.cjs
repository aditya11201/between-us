// Run with Playwright available on NODE_PATH and Vite serving the local build.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

async function check(page) {
  const url = new URL(process.argv[2] || "http://127.0.0.1:4173/between-us/");
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("console", event => {
    if (["error", "warning"].includes(event.type())) failures.push(event.text().slice(0, 120));
  });
  page.on("response", response => {
    if (response.status() >= 400) failures.push(response.status() + " " + response.url().split("?")[0]);
  });
  page.on("requestfailed", request => {
    if (!request.failure().errorText.includes("ABORTED")) failures.push(request.failure().errorText);
  });
  page.on("request", request => {
    if (request.method() !== "GET") failures.push(request.method());
  });

  const find = selector => page.locator(selector);
  const active = find(".app-window--active");
  const key = name => page.keyboard.press(name);
  const click = selector => find(selector).first().click();
  const open = async name => {
    await click('[aria-label="Launch ' + name + ' app"]');
    await find('.app-window--active[data-window-id="' + name.toLowerCase() + '"] button').first().waitFor();
  };
  const menu = async (name, item) => {
    await click('.menuBar button[aria-label="' + name + '"]');
    await page.getByRole("menuitem", { name: item, exact: typeof item === "string" }).click();
  };
  const viewport = async width => {
    await page.setViewportSize({ width, height: 900 });
    await find(width < 900 ? ".mns-window" : ".desktop").waitFor();
  };
  const assertActive = async id => assert.equal(await active.getAttribute("data-window-id"), id);

  await require("./drive-fixture.cjs")(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  await find(".dock__item").first().waitFor();
  await open("Finder");
  await click(".finder-tab-add");
  assert.equal(await find(".finder-tab").count(), 2);
  await open("Notes");
  const notes = find(".notes-editor");
  assert.ok(await notes.evaluate(el => el === document.activeElement), "Notes editor receives initial focus");
  await notes.fill("draft");
  await open("Calculator");
  for (const digit of ["2", "3", "Backspace"]) await key(digit);
  const value = find(".calculator__value");
  assert.equal(await value.innerText(), "2");
  await open("Notes");
  const calcBox = await find('[data-window-id="calculator"]').boundingBox();
  assert.equal(calcBox.width, 232);
  assert.equal(calcBox.height, 410);
  await notes.press("End");
  await key("7");
  assert.equal(await notes.inputValue(), "draft7");
  assert.equal(await value.innerText(), "2");
  await menu("Window", "Minimize");
  await assertActive("calculator");
  await key("4");
  assert.equal(await value.innerText(), "24");
  await click('[aria-label="Minimize Calculator"]');
  await assertActive("finder");
  await open("Notes");
  await notes.press("End");
  await key("8");
  assert.equal(await notes.inputValue(), "draft78");
  await menu("File", "Close Window");
  await open("Notes");
  assert.equal(await notes.inputValue(), "draft78");
  console.log("PASS keyboard isolation, menu, next focus, Notes");

  await open("Music");
  await click('.music-player button[aria-label="Volume"]');
  await click('.music-player [aria-label="Mute"]');
  await click('.music-player [aria-label="Play"]');
  await page.waitForFunction(() => document.querySelector("audio:not([loop])").currentTime > 0);
  const time = () => find("audio:not([loop])").evaluate(audio => audio.currentTime);
  const start = await time();
  await click('[aria-label="Minimize Music"]');
  await open("Photos");
  const cards = find(".photos-card");
  await cards.first().click();
  await cards.nth(1).click({ modifiers: ["Meta"] });
  assert.equal(await find(".photos-card--selected").count(), 2);
  const openInPreview = async () => {
    await click('.photos-app [aria-label="More"]');
    await page.getByRole("menuitem", { name: "Open in Preview", exact: true }).click();
  };
  await cards.first().dblclick();
  await openInPreview();
  await find(".photos-preview").waitFor();
  const first = await active.getAttribute("data-window-id");
  const beforeZoom = await active.locator(".photos-preview__zoom-value").innerText();
  await key("=");
  assert.notEqual(await active.locator(".photos-preview__zoom-value").innerText(), beforeZoom);
  await click('.photos-preview [aria-label="Zoom in"]');
  const zoom = await active.locator(".photos-preview__zoom-value").innerText();
  await menu("Window", "Minimize");
  await assertActive("photos");
  await click('[aria-label="Back to grid"]');
  await cards.nth(1).dblclick();
  await openInPreview();
  await active.locator(".photos-preview").waitFor();
  assert.notEqual(await active.getAttribute("data-window-id"), first);
  await menu("Window", /Preview .*Minimized/);
  await assertActive(first);
  assert.equal(await active.locator(".photos-preview__zoom-value").innerText(), zoom);
  await menu("Window", "Close Window");
  assert.equal(await find(".photos-preview").count(), 1);
  await open("Photos");
  await click('[aria-label="Back to grid"]');
  await cards.first().click();
  await cards.nth(1).click({ modifiers: ["Meta"] });
  console.log("PASS independent Preview windows and Photos selection");

  await open("Safari");
  await click('.sf__toolbar-right [aria-label="New Tab"]');
  await find('[aria-label="Address"]').fill("games");
  await key("Enter");
  await page.getByRole("tab", { name: /Games/i }).waitFor();
  const tabs = await find(".sf [role=tab]").count();
  assert.ok(tabs > 1);
  await open("Mail");
  await click(".mail__compose-button");
  await find("#mail-compose-subject").fill("Test subject");
  await find("#mail-compose-message").fill("Test body");
  const count = await find(".app-window").count();
  for (const width of [1024, 810, 1440, 810, 1440]) await viewport(width);
  assert.equal(await find(".app-window").count(), count);
  assert.equal(await find("#mail-compose-message").inputValue(), "Test body");
  assert.equal(await find(".sf [role=tab]").count(), tabs);
  assert.equal(await find(".photos-card--selected").count(), 2);
  assert.equal(await notes.inputValue(), "draft78");
  await open("Music");
  assert.equal(await find("audio:not([loop])").count(), 1);
  assert.ok(await time() > start);
  await click('[aria-label="Pause"]');
  console.log("PASS audio, tabs, Mail, Notes and Photos across viewport changes");

  await open("Terminal");
  await find(".terminal-interactive-input").fill("help");
  await key("Enter");
  assert.match(await active.innerText(), /Available commands/);
  await page.route("https://api.github.com/repos/**/commits*", route => route.fulfill({
    json: [{ sha: "1234567", commit: { message: "Local test commit" } }],
  }));
  await find(".terminal-interactive-input").fill("git log");
  await key("Enter");
  await active.getByText(/Local test commit/).first().waitFor();
  await open("Calendar");
  await click(".calendar-create-btn");
  await find(".calendar-popup-input").fill("fixture");
  await key("Escape");
  assert.equal(await find(".calendar-event-popup").count(), 0);
  await menu("Apple", "System Settings…");
  await assertActive("settings");
  await find(".settings-sidebar input").first().fill("wallpaper");
  await active.getByText("Wallpaper", { exact: true }).first().click();
  assert.ok(await find(".settings-content img").count() > 0);
  await click(".menuBar__controlCenterBtn");
  const slider = page.getByRole("slider", { name: "Display brightness" });
  const brightness = await slider.getAttribute("aria-valuenow");
  await slider.press("ArrowRight");
  assert.notEqual(await slider.getAttribute("aria-valuenow"), brightness);
  await slider.press("ArrowLeft");
  await click('.cc-quick-action[title="Dark Mode"]');
  await find("html.light-theme").waitFor({ state: "attached" });
  await click('.cc-quick-action[title="Light Mode"]');
  await key("Escape");
  assert.equal(await find(".cc-panel").count(), 0);
  await menu("Apple", "About This Mac");
  await find("dialog[open]").waitFor();
  await key("Escape");
  await find("dialog[open]").waitFor({ state: "hidden" });
  console.log("PASS Terminal, Calendar, Settings, Control Center, theme, About");

  for (let i = 0; i < 5; i++) {
    await open("Finder");
    await click(".finder-traffic-light--minimize");
    await open("Finder");
    await click(".finder-traffic-light--maximize");
    await menu("Window", "Zoom");
    await click(".finder-traffic-light--close");
    assert.equal(await find(".finder").count(), 0);
  }
  await page.waitForFunction(() => document.getAnimations().every(a => !a.effect.target?.matches(".app-window")));
  assert.equal(await find(".app-window--active").count(), 1);
  assert.equal(await find("audio:not([loop])").count(), 1);
  assert.ok(await find(".app-window").evaluateAll(windows => windows.every(win => {
    const r = win.getBoundingClientRect();
    return r.left >= 0 && r.top >= 28 && r.right <= innerWidth && r.bottom <= innerHeight;
  })));
  console.log("PASS repeated minimize, restore, zoom, close and bounds");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open("Notes");
  await notes.focus();
  await click('.menuBar button[aria-label="Window"]');
  await key("ArrowDown");
  await key("Escape");
  assert.ok(await notes.evaluate(el => document.activeElement === el));
  assert.equal(await active.evaluate(el => getComputedStyle(el).transitionDuration), "0s");
  await page.mouse.click(1400, 650, { button: "right" });
  await find(".context-menu").waitFor();
  await key("ArrowDown");
  await key("Escape");
  assert.equal(await find(".context-menu").count(), 0);
  console.log("PASS reduced motion, context menu and focus restoration");
  assert.deepEqual(failures, []);
  console.log("PASS console, network and page errors");
}

(async () => {
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    page.setDefaultTimeout(15000);
    await check(page);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
