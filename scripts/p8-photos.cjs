// node scripts/p8-photos.cjs LOCAL_URL [webkit], with Playwright on NODE_PATH.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");

async function start(page, routes) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await require("./drive-fixture.cjs")(page);
  await routes(page);
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  page.setDefaultTimeout(8000);
  await page.getByRole("button", { name: "Launch Photos app" }).click();
  const photos = page.locator(".photos-app");
  const button = name => photos.getByRole("button", { name, exact: true });
  return {
    errors, photos, button,
    cards: photos.locator(".photos-card"),
    selected: () => photos.locator(".photos-card--selected").evaluateAll(els => els.map(el => el.dataset.photoId)),
    menu: async (opener, item) => {
      await button(opener).click();
      await page.locator("[role=menuitem], [role=menuitemradio], [role=menuitemcheckbox]").getByText(item, { exact: true }).click();
    },
    focused: () => page.evaluate(() => document.activeElement.dataset.photoId),
    title: () => photos.locator(".photos-title").innerText(),
    line: () => photos.locator(".photos-subtitle").innerText(),
  };
}

async function verifyDrive(page) {
  let state = "offline";
  const image = i => ({ id: "qa-" + i, name: "photo-" + i + ".jpg", mimeType: "image/jpeg" });
  const headers = { "Access-Control-Allow-Origin": "*" };
  const { errors, photos, button, cards, selected, menu, focused } = await start(page, page => page.route("https://www.googleapis.com/drive/v3/files?*", route => {
    assert.equal(route.request().method(), "GET");
    const params = new URL(route.request().url()).searchParams;
    if (params.get("q").includes("favorites.json") || state === "empty") {
      return route.fulfill({ headers, json: { files: [] } });
    }
    if (state === "offline") return route.abort();
    const json = params.has("pageToken")
      ? { files: [image(2), image(3), image(4)] }
      : { files: [image(1), image(2)], nextPageToken: "more" };
    return route.fulfill({ headers, json });
  }));
  const refresh = () => menu("More", "Refresh Drive Albums");
  const retry = button("Retry");
  await retry.waitFor();
  state = "empty";
  await retry.click();
  await photos.getByText("No photos yet").waitFor();
  assert.equal(await cards.count(), 0);
  state = "ready";
  await refresh();
  await cards.nth(3).waitFor();
  assert.equal(await cards.count(), 4);
  await cards.first().click();
  await cards.nth(2).click({ modifiers: ["Shift"] });
  const range = await selected();
  assert.equal(range.length, 3);
  state = "offline";
  await refresh();
  await retry.waitFor();
  assert.deepEqual(await selected(), range);
  state = "ready";
  await retry.click();
  await photos.locator(".photos-drive-status").waitFor({ state: "detached" });
  assert.deepEqual(await selected(), range);
  assert.equal(await cards.count(), 4);
  await cards.first().click();
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await selected(), [range[1]]);
  await page.keyboard.press("Space");
  const detail = photos.locator(".photos-detail");
  await detail.waitFor();
  await button("Favorite").click();
  assert.equal(await button("Favorite").getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "detached" });
  assert.equal(await focused(), range[1]);
  state = "empty";
  await refresh();
  await photos.getByText("No photos yet").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS offline, empty, paginated retry, selection, keyboard, favorite and focus");
}

