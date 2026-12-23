import assert from "node:assert/strict";
import test from "node:test";
import {
  stepPeriod, calendarDays,
  BIRTHDAY_EVENT,
  dateFromKey, dateKey,
  editEvent, parseQuickEvent, removeEvent, saveEvent,
  getEventsForDate,
  restoreEvents,
  restoreHiddenEventIds,
} from "./calendarModel.js";

test("keeps one-time events on their exact calendar date", () => {
  const events = {
    "2026-04-05": [{ id: "one-time", text: "Dinner" }],
  };

  assert.deepEqual(getEventsForDate(events, "2026-04-05"), events["2026-04-05"]);
  assert.deepEqual(getEventsForDate(events, "2027-04-05"), []);
});

test("shows the seeded birthday once every April 5", () => {
  const events = restoreEvents(null);

  assert.deepEqual(getEventsForDate(events, "2026-04-05"), [BIRTHDAY_EVENT]);
  assert.deepEqual(getEventsForDate(events, "2027-04-05"), [BIRTHDAY_EVENT]);
  assert.deepEqual(getEventsForDate(events, "2027-04-06"), []);
});

test("does not recreate a birthday event that was unsubscribed", () => {
  const hiddenIds = restoreHiddenEventIds(JSON.stringify([BIRTHDAY_EVENT.id]));

  assert.deepEqual(restoreEvents(null, hiddenIds), {});
});

test("migrates the stored birthday title to the current copy", () => {
  const events = restoreEvents(JSON.stringify({
    "2026-04-05": [{
      ...BIRTHDAY_EVENT,
      text: "Ulang Tahun Cewek Saya",
    }],
  }));

  assert.equal(events["2026-04-05"][0].text, "The day my dream came to life");
});

test("matches an added yearly event on later years without duplicating its source date", () => {
  const yearlyEvent = { id: "yearly", text: "Anniversary", repeatYearly: true };
  const events = {
    "2026-08-17": [yearlyEvent],
  };

  assert.deepEqual(getEventsForDate(events, "2026-08-17"), [yearlyEvent]);
  assert.deepEqual(getEventsForDate(events, "2027-08-17"), [yearlyEvent]);
  assert.deepEqual(getEventsForDate(events, "2025-08-17"), []);
});

test("restores invalid or legacy storage without losing the birthday event", () => {
  assert.deepEqual(restoreEvents("not json"), {
    "2026-04-05": [BIRTHDAY_EVENT],
  });
  assert.deepEqual(restoreEvents(JSON.stringify({ "2026-10-01": [{ id: "legacy", text: "Legacy" }] })), {
    "2026-10-01": [{ id: "legacy", text: "Legacy" }],
    "2026-04-05": [BIRTHDAY_EVENT],
  });
});

test("keeps valid events when one persisted date is malformed", () => {
  const restoredEvents = restoreEvents(JSON.stringify({
    "2026-04-05": { broken: true },
    "2026-10-01": [{ id: "valid", text: "Keep me" }],
  }));

  assert.deepEqual(restoredEvents, {
    "2026-10-01": [{ id: "valid", text: "Keep me" }],
    "2026-04-05": [BIRTHDAY_EVENT],
  });
});

test("removes malformed event entries while keeping their valid siblings", () => {
  const restoredEvents = restoreEvents(JSON.stringify({
    "2026-10-01": [null, { id: "valid", text: "Keep me" }],
  }));

  assert.deepEqual(restoredEvents["2026-10-01"], [{ id: "valid", text: "Keep me" }]);
});

test("period steps clamp leap days and month ends, and cross week boundaries", () => {
  const leap = new Date(2028, 1, 29);
  assert.deepEqual(stepPeriod(leap, "Year", 1), new Date(2029, 1, 28));
  assert.deepEqual(stepPeriod(new Date(2028, 0, 31), "Month", 1), leap);
  assert.deepEqual(stepPeriod(leap, "Day", 1), new Date(2028, 2, 1));
  assert.deepEqual(stepPeriod(leap, "Week", -1), new Date(2028, 1, 22));
  const week = calendarDays(new Date(2026, 11, 31), "Week");
  assert.equal(week.length, 7);
  assert.deepEqual(week[0], new Date(2026, 11, 27));
  assert.deepEqual(week[6], new Date(2027, 0, 2));
});

test("a month shows six full weeks with the days of its neighbours", () => {
  const keys = (year, month) => calendarDays(new Date(year, month, 15), "Month").map(dateKey);
  assert.deepEqual([keys(2028, 1)[0], keys(2028, 1)[30], keys(2028, 1)[41]], ["2028-01-30", "2028-02-29", "2028-03-11"]);
  assert.deepEqual([keys(2026, 1)[0], keys(2026, 1)[28], keys(2026, 1)[41]], ["2026-02-01", "2026-03-01", "2026-03-14"]);
});

