const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");

async function verify(page) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  let state = "offline";
  const image = i => ({ id: "qa-" + i, name: "photo-" + i + ".jpg", mimeType: "image/jpeg" });
  const headers = { "Access-Control-Allow-Origin": "*" };
  await require("./drive-fixture.cjs")(page);
  await page.route("https://www.googleapis.com/drive/v3/files?*", route => {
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
  });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  await page.getByRole("button", { name: "Launch Photos app" }).click();
  const photos = page.locator(".photos-app");
  const button = name => photos.getByRole("button", { name, exact: true });
  const cards = photos.locator(".photos-card");
  const selected = () => photos.locator(".photos-card--selected").evaluateAll(els => els.map(el => el.dataset.photoId));
  const refresh = button("Refresh Drive albums");
  const retry = button("Retry");
  await retry.waitFor();
  state = "empty";
  await retry.click();
  await photos.getByText("No photos yet").waitFor();
  assert.equal(await cards.count(), 0);
  state = "ready";
  await refresh.click();
  await cards.nth(3).waitFor();
  assert.equal(await cards.count(), 4);
  await cards.first().click();
  await cards.nth(2).click({ modifiers: ["Shift"] });
  const range = await selected();
  assert.equal(range.length, 3);
  state = "offline";
  await refresh.click();
  await retry.waitFor();
  assert.deepEqual(await selected(), range);
  state = "ready";
  await retry.click();
  await photos.locator(".photos-drive-status").waitFor({ state: "detached" });
  assert.deepEqual(await selected(), range);
  assert.equal(await cards.count(), 4);
  await button("Show original aspect ratio").click();
  assert.equal(await cards.first().locator("img").evaluate(el => getComputedStyle(el).objectFit), "contain");
  await button("Larger thumbnails").click();
  assert.equal(await photos.getByLabel("Thumbnail size").inputValue(), "144");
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
  assert.equal(await page.evaluate(() => document.activeElement.dataset.photoId), range[1]);
  state = "empty";
  await refresh.click();
  await photos.getByText("No photos yet").waitFor();
  assert.equal(await photos.locator(".photos-status-bar span").innerText(), "0 photos");
  assert.deepEqual(errors, []);
  console.log("PASS offline, empty, paginated retry, selection, thumbnail ratio, keyboard, favorite and focus");
}

(async () => {
  const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
  try {
    await verify(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
  } finally {
    await browser.close();
  }
})();
