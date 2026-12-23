import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { createServer } from "vite";
import { setupHarness, unmountMount } from "./testUtils/harness.js";
import { createDom } from "./testUtils/dom.js";

const { browserWindow, document, projectRoot } = setupHarness();

let vite;
let React;
let act;
let createRoot;
let CalendarContent;
let WindowContext;
const mountedRoots = [];

function freezeToday() {
  const RealDate = globalThis.Date;

  class FrozenDate extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : ["2026-04-02T12:00:00"]));
    }

    static now() {
      return new RealDate("2026-04-02T12:00:00").valueOf();
    }
  }

  globalThis.Date = FrozenDate;
  browserWindow.Date = FrozenDate;

  return () => {
    globalThis.Date = RealDate;
    browserWindow.Date = RealDate;
  };
}

async function renderCalendar() {
  const desktop = document.createElement("div");
  desktop.className = "desktop";
  document.body.append(desktop);
  const container = document.createElement("div");
  desktop.append(container);
  const root = createRoot(container);
  const mount = { container, root };
  mountedRoots.push(mount);

  await act(async () => {
    root.render(
      React.createElement(
        WindowContext.Provider,
        { value: { onClose() {}, onMinimize() {}, onZoom() {}, onTitlePointerDown() {} } },
        React.createElement(CalendarContent),
      ),
    );
  });

  return mount;
}

let dom;

const click = (element) => dom.click(element);

const press = (element, key) => act(async () => { dom.dispatch(element, "keydown", { key }); });
const editor = () => document.querySelector(".calendar-event-detail");
const title = () => editor().querySelector(".calendar-event-detail-title");
const openFields = () => click(editor().querySelector("button.calendar-event-detail-when"));

const unmount = (mount) => unmountMount(act, mount);

before(async () => {
  vite = await createServer({
    configFile: `${projectRoot}vite.config.js`,
    server: { hmr: false, middlewareMode: true, ws: false },
    appType: "custom",
  });
  ({ default: React } = await import("react"));
  ({ act } = React);
  ({ createRoot } = await import("react-dom/client"));
  ({ CalendarContent } = await vite.ssrLoadModule("/src/features/calendar/CalendarContent.jsx"));
  ({ WindowContext } = await vite.ssrLoadModule("/src/windows/index.js"));
  dom = createDom(act, browserWindow, document);
});

afterEach(async () => {
  for (const mount of mountedRoots.splice(0)) await unmount(mount);
  document.body.replaceChildren();
  localStorage.clear();
});

after(async () => {
  await vite.close();
  browserWindow.close();
});

test("shows the annual birthday in April and opens its detail without opening add event", async () => {
  const restoreDate = freezeToday();
  const mount = await renderCalendar();

  const birthday = mount.container.querySelector('[data-date="2026-04-05"] .calendar-day-event');
  assert.ok(birthday, "April 5 should render the seeded birthday event");
  assert.match(birthday.textContent, /The day my dream came to life/);

  await click(birthday);

  const detail = document.body.querySelector(".calendar-event-detail");
  const focusTarget = detail;
  assert.match(detail.textContent, /Repeats yearly/);
  assert.equal(document.activeElement, focusTarget);
  assert.equal(mount.container.querySelector(".calendar-event-popup"), null);

  await dom.pressEscape();
  assert.equal(document.body.querySelector(".calendar-event-detail"), null);
  assert.equal(document.activeElement, birthday);
  restoreDate();
});

test("matches the reference event detail popover structure and actions", async () => {
  const restoreDate = freezeToday();
  const mount = await renderCalendar();
  const birthday = mount.container.querySelector('[data-date="2026-04-05"] .calendar-day-event');

  await click(birthday);

  const detail = document.body.querySelector(".calendar-event-detail");
  assert.ok(detail.classList.contains("calendar-event-detail--open"));
  assert.ok(detail.querySelector(".calendar-event-detail-header"));
  assert.ok(detail.querySelector(".calendar-event-detail-color"));
  assert.ok(detail.querySelector(".calendar-event-detail-when"));
  assert.ok(detail.querySelector(".calendar-event-detail-unsubscribe"));
  assert.match(detail.querySelector(".calendar-event-detail-date").textContent, /5 Apr 2026/);
  assert.match(detail.querySelector(".calendar-event-detail-repeat").textContent, /Repeats yearly/);
  assert.notEqual(detail.style.left, "");
  assert.notEqual(detail.style.top, "");

  await click(detail.querySelector(".calendar-event-detail-color"));
  assert.match(document.body.querySelector(".calendar-toast").textContent, /Pemilih warna/);

  await click(detail.querySelector(".calendar-event-detail-unsubscribe"));
  assert.equal(document.body.querySelector(".calendar-event-detail"), null);
  assert.match(document.body.querySelector(".calendar-toast").textContent, /Berhenti berlangganan/);
  assert.equal(document.activeElement, mount.container.querySelector('[data-date="2026-04-05"]'));
  restoreDate();
});