test("dates keep their day in every time zone, also when the clock changes at midnight", () => {
  const zone = process.env.TZ;
  try {
    for (const name of ["Asia/Jakarta", "America/Los_Angeles", "Pacific/Kiritimati", "Africa/Cairo"]) {
      process.env.TZ = name;
      // Cairo has no midnight on 24 April 2026.
      assert.equal(dateKey(dateFromKey("2026-04-24")), "2026-04-24", name);
      assert.equal(dateKey(stepPeriod(new Date(2026, 3, 23), "Day", 1)), "2026-04-24", name);
      assert.equal(dateKey(stepPeriod(new Date(2026, 3, 24, 1), "Day", -1)), "2026-04-23", name);
      assert.equal(dateKey(stepPeriod(new Date(2026, 9, 29, 23, 30), "Day", 1)), "2026-10-30", name);
      const april = calendarDays(new Date(2026, 3, 10), "Month").map(dateKey);
      assert.deepEqual([april[0], april[26], april[27], april[41]], ["2026-03-29", "2026-04-24", "2026-04-25", "2026-05-09"], name);
      assert.equal(new Set(april).size, 42, name);
      assert.equal(dateKey(parseQuickEvent("Run on Friday", new Date(2026, 3, 22, 23, 59)).date), "2026-04-24", name);
    }
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

test("saving adds a new event and replaces a stored one in place", () => {
  const first = { id: 1, text: "First", allDay: true };
  const second = { id: 1, text: "Same id", allDay: true };
  const events = { "2026-12-23": [first, second] };
  const added = { id: 2, text: "Added", allDay: true };

  assert.deepEqual(saveEvent(events, added, "2026-12-24", { id: 2 }), { "2026-12-23": [first, second], "2026-12-24": [added] });
  const changed = { ...first, text: "Changed" };
  assert.deepEqual(saveEvent(events, changed, "2026-12-23", first), { "2026-12-23": [changed, second] });
  assert.deepEqual(events, { "2026-12-23": [first, second] });
});

test("moving an event leaves one copy, on the new day", () => {
  const event = { id: 1, text: "Move me", allDay: true };
  const other = { id: 2, text: "Stay", allDay: true };

  assert.deepEqual(saveEvent({ "2026-12-23": [event], "2026-12-31": [other] }, event, "2026-12-31", event, "2026-12-23"), {
    "2026-12-31": [other, event],
  });
});

test("a yearly event keeps its first year when a later occurrence is changed or moved", () => {
  const event = { id: 1, text: "Yearly", allDay: true, repeatYearly: true };
  const events = { "2023-08-17": [event] };
  const changed = { ...event, text: "Changed" };

  assert.deepEqual(saveEvent(events, changed, "2026-08-17", event, "2026-08-17"), { "2023-08-17": [changed] });
  const moved = saveEvent(events, changed, "2026-08-18", event, "2026-08-17");
  assert.deepEqual(moved, { "2023-08-18": [changed] });
  assert.deepEqual(getEventsForDate(moved, "2024-08-18"), [changed]);
  assert.deepEqual(getEventsForDate(moved, "2024-08-17"), []);

  // 2023 has no 29 February, so the series starts on the chosen date.
  assert.deepEqual(saveEvent(events, changed, "2028-02-29", event, "2028-08-17"), { "2028-02-29": [changed] });
});

test("an event that stops repeating moves to exactly the chosen date", () => {
  const event = { id: 1, text: "Yearly", allDay: true, repeatYearly: true };
  const once = { ...event, repeatYearly: false };
  assert.deepEqual(saveEvent({ "2023-08-17": [event] }, once, "2026-08-18", event, "2026-08-17"), { "2026-08-18": [once] });
});

test("removing an event keeps its siblings and drops an empty day", () => {
  const event = { id: 1, text: "Gone" };
  const other = { id: 2, text: "Stay" };

  assert.deepEqual(removeEvent({ "2026-12-23": [event, other], "2026-12-24": [other] }, event), { "2026-12-23": [other], "2026-12-24": [other] });
  assert.deepEqual(removeEvent({ "2026-12-23": [event] }, event), {});
});

test("an edited event keeps the stored format and its unknown fields", () => {
  const stored = { id: 1, createdAt: "then", text: "Old", allDay: false, hour: 9, extra: true };
  const draft = { text: " New ", hour: 10, repeatYearly: false, color: undefined };

  assert.deepEqual(editEvent(stored, draft), { id: 1, createdAt: "then", text: "New", allDay: false, hour: 10, repeatYearly: false, extra: true });
  assert.deepEqual(editEvent(stored, { ...draft, text: "  ", hour: null, color: "#30d158" }), {
    id: 1, createdAt: "then", text: "New Event", allDay: true, repeatYearly: false, color: "#30d158", extra: true,
  });
});

test("a quick event understands whole hours and days, and keeps the rest as its title", () => {
  const wednesday = new Date(2026, 11, 23, 1, 40);
  const parse = text => {
    const { text: title, date, hour } = parseQuickEvent(text, wednesday);
    return [title, date && dateKey(date), hour];
  };

  assert.deepEqual(parse("Movie at 7pm on Friday"), ["Movie", "2026-12-25", 19]);
  assert.deepEqual(parse("ON FRIDAY Movie AT 7 PM"), ["Movie", "2026-12-25", 19]);
  assert.deepEqual(parse("Movie at 19:00, tomorrow"), ["Movie", "2026-12-24", 19]);
  assert.deepEqual(parse("Lunch today at 12pm"), ["Lunch", "2026-12-23", 12]);
  assert.deepEqual(parse("Fireworks at 12am"), ["Fireworks", null, 0]);
  assert.deepEqual(parse("Standup on Wednesday"), ["Standup", "2026-12-23", null]);
  assert.deepEqual(parse("Call on Tuesday"), ["Call", "2026-12-29", null]);
  assert.deepEqual(parse("Dinner"), ["Dinner", null, null]);
  for (const text of ["Movie at 7:30pm", "Movie at 19:30", "Movie at 25:00", "Movie at 13pm", "Meet at 7 people", "Lunch at 19:00-20:00", "Yoga on Fridays"]) {
    assert.deepEqual(parse(text), [text, null, null]);
  }
  assert.deepEqual(parse("at 7pm"), ["", null, 19]);
});
