// node scripts/p8-preview.cjs LOCAL_URL [webkit], with Playwright on NODE_PATH.
// P8_SHOTS=dir saves screenshots.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const shots = process.env.P8_SHOTS;

// Numbered cells make the anchor readable in a screenshot.
const grid = (() => {
  const cells = [];
  for (let y = 0, n = 1; y < 900; y += 100) {
    for (let x = 0; x < 1300; x += 100, n++) {
      cells.push(`<rect x="${x}" y="${y}" width="100" height="100" fill="hsl(210 45% ${(x + y) % 200 ? 72 : 84}%)" stroke="#333"/><text x="${x + 50}" y="${y + 60}" font-size="32" text-anchor="middle">${n}</text>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="900">${cells.join("")}</svg>`;
})();

// Reads what is on screen, so a check does not depend on how the component stores its state.
const read = (img, point) => img.evaluate((el, point) => {
  const box = el.getBoundingClientRect();
  const stage = el.parentElement.getBoundingClientRect();
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const matrix = new DOMMatrix(getComputedStyle(el).transform);
  const scale = Math.hypot(matrix.a, matrix.b);
  const turned = Math.abs(matrix.b) > Math.abs(matrix.a);
  const drawn = Math.min(el.clientWidth / el.naturalWidth, el.clientHeight / el.naturalHeight) * scale;
  const size = [el.naturalWidth * drawn, el.naturalHeight * drawn];
  if (turned) size.reverse();
  const offset = { x: centre.x - stage.x - stage.width / 2, y: centre.y - stage.y - stage.height / 2 };
  const under = matrix.inverse().transformPoint(new DOMPoint(point.x - centre.x, point.y - centre.y));
  return {
    scale, offset, under: { x: under.x, y: under.y },
    limit: { x: Math.max(0, size[0] - stage.width) / 2, y: Math.max(0, size[1] - stage.height) / 2 },
    style: el.style.transform + " " + el.style.translate,
  };
}, point);

const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} instead of ${expected}`);
const inside = (state, message) => {
  for (const axis of ["x", "y"]) {
    assert.ok(Math.abs(state.offset[axis]) <= state.limit[axis] + 0.6, `${message} ${axis}: ${JSON.stringify(state)}`);
  }
};
// Distance on screen between the pointer and the image point that started under it.
const drift = (before, after) =>
  Math.hypot(after.under.x - before.under.x, after.under.y - before.under.y) * after.scale;

async function pinch(img, point, factor) {
  await img.evaluate((el, { point, factor }) => {
    const send = (type, scale) => el.dispatchEvent(Object.assign(
      new Event(type, { bubbles: true, cancelable: true }), { scale, clientX: point.x, clientY: point.y }));
    send("gesturestart", 1);
    for (let i = 1; i <= 20; i++) send("gesturechange", factor ** (i / 20));
    send("gestureend", factor);
  }, { point, factor });
}

async function verify(page, engine) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await require("./drive-fixture.cjs")(page);
  await page.route("https://lh3.googleusercontent.com/d/qa-*", route =>
    route.fulfill({ contentType: "image/svg+xml", body: grid }));
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  page.setDefaultTimeout(10000);

  const active = page.locator(".app-window--active");
  const tool = name => active.getByRole("button", { name, exact: true });
  const shot = async name => shots && page.screenshot({ path: `${shots}/${engine}-${name}.png` });
  const zoomText = win => win.locator(".photos-preview__zoom-value").innerText();
  // The easing takes 180 ms, but on a busy machine it can end much later. Opening a window also moves the image.
  const settled = async () => {
    await page.waitForTimeout(260);
    await page.waitForFunction(() => [...document.querySelectorAll(".app-window")]
      .every(win => win.getAnimations({ subtree: true }).every(animation => animation.playState !== "running")));
  };

  await page.getByRole("button", { name: "Launch Photos app" }).click();
  const cards = page.locator(".photos-card");
  await cards.first().dblclick();

  // Photos draws its detail view with the same component.
  const detail = page.locator(".photos-detail__stage img");
  await detail.waitFor();
  await page.waitForTimeout(300);
  const detailBox = await detail.boundingBox();
  const detailPoint = { x: detailBox.x + detailBox.width * 0.6, y: detailBox.y + detailBox.height * 0.45 };
  const detailBefore = await read(detail, detailPoint);
  await pinch(detail, detailPoint, 2.5);
  const detailAfter = await read(detail, detailPoint);
  assert.ok(detailAfter.scale > 2);
  assert.ok(drift(detailBefore, detailAfter) < 1.5, `Photos detail drift ${drift(detailBefore, detailAfter)}`);
  await tool("Start slideshow").click();
  await pinch(detail, detailPoint, 2);
  assert.equal((await read(detail, detailPoint)).scale, 1);
  await tool("Stop slideshow").click();
  console.log("PASS Photos detail keeps the pinched point, slideshow ignores pinch");

  const open = async () => {
    await tool("More").click();
    await page.getByRole("menuitem", { name: "Open in Preview", exact: true }).click();
    await active.locator(".photos-preview__image").waitFor();
    const id = await active.getAttribute("data-window-id");
    const win = page.locator(`[data-window-id="${id}"]`);
    await win.locator(".photos-preview__image").evaluate(el => el.decode());
    await settled();
    return win;
  };
  const first = await open();
  await page.getByRole("button", { name: "Launch Photos app" }).click();
  await tool("Next photo").click();
  const second = await open();
  assert.equal(await page.locator(".photos-preview").count(), 2);

  const img = second.locator(".photos-preview__image");
  const other = first.locator(".photos-preview__image");
  const untouched = (await read(other, { x: 0, y: 0 })).style;
  const stage = await second.locator(".photos-preview__stage").boundingBox();
  const centre = { x: stage.x + stage.width / 2, y: stage.y + stage.height / 2 };
  const point = { x: centre.x + stage.width * 0.14, y: centre.y - stage.height * 0.1 };
  const start = await read(img, point);
  await shot("fit");

  // The thumbnails take their own space. A zoomed image passes behind them and can still be panned clear.
  const sidebar = await second.locator(".photos-preview__sidebar").boundingBox();
  const sidebarEdge = sidebar.x + sidebar.width;
  const drawnLeft = () => img.evaluate(el => {
    const box = el.getBoundingClientRect();
    const scale = new DOMMatrix(getComputedStyle(el).transform).a;
    const drawn = Math.min(el.clientWidth / el.naturalWidth, el.clientHeight / el.naturalHeight) * scale;
    return box.x + box.width / 2 - el.naturalWidth * drawn / 2;
  });
  assert.ok(await drawnLeft() >= sidebarEdge, `the sidebar covers the image: ${await drawnLeft()} < ${sidebarEdge}`);
  await pinch(img, centre, 3);
  assert.ok(await drawnLeft() < sidebarEdge - 50);
  await shot("behind-sidebar");
  await page.mouse.move(centre.x, centre.y);
  await page.mouse.wheel(-6000, 0);
  await page.waitForTimeout(120);
  near(await drawnLeft(), sidebarEdge, 1, "left edge clears the sidebar");
  await tool("Hide Sidebar").click();
  await tool("Fit to window").click();
  await settled();
  assert.ok((await second.locator(".photos-preview__stage").boundingBox()).width > stage.width + 200);
  await tool("Show Sidebar").click();
  await settled();
  assert.ok(await drawnLeft() >= sidebarEdge);
  console.log("PASS sidebar leaves the fitted image clear");

  await pinch(img, point, 3);
  let state = await read(img, point);
  near(state.scale, 3, 0.02, "pinch scale");
  assert.ok(drift(start, state) < 1.5, `pinch drift ${drift(start, state)}`);
  inside(state, "pinch");
  await shot("pinch");

  // Real wheel input with Control held is how Chromium reports a trackpad pinch.
  await page.mouse.move(point.x, point.y);
  if (engine === "chromium") {
    const before = await read(img, point);
    await page.keyboard.down("Control");
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 4);
    await page.keyboard.up("Control");
    await page.waitForTimeout(120);
    state = await read(img, point);
    near(state.scale, before.scale * Math.exp(-0.24), 0.02, "wheel pinch scale");
    assert.ok(drift(before, state) < 1.5, `wheel pinch drift ${drift(before, state)}`);
  }

  // One small step must count, or a slow pinch never starts.
  const slow = await read(img, point);
  for (let i = 0; i < 5; i++) await pinch(img, point, 1.002);
  near((await read(img, point)).scale, slow.scale * 1.002 ** 5, 0.002, "slow pinch");
  console.log("PASS off-centre pinch keeps the point under the pointer, slow pinch counts");

  // Two-finger scroll pans and stops at the edge.
  const beforePan = await read(img, point);
  await page.mouse.wheel(30, 20);
  await page.waitForTimeout(120);
  state = await read(img, point);
  near(state.offset.x, beforePan.offset.x - 30, 1, "scroll x");
  near(state.offset.y, beforePan.offset.y - 20, 1, "scroll y");
  await page.mouse.wheel(6000, 6000);
  await page.waitForTimeout(120);
  state = await read(img, point);
  near(state.offset.x, -state.limit.x, 1, "right edge");
  near(state.offset.y, -state.limit.y, 1, "bottom edge");
  await shot("edge");

  await page.mouse.down();
  await page.mouse.move(point.x + 60, point.y + 40, { steps: 4 });
  const held = await read(img, point);
  near(held.offset.x, state.offset.x + 60, 1, "drag follows the pointer x");
  near(held.offset.y, state.offset.y + 40, 1, "drag follows the pointer y");
  await page.mouse.up();
  console.log("PASS scroll pan, edge limit and drag");

  // The centre must hold on every frame of the eased toolbar zoom, not only at its end.
  await pinch(img, centre, 2 / held.scale);
  await img.evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
  const travel = await img.evaluate((el, centre) => new Promise(resolve => {
    const under = () => {
      const box = el.getBoundingClientRect();
      const matrix = new DOMMatrix(getComputedStyle(el).transform);
      const p = matrix.inverse().transformPoint(new DOMPoint(
        centre.x - box.x - box.width / 2, centre.y - box.y - box.height / 2));
      return { x: p.x, y: p.y, scale: matrix.a };
    };
    const from = under();
    const frames = [];
    el.closest(".photos-preview").querySelector('[aria-label="Zoom in"]').click();
    const begin = performance.now();
    requestAnimationFrame(function sample() {
      const now = under();
      frames.push({ scale: now.scale, drift: Math.hypot(now.x - from.x, now.y - from.y) * now.scale });
      if (performance.now() - begin < 350) requestAnimationFrame(sample);
      else resolve(frames);
    });
  }), centre);
  near(travel.at(-1).scale, 3, 0.001, "toolbar step from 2");
  assert.ok(travel.some(frame => frame.scale > 2.02 && frame.scale < 2.98), "the toolbar zoom is not eased");
  const worst = Math.max(...travel.map(frame => frame.drift));
  assert.ok(worst < 1.5, `centre drift during the toolbar zoom ${worst}`);

  const steps = [];
  for (const key of ["=", "=", "-", "-", "-", "-", "-", "-", "-", "-"]) {
    await page.keyboard.press(key);
    steps.push(await zoomText(second));
  }
  assert.deepEqual(steps, ["400%", "400%", "300%", "200%", "150%", "100%", "75%", "50%", "25%", "25%"]);
  await settled();
  state = await read(img, point);
  near(state.offset.x, 0, 0.6, "small image is centred x");
  near(state.offset.y, 0, 0.6, "small image is centred y");
  console.log("PASS toolbar and keyboard steps keep the centre");

  await tool("Actual Size").click();
  await settled();
  assert.equal(await zoomText(second), "100%");
  await pinch(img, point, 3);
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(-6000, -6000);
  await page.waitForTimeout(120);
  for (let turn = 1; turn <= 4; turn++) {
    await tool("Rotate Clockwise").click();
    await settled();
    inside(await read(img, point), `rotation ${turn * 90}`);
  }
  const wide = await second.boundingBox();
  await tool("Zoom window").click();
  await page.waitForTimeout(500);
  assert.ok((await second.boundingBox()).width > wide.width);
  inside(await read(img, point), "larger window");
  await tool("Zoom window").click();
  await page.waitForTimeout(500);
  inside(await read(img, point), "restored window");
  await tool("Fit to window").click();
  await settled();
  state = await read(img, point);
  near(state.offset.x, 0, 0.6, "fit x");
  near(state.offset.y, 0, 0.6, "fit y");
  assert.equal(await tool("Fit to window").getAttribute("aria-pressed"), "true");
  console.log("PASS Actual Size, rotation, window resize and Fit stay inside the image");

  assert.equal((await read(other, { x: 0, y: 0 })).style, untouched);
  await page.keyboard.press("Meta+=");
  assert.equal(await zoomText(second), "150%");
  assert.equal(await zoomText(first), "100%");
  await page.keyboard.press("Meta+0");
  assert.equal(await zoomText(second), "100%");
  console.log("PASS the second Preview window never moved");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await tool("Zoom in").click();
  assert.equal((await read(img, point)).scale, 1.5);
  console.log("PASS Reduce Motion zooms without easing");
  assert.deepEqual(errors, []);
}

(async () => {
  const engine = process.argv[3] === "webkit" ? "webkit" : "chromium";
  const browser = await (engine === "webkit" ? webkit : chromium).launch();
  try {
    await verify(await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" }), engine);
  } finally {
    await browser.close();
  }
})();
