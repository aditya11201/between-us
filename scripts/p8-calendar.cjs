// node scripts/p8-calendar.cjs LOCAL_URL [webkit], with Playwright on NODE_PATH.
// P8_SHOTS=dir saves screenshots. The shape is checked by p8-calendar-shape.cjs.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const url = new URL(process.argv[2]);
assert.equal(url.hostname, "127.0.0.1");
const shots = process.env.P8_SHOTS;

async function verify(page, engine) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.setFixedTime(new Date("2026-12-23T10:00:00"));
  await require("./drive-fixture.cjs")(page);
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await require("./enter-desktop.cjs")(page);
  page.setDefaultTimeout(8000);

  await page.getByRole("button", { name: "Launch Calendar app" }).click();
  const win = page.locator('[data-window-id="calendar"]');
  await win.locator(".calendar").waitFor();
  await page.waitForTimeout(400);
  const button = name => win.getByRole("button", { name, exact: true });
  const day = date => win.locator(`.calendar-grid [data-date="${date}"]`);
  const chips = name => win.locator(".calendar-day-event", { hasText: name });
  const editor = page.locator(".calendar-event-detail");
  const title = () => win.locator(".calendar-main-title").innerText();
  const shot = async name => shots && page.screenshot({ path: `${shots}/${engine}-${name}.png` });
  const stored = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem("calendar-events")))
    .flatMap(([date, events]) => events.filter(event => event.type !== "birthday")
      .map(({ text, hour = null, allDay, repeatYearly = false }) => ({ date, text, hour, allDay, repeatYearly }))));
  const openFields = async () => {
    if (!(await editor.getByLabel("All-day").isVisible())) await editor.locator(".calendar-event-detail-when button, button.calendar-event-detail-when").first().click();
    await editor.getByLabel("All-day").waitFor();
  };
  const hour = () => editor.locator("select");

  // One click selects. Two clicks start an event.
  await day("2026-12-16").click({ position: { x: 20, y: 50 } });
  assert.equal(await editor.count(), 0);
  assert.match(await day("2026-12-16").getAttribute("class"), /selected/);
  await day("2026-12-16").dblclick({ position: { x: 20, y: 50 } });
  await editor.waitFor();
  await editor.getByRole("textbox").first().fill("Dentist");
  await openFields();
  await editor.getByLabel("All-day").uncheck();
  await hour().selectOption({ label: "9 AM" });
  await shot("editor");
  await editor.getByRole("textbox").first().press("Enter");
  await editor.waitFor({ state: "detached" });
  const first = { date: "2026-12-16", text: "Dentist", hour: 9, allDay: false, repeatYearly: false };
  assert.deepEqual(await stored(), [first]);
  console.log("PASS one click selects, two clicks create a timed event");

  // Away and back. Change the hour and throw it away.
  await button("Next Month").click();
  assert.match(await title(), /January\s*2027/);
  assert.equal(await chips("Dentist").count(), 0);
  await button("Previous Month").click();
  assert.equal(await chips("Dentist").count(), 1);
  await chips("Dentist").click();
  await openFields();
  await hour().selectOption({ label: "3 PM" });
  await page.keyboard.press("Escape");
  await editor.waitFor({ state: "detached" });
  assert.equal(await chips("Dentist").count(), 1);
  assert.deepEqual(await stored(), [first]);
  await chips("Dentist").click();
  await openFields();
  assert.equal(await hour().evaluate(el => el.selectedOptions[0].textContent), "9 AM");
  await page.keyboard.press("Escape");
  console.log("PASS month away and back, a cancelled hour leaves one event with its first hour");

  // A click outside keeps the change. A new date moves the event.
  await chips("Dentist").click();
  await openFields();
  await hour().selectOption({ label: "3 PM" });
  await win.locator(".calendar-main-title").click();
  await editor.waitFor({ state: "detached" });
  assert.deepEqual(await stored(), [{ ...first, hour: 15 }]);
  await chips("Dentist").click();
  await openFields();
  await editor.locator('input[type="date"]').fill("2027-01-31");
  await editor.getByRole("textbox").first().press("Enter");
  await editor.waitFor({ state: "detached" });
  assert.deepEqual(await stored(), [{ ...first, hour: 15, date: "2027-01-31" }]);
  assert.equal(await win.locator('[data-date="2026-12-16"] .calendar-day-event').count(), 0);
  console.log("PASS click outside saves, a new date moves the event without a copy");

  // The end of a month: 31 January, one month on, is 28 February.
  await button("Next Month").click();
  await day("2027-01-31").click({ position: { x: 20, y: 50 } });
  await button("Next Month").click();
  assert.match(await title(), /February\s*2027/);
  assert.match(await day("2027-02-28").getAttribute("class"), /selected/);
  await button("Today").click();
  assert.match(await title(), /December\s*2026/);
  assert.equal(await win.locator(".calendar-grid .today").getAttribute("data-date"), "2026-12-23");
  console.log("PASS month end and Today");

  // Nothing is stored for a cancelled new event. Quick Event understands its own example.
  await day("2026-12-09").dblclick({ position: { x: 20, y: 50 } });
  await editor.getByRole("textbox").first().fill("Never");
  await page.keyboard.press("Escape");
  await editor.waitFor({ state: "detached" });
  assert.equal((await stored()).length, 1);
  await button("Add event").click();
  const quick = win.locator(".calendar-event-popup");
  await quick.waitFor();
  await shot("quick");
  await page.keyboard.press("Escape");
  assert.equal(await quick.count(), 0);
  assert.ok(await button("Add event").evaluate(el => el === document.activeElement));
  await button("Add event").click();
  await quick.locator(".calendar-popup-input").fill("Movie at 7pm on Friday");
  await page.keyboard.press("Enter");
  await quick.waitFor({ state: "detached" });
  assert.deepEqual((await stored()).find(event => event.text === "Movie"), { date: "2026-12-25", text: "Movie", hour: 19, allDay: false, repeatYearly: false });
  console.log("PASS cancelled new event, quick event box and its example");

  // Week and Day.
  await button("Week").click();
  const slot = win.locator(".calendar-slot", { has: page.locator(".calendar-day-event", { hasText: "Movie" }) });
  assert.equal(await slot.count(), 1);
  const scroll = await win.locator(".calendar-schedule").evaluate(el => {
    const top = el.getBoundingClientRect().top;
    const label = [...el.querySelectorAll(".calendar-hour-label")].find(item => item.textContent === "8 AM").getBoundingClientRect();
    return { top, label: label.top + label.height / 2, bottom: el.getBoundingClientRect().bottom };
  });
  assert.ok(scroll.label > scroll.top && scroll.label < scroll.top + 90, `8 AM is not at the top: ${JSON.stringify(scroll)}`);
  await win.getByRole("button", { name: /Add event Dec 22, 2026 10 AM/ }).dblclick();
  await editor.getByRole("textbox").first().fill("Standup");
  await editor.getByRole("textbox").first().press("Enter");
  assert.deepEqual((await stored()).find(event => event.text === "Standup"), { date: "2026-12-22", text: "Standup", hour: 10, allDay: false, repeatYearly: false });
  await win.locator(".calendar-weekday").nth(2).click();
  await button("Day").click();
  await button("Today").click();
  assert.ok(await win.locator(".calendar-inspector-empty").isVisible());
  await button("Previous Day").click();
  await chips("Standup").click();
  assert.ok(await win.locator(".calendar-inspector .calendar-event-detail").isVisible());
  await shot("day-details");
  await page.keyboard.press("Escape");
  assert.ok(await win.locator(".calendar-inspector-empty").isVisible());
  console.log("PASS Week slot, first visible hour, details panel in Day");

  // Year opens a day. Search opens an event. Delete removes it.
  await button("Year").click();
  await win.locator(".calendar-year .calendar-mini-day[aria-label='Dec 25, 2026']").first().click();
  assert.match(await title(), /25 December\s*2026/);
  const search = win.getByLabel("Search events");
  await win.locator(".calendar-search").click();
  await search.fill("dent");
  await win.locator(".calendar-results button").first().click();
  assert.match(await title(), /31 January\s*2027/);
  await win.locator(".calendar-event-detail").getByRole("button", { name: "Delete Event" }).click();
  assert.equal((await stored()).some(event => event.text === "Dentist"), false);
  console.log("PASS Year, search and delete");

  // The smallest window keeps every control apart.
  await button("Month").click();
  const grip = await win.locator(".resize-handle").boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x - 200, grip.y - 100);
  await page.waitForTimeout(80);
  await page.mouse.move(grip.x - 500, grip.y - 400);
  await page.waitForTimeout(80);
  await page.mouse.up();
  await page.waitForTimeout(300);
  for (const view of ["Month", "Week", "Day", "Year"]) {
    await button(view).click();
    const overlap = await win.evaluate(root => {
      const names = [".calendar-create-btn", ".calendar-view-switcher", ".calendar-search", ".calendar-main-title", ".calendar-nav-btn", ".calendar-today-btn"];
      const boxes = names.flatMap(name => [...root.querySelectorAll(name)].map(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return { name, box: (name.includes("title") ? range : el).getBoundingClientRect() };
      }));
      const edge = root.getBoundingClientRect();
      const bad = [];
      boxes.forEach((a, i) => {
        if (a.box.right > edge.right + 1 || a.box.left < edge.left - 1) bad.push(a.name + " leaves the window");
        for (const b of boxes.slice(i + 1)) {
          if (a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1) bad.push(`${a.name} over ${b.name}`);
        }
      });
      return bad;
    });
    if (shots) await win.screenshot({ path: `${shots}/${engine}-small-${view.toLowerCase()}.png` });
    assert.deepEqual(overlap, [], `${view} at the smallest size`);
  }
  await button("Calendars").click();
  assert.equal(await win.locator(".calendar-sidebar").isVisible(), false);
  assert.ok(await button("Add event").isVisible());
  if (shots) await win.screenshot({ path: `${shots}/${engine}-no-sidebar.png` });
  assert.deepEqual(errors, []);
  console.log("PASS smallest window without overlap, sidebar hides");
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