test("aligns April 5 with the Sunday calendar column", async () => {
  const restoreDate = freezeToday();
  const mount = await renderCalendar();
  const days = [...mount.container.querySelectorAll(".calendar-grid > .calendar-day")];
  const birthdayDay = mount.container.querySelector('[data-date="2026-04-05"]');

  assert.equal(days.indexOf(birthdayDay) % 7, 0);
  restoreDate();
});

test("closes event detail before starting a new event from another day", async () => {
  const restoreDate = freezeToday();
  const mount = await renderCalendar();
  await click(mount.container.querySelector('[data-date="2026-04-05"] .calendar-day-event'));

  await click(mount.container.querySelector('[data-date="2026-04-06"]'));

  assert.equal(document.body.querySelector(".calendar-event-detail"), null);
  assert.equal(mount.container.querySelector(".calendar-event-popup"), null);
  restoreDate();
});

test("saves a yearly event for the selected day", async () => {
  const restoreDate = freezeToday();
  const mount = await renderCalendar();
  await dom.doubleClick(mount.container.querySelector('[data-date="2026-04-06"]'));
  await dom.fill(title(), "Anniversary");
  await openFields();
  await click(editor().querySelector('[name="repeat-yearly"]'));
  await press(title(), "Enter");

  const events = JSON.parse(localStorage.getItem("calendar-events"));
  assert.deepEqual(events["2026-04-06"].at(-1), {
    id: events["2026-04-06"].at(-1).id,
    text: "Anniversary",
    createdAt: events["2026-04-06"].at(-1).createdAt,
    allDay: true,
    repeatYearly: true,
  });
  restoreDate();
});

test("renders with default calendars when saved calendar lists are malformed", async () => {
  const restoreDate = freezeToday();
  localStorage.setItem("calendar-lists", "not json");

  const mount = await renderCalendar();

  assert.ok(mount.container.querySelector(".calendar-list-item"));
  restoreDate();
});

test("ignores malformed calendar entries inside otherwise valid saved lists", async () => {
  const restoreDate = freezeToday();
  localStorage.setItem("calendar-lists", JSON.stringify({
    icloud: [{ id: "broken", name: {}, color: "#fff", checked: true }],
    other: [],
  }));

  const mount = await renderCalendar();

  assert.equal(mount.container.querySelectorAll(".calendar-list-item").length, 0);
  restoreDate();
});

test("Calendar changes periods, searches the displayed year and opens a recurring occurrence", async () => {
  const restoreDate = freezeToday();
  try {
    const { container } = await renderCalendar();
    const find = selector => container.querySelector(selector);
    const selectView = name => click([...container.querySelectorAll(".calendar-view-btn")].find(el => el.textContent === name));
    for (const [name, count] of [["Day", 1], ["Week", 7], ["Month", 42]]) {
      await selectView(name);
      assert.equal(container.querySelectorAll(".calendar-day").length, count);
    }
    await selectView("Year");
    assert.equal(container.querySelectorAll(".calendar-year-month").length, 12);
    await click(find('[aria-label="Next Year"]'));
    const input = find(".calendar-search-input");
    await act(async () => {
      Object.getOwnPropertyDescriptor(browserWindow.HTMLInputElement.prototype, "value").set.call(input, "DREAM");
      input.dispatchEvent(new browserWindow.Event("input", { bubbles: true }));
    });
    await click(find(".calendar-results button"));
    assert.match(document.querySelector(".calendar-event-detail-date").textContent, /5 Apr 2027/);
    assert.ok(find('[data-date="2027-04-05"] .calendar-day-event'));
    await click(find(".calendar-today-btn"));
    assert.ok(find(".calendar-day.today"));
  } finally { restoreDate(); }
});

