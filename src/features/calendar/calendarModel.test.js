import assert from "node:assert/strict";
import test from "node:test";
import {
  stepPeriod, calendarDays,
  BIRTHDAY_EVENT,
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