async function verifyViews(page) {
  const { errors, photos, button, cards, selected, menu, title, line } = await start(page, require("./photos-fixture.cjs"));
  const card = number => photos.locator(`.photos-card[aria-label='sample-${String(number).padStart(2, "0")}.jpg']`);
  const row = name => photos.locator(`.photos-sidebar__item:has-text("${name}")`).first();
  const names = () => cards.evaluateAll(els => els.map(el => el.getAttribute("aria-label")));
  const size = locator => locator.evaluate(el => { const { width, height } = el.getBoundingClientRect(); return [width, height]; });
  const visible = locator => locator.evaluate(el => {
    const box = el.getBoundingClientRect(), frame = el.closest(".app-window").getBoundingClientRect();
    return box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1;
  });

  // One grid by date, opened at the newest photo.
  await card(59).waitFor();
  const all = await names();
  assert.deepEqual(all, [...all].sort());
  assert.equal(all.length, 60);
  assert.ok(await visible(card(59)));
  assert.equal(await photos.locator(".photos-count").innerText(), "60 Photos");
  // Photos on macOS puts thin spaces around the dash. The dates settle when the pictures have loaded and have their own size.
  await page.waitForFunction(() => document.querySelector(".photos-subtitle").textContent === "4 Sep\u2009–\u200921 Dec 2026")
    .catch(async () => assert.equal(await line(), "4 Sep\u2009–\u200921 Dec 2026"));
  await photos.locator(".photos-stage").hover();
  for (let i = 0; i < 30 && !(await visible(card(0))); i++) await page.mouse.wheel(0, -600);
  await page.waitForFunction(() => /^6 Jul 2024\u2009–/.test(document.querySelector(".photos-subtitle").textContent));
  console.log("PASS one grid by date, open at the end, dates of the rows on screen");

  // Fitted pictures or squares, and the zoom steps.
  await card(57).scrollIntoViewIfNeeded();
  await card(57).locator("img").evaluate(img => img.decode());
  const [wide, low] = await size(card(57).locator("img"));
  assert.ok(Math.abs(wide / low - 16 / 9) < 0.05, `fitted ${wide} x ${low}`);
  await button("Square thumbnails").click();
  const [side, same] = await size(card(57).locator("img"));
  assert.ok(Math.abs(side - same) < 1);
  await button("Square thumbnails").click();
  const widths = [];
  for (let i = 0; i < 6 && await button("Larger thumbnails").isEnabled(); i++) {
    await button("Larger thumbnails").click();
    widths.push((await size(cards.nth(1)))[0]);
  }
  assert.equal(widths.length, 2);
  for (let i = 0; i < 6 && await button("Smaller thumbnails").isEnabled(); i++) {
    await button("Smaller thumbnails").click();
    widths.push((await size(cards.nth(1)))[0]);
  }
  assert.equal(widths.length, 6);
  assert.deepEqual(widths.slice(1), [...widths.slice(1)].sort((a, b) => b - a));
  await button("Larger thumbnails").click();
  await button("Larger thumbnails").click();
  console.log("PASS square toggle and five sizes");

  // The selection drives the toolbar.
  assert.ok(await button("Rotate").isDisabled());
  await card(58).click();
  await card(56).click({ modifiers: ["ControlOrMeta"] });
  assert.equal((await selected()).length, 2);
  assert.match(await line(), /· 2 Photos Selected$/);
  await page.keyboard.press("Escape");
  assert.equal((await selected()).length, 0);
  await card(58).click();
  const before = await size(card(58).locator("img"));
  await button("Rotate").click();
  await page.waitForTimeout(400);
  const after = await size(card(58).locator("img"));
  assert.ok(before[0] > before[1] && after[1] > after[0], "rotated picture stands");
  for (let i = 0; i < 3; i++) await button("Rotate").click();
  await button("Info").click();
  await photos.getByText("sample-58.jpg").first().waitFor();
  await button("Info").click();
  await button("Favorite").click();
  await row("Favorites").click();
  assert.deepEqual(await names(), ["sample-58.jpg"]);
  assert.equal(await title(), "Favorites");
  assert.match(await line(), /^1 Photo · December 2026$/);
  await button("Back").click();
  assert.equal(await title(), "Library");
  assert.equal(await cards.count(), 60);
  console.log("PASS selection text, rotate, info, favorite and Back");

  // Filter and search.
  await menu("Filter", "Favorites");
  assert.equal(await cards.count(), 1);
  await menu("Filter", "All Items");
  assert.equal(await cards.count(), 60);
  await button("Search").click();
  const field = photos.getByRole("searchbox");
  await field.fill("garden");
  assert.equal(await title(), "Search");
  assert.equal(await cards.count(), 12);
  await field.fill("zzqx");
  await photos.getByText("No Results").waitFor();
  await button("Back").click();
  assert.equal(await cards.count(), 60);
  console.log("PASS filter and search over names and albums");

  // Years, months, and back into the grid at that month.
  await photos.locator(".photos-segment", { hasText: "Years" }).click();
  assert.deepEqual(await photos.locator(".photos-period__name").allInnerTexts(), ["2024", "2025", "2026"]);
  await photos.locator(".photos-period").nth(1).click();
  assert.equal(await photos.locator(".photos-month__title").count(), 8);
  const march = photos.locator(".photos-month__title", { hasText: "Mar 2025" });
  assert.ok(await visible(march));
  await photos.locator(".photos-period").nth(2).click();
  await card(11).waitFor();
  assert.ok(await visible(card(11)), "All Photos opens at the month");
  console.log("PASS years, months and the way back into the grid");

  // Collections, a page behind a heading, an album, and one photo.
  await row("Collections").click();
  await photos.locator(".photos-collection__title", { hasText: "Albums" }).click();
  assert.equal(await title(), "Albums");
  await photos.locator(".photos-cover", { hasText: "Sample Garden" }).click();
  assert.match(await line(), /^12 Photos · March 2025\u2009–\u2009February 2026$/);
  await card(18).dblclick();
  await photos.locator(".photos-detail__stage img").waitFor();
  assert.match(await line(), /^2 of 12$/);
  assert.equal(await photos.locator(".photos-filmstrip").isVisible().catch(() => false), false);
  await menu("More", "Show Thumbnails");
  assert.ok(await photos.locator(".photos-filmstrip").isVisible());
  await page.keyboard.press("ArrowRight");
  assert.match(await line(), /^3 of 12$/);
  await button("Back to grid").click();
  assert.deepEqual((await selected()).map(id => id.split("/")[1]), ["sample-19.jpg"]);
  await button("Back").click();
  assert.equal(await title(), "Albums");
  await button("Back").click();
  assert.equal(await title(), "Collections");
  console.log("PASS collections, album page, one photo with thumbnails, and Back through all of them");

  // Half a screen: nothing outside the window, and the grid, search and Back stay reachable.
  await row("Library").click();
  await page.getByRole("button", { name: "Window", exact: true }).click();
  await page.getByRole("menuitem", { name: "Tile Left", exact: true }).click();
  await page.waitForTimeout(450);
  const outside = await photos.evaluate(el => {
    const frame = el.getBoundingClientRect();
    return [...el.querySelectorAll(".photos-toolbar button, .photos-toolbar input")].filter(item => {
      const box = item.getBoundingClientRect();
      return box.width > 1 && getComputedStyle(item).visibility !== "hidden" && (box.left < frame.left - 1 || box.right > frame.right + 1);
    }).map(item => item.getAttribute("aria-label") ?? item.className);
  });
  assert.deepEqual(outside, []);
  await button("Search").click();
  await photos.getByRole("searchbox").fill("sample-1");
  assert.equal(await cards.count(), 10);
  await button("Back").click();
  assert.deepEqual(errors, []);
  console.log("PASS half screen window");
}

(async () => {
  const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
  const open = async () => (await browser.newContext({ viewport: { width: 1440, height: 940 }, locale: "en-US" })).newPage();
  try {
    await verifyDrive(await open());
    await verifyViews(await open());
  } finally {
    await browser.close();
  }
})();