test("hourly events stay in their time slot when switching Day to Week", async () => {
  const restoreDate = freezeToday();
  try {
    const { container } = await renderCalendar();
    const selectView = name => click([...container.querySelectorAll(".calendar-view-btn")].find(el => el.textContent === name));
    await selectView("Day");
    await dom.doubleClick(container.querySelectorAll(".calendar-hour-add")[9]);
    await dom.fill(title(), "Fixture");
    await press(title(), "Enter");
    await selectView("Week");
    assert.match(container.querySelector(".calendar-slot .calendar-day-event").textContent, /9 AM Fixture/);
    assert.equal(container.querySelectorAll(".calendar-day-event[title=Fixture]").length, 1);
  } finally { restoreDate(); }
});

const MEETING = { id: 7, text: "Meeting", createdAt: "2026-04-01T00:00:00.000Z", allDay: false, hour: 9, repeatYearly: false };

function calendarTest(name, saved, run) {
  test(name, async () => {
    const restoreDate = freezeToday();
    try {
      localStorage.setItem("calendar-events", JSON.stringify(saved));
      await run((await renderCalendar()).container);
    } finally { restoreDate(); }
  });
}

// The user's own events, without the seeded birthday.
const stored = () => Object.entries(JSON.parse(localStorage.getItem("calendar-events")))
  .flatMap(([date, events]) => events.filter(event => event.type !== "birthday").map(event => [date, event.text, event.hour ?? null]));
const chip = (container, text) => container.querySelector(`.calendar-day-event[title="${text}"]`);
const day = (container, date) => container.querySelector(`.calendar-day[data-date="${date}"]`);
const setHour = hour => act(async () => {
  const select = editor().querySelector("select");
  select.value = String(hour);
  dom.dispatch(select, "change");
});

calendarTest("Escape throws a changed hour away", { "2026-04-10": [MEETING] }, async container => {
  await click(chip(container, "Meeting"));
  await openFields();
  await setHour(15);
  await dom.pressEscape();

  assert.ok(!editor());
  assert.equal(container.querySelectorAll('.calendar-day-event[title="Meeting"]').length, 1);
  assert.deepEqual(stored(), [["2026-04-10", "Meeting", 9]]);
  await click(chip(container, "Meeting"));
  await openFields();
  assert.equal(editor().querySelector("select").value, "9");
});

calendarTest("Return and a click outside save a changed hour once", { "2026-04-10": [MEETING] }, async container => {
  await click(chip(container, "Meeting"));
  await openFields();
  await setHour(15);
  await press(title(), "Enter");
  assert.ok(!editor());
  assert.deepEqual(stored(), [["2026-04-10", "Meeting", 15]]);

  await click(chip(container, "Meeting"));
  await openFields();
  await setHour(16);
  await click(container.querySelector(".calendar-main-title"));
  assert.ok(!editor());
  assert.deepEqual(stored(), [["2026-04-10", "Meeting", 16]]);
});

calendarTest("opening another event saves the first one", { "2026-04-10": [MEETING, { ...MEETING, text: "Review" }] }, async container => {
  await click(chip(container, "Meeting"));
  await dom.fill(title(), "Planning");
  await click(chip(container, "Review"));

  assert.equal(title().value, "Review");
  assert.deepEqual(stored(), [["2026-04-10", "Planning", 9], ["2026-04-10", "Review", 9]]);
});

calendarTest("an unchanged event writes nothing", { "2026-04-10": [{ id: 7, text: "Legacy" }] }, async container => {
  await click(chip(container, "Legacy"));
  await openFields();
  await press(title(), "Enter");
  assert.deepEqual(JSON.parse(localStorage.getItem("calendar-events"))["2026-04-10"], [{ id: 7, text: "Legacy" }]);
});

calendarTest("a new date moves the event, and an incomplete date does not", { "2026-04-10": [MEETING] }, async container => {
  for (const [value, expected] of [["2026-04-21", "2026-04-21"], ["", "2026-04-21"], ["0002-04-22", "2026-04-21"]]) {
    await click(chip(container, "Meeting"));
    await openFields();
    await dom.fill(editor().querySelector('input[type="date"]'), value);
    await press(title(), "Enter");
    assert.deepEqual(stored(), [[expected, "Meeting", 9]]);
    assert.equal(container.querySelectorAll('.calendar-day-event[title="Meeting"]').length, 1);
    assert.ok(day(container, expected).querySelector(".calendar-day-event"));
  }
});

calendarTest("an event is still there once after leaving its month", { "2026-04-10": [MEETING] }, async container => {
  await click(container.querySelector('[aria-label="Next Month"]'));
  assert.ok(!chip(container, "Meeting"));
  await click(container.querySelector('[aria-label="Previous Month"]'));
  assert.equal(container.querySelectorAll('.calendar-day-event[title="Meeting"]').length, 1);
});

calendarTest("a click selects a day, a double click or Enter starts an event there", {}, async container => {
  await click(day(container, "2026-04-14"));
  assert.ok(day(container, "2026-04-14").classList.contains("selected"));
  assert.ok(!editor());

  await dom.doubleClick(day(container, "2026-04-14"));
  assert.ok(document.activeElement === title());
  await press(title(), "Enter");
  assert.deepEqual(stored(), [["2026-04-14", "New Event", null]]);

  await press(day(container, "2026-04-15"), "Enter");
  await dom.fill(title(), "By keyboard");
  await press(title(), "Enter");
  assert.deepEqual(stored(), [["2026-04-14", "New Event", null], ["2026-04-15", "By keyboard", null]]);
});

calendarTest("a click on a day of the next month keeps the month in view", {}, async container => {
  await click(day(container, "2026-05-01"));
  assert.match(container.querySelector(".calendar-main-title").textContent, /April 2026/);
  assert.ok(day(container, "2026-05-01").classList.contains("selected"));
  await click(container.querySelector('[aria-label="Next Month"]'));
  assert.match(container.querySelector(".calendar-main-title").textContent, /May 2026/);
});

calendarTest("a cancelled new event is never stored", {}, async container => {
  await dom.doubleClick(day(container, "2026-04-14"));
  await dom.fill(title(), "Never");
  assert.ok(chip(container, "Never"), "the draft shows in its day");
  assert.deepEqual(stored(), []);
  await dom.pressEscape();
  assert.ok(!chip(container, "Never"));
  assert.deepEqual(stored(), []);
});

calendarTest("Day shows the selected event in its panel", { "2026-04-02": [MEETING] }, async container => {
  await click([...container.querySelectorAll(".calendar-view-btn")].find(el => el.textContent === "Day"));
  assert.equal(container.querySelector(".calendar-inspector-empty").textContent, "No Event Selected");
  assert.equal(container.querySelectorAll(".calendar-inspector .calendar-mini-day").length, 42);

  await click(chip(container, "Meeting"));
  assert.ok(container.querySelector(".calendar-inspector .calendar-event-detail"));
  assert.ok(!container.querySelector(".calendar-inspector-empty"));
  assert.match(editor().querySelector(".calendar-event-detail-when").textContent, /2 Apr 2026.*9 AM – 10 AM/);
  await dom.pressEscape();
  assert.ok(container.querySelector(".calendar-inspector-empty"));
});

calendarTest("the quick event box creates what its example says", {}, async container => {
  const add = container.querySelector('[aria-label="Add event"]');
  await click(add);
  const input = container.querySelector(".calendar-event-popup .calendar-popup-input");
  assert.ok(document.activeElement === input);
  await press(input, "Escape");
  assert.ok(!container.querySelector(".calendar-event-popup"));
  assert.ok(document.activeElement === add);

  await click(day(container, "2026-04-14"));
  for (const text of [input.placeholder, "Dinner"]) {
    await click(add);
    await dom.fill(container.querySelector(".calendar-popup-input"), text);
    await press(container.querySelector(".calendar-popup-input"), "Enter");
    assert.ok(!container.querySelector(".calendar-event-popup"));
    await click(day(container, "2026-04-14"));
  }
  // 2 April 2026 is a Thursday.
  assert.deepEqual(stored(), [["2026-04-03", "Movie", 19], ["2026-04-14", "Dinner", null]]);
});

calendarTest("the seeded birthday only changes its colour", {}, async container => {
  await click(day(container, "2026-04-05").querySelector(".calendar-day-event"));
  assert.ok(!editor().querySelector("input, select, button.calendar-event-detail-when"));
  await click(editor().querySelector(".calendar-event-detail-color"));
  await click(editor().querySelector('[aria-label="Blue"]'));
  assert.ok(editor(), "the colour is part of the draft");
  await press(editor(), "Enter");
  assert.equal(JSON.parse(localStorage.getItem("calendar-events"))["2026-04-05"][0].color, "#0a84ff");
});

calendarTest("deleting removes only the open event", { "2026-04-10": [MEETING, { ...MEETING, text: "Review" }] }, async container => {
  await click(chip(container, "Meeting"));
  await click(editor().querySelector(".calendar-event-detail-unsubscribe"));
  assert.deepEqual(stored(), [["2026-04-10", "Review", 9]]);
  assert.ok(document.activeElement === day(container, "2026-04-10"));
});
