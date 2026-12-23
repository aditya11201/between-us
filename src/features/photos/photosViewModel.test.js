import test from "node:test";
import assert from "node:assert/strict";
import {
  bisect, countText, dateRangeText, filterPhotos, firstRowGap, fitSquare, formatOf, groupDays, groupPeriods, listPhotos,
  momentText, monthRangeText, photoDate, searchPhotos, sortByDate,
} from "./photosViewModel.js";

const shot = (name, capturedAt, more) => ({ id: name, name, capturedAt, takenAt: capturedAt, ...more });
const names = photos => photos.map(photo => photo.name);
const iso = photo => photoDate(photo)?.toISOString() ?? null;
const date = text => new Date(`${text}Z`);

test("a photo has its capture time, else the date in its name, else its upload time", () => {
  const takenAt = "2026-09-01T08:00:00.000Z";
  assert.equal(iso({ name: "01-03-26-1000.webp", capturedAt: "2026-05-14T10:20:30.000Z", takenAt }), "2026-05-14T10:20:30.000Z");
  assert.equal(iso({ name: "sample.jpg", capturedAt: "2026:05:14 10:20:30", takenAt }), "2026-05-14T10:20:30.000Z");
  assert.equal(iso({ name: "01-03-26-1000(2).webp", takenAt }), "2026-03-01T10:00:00.000Z");
  assert.equal(iso({ name: "ChatGPT Image Jul 28, 2026, 07_22_52 PM.png", takenAt }), "2026-07-28T00:00:00.000Z");
  assert.equal(iso({ name: "sample.jpg", takenAt }), takenAt);
  assert.equal(iso({ name: "31-02-26.webp" }), null);
  assert.equal(iso({ name: "sample.jpg", capturedAt: "0000:00:00 00:00:00", takenAt: "not-a-date" }), null);
});

test("photos are sorted from old to new, undated ones first, names in their natural order", () => {
  const photos = [
    shot("b.jpg", "2026-02-01T00:00:00Z"), shot("sample-10.jpg", "2025-02-01T00:00:00Z"), shot("z.jpg"),
    shot("sample-9.jpg", "2025-02-01T00:00:00Z"), shot("a.jpg"),
  ];
  assert.deepEqual(names(sortByDate(photos)), ["a.jpg", "z.jpg", "sample-9.jpg", "sample-10.jpg", "b.jpg"]);
  assert.equal(photos[0].name, "b.jpg");
});

test("date ranges leave out what both ends share", () => {
  const range = (from, to) => dateRangeText(date(from), date(to));
  assert.equal(range("2026-09-04T09:00", "2026-12-21T23:59"), "4 Sep\u2009–\u200921 Dec 2026");
  assert.equal(range("2024-07-07T09:00", "2026-02-09T10:00"), "7 Jul 2024\u2009–\u20099 Feb 2026");
  assert.equal(range("2024-07-06T09:00", "2024-07-07T10:00"), "6\u2009–\u20097 Jul 2024");
  assert.equal(range("2026-12-20T00:00", "2026-12-20T23:59"), "20 Dec 2026");
  const months = (from, to) => monthRangeText(date(from), date(to));
  assert.equal(months("2025-03-14T00:00", "2026-02-09T00:00"), "March 2025\u2009–\u2009February 2026");
  assert.equal(months("2026-05-14T00:00", "2026-12-09T00:00"), "May\u2009–\u2009December 2026");
  assert.equal(months("2026-12-01T00:00", "2026-12-31T23:59"), "December 2026");
  assert.equal(momentText(date("2026-12-20T15:08")), "20 December 2026 at 15:08");
});

test("counts use words and leave out what is not there", () => {
  const image = { mediaType: "image" }, video = { mediaType: "video" };
  assert.equal(countText([image, image, video]), "2 Photos, 1 Video");
  assert.equal(countText([{}]), "1 Photo");
  assert.equal(countText([video, video]), "2 Videos");
  assert.equal(countText([]), "No Items");
});

test("the first row starts late enough to fill the last one", () => {
  assert.equal(firstRowGap(61, 5), 4);
  assert.equal(firstRowGap(60, 5), 0);
  assert.equal(firstRowGap(61, 1), 0);
  assert.equal(firstRowGap(2, 9), 7);
  assert.equal(firstRowGap(0, 5), 0);
});

test("bisect finds the first match, also at the ends and when nothing matches", () => {
  for (const first of [0, 1, 4, 7]) assert.equal(bisect(7, index => index >= first), first);
  assert.equal(bisect(0, () => true), 0);
});

test("a picture fits in a square cell and turns with it", () => {
  assert.deepEqual(fitSquare({ width: 1600, height: 1200 }), { width: 1, height: 0.75 });
  assert.deepEqual(fitSquare({ width: 1200, height: 1600 }), { width: 0.75, height: 1 });
  assert.deepEqual(fitSquare({ width: 1600, height: 1200 }, -90), { width: 0.75, height: 1 });
  assert.deepEqual(fitSquare({ width: 1600, height: 1200 }, -180), { width: 1, height: 0.75 });
  assert.deepEqual(fitSquare(undefined), { width: 1, height: 1 });
});

test("years and months hold valid catalog dates in order, with undated files first", () => {
  const files = ["unknown.jpg", "31-02-26.webp", "01-03-26-1000(2).webp", "x-12-02-2026-0123.webp", "ChatGPT Image Jul 28, 2026, 07_22_52 PM.png", "20-12-25.jpg"];
  const photos = sortByDate(files.map(name => ({ name, id: name })));
  const months = groupPeriods(photos, "months");
  assert.deepEqual(months.map(period => period.title), ["Undated", "Dec 2025", "Feb 2026", "Mar 2026", "Jul 2026"]);
  assert.deepEqual(months.map(period => period.name), ["", "20", "12", "1", "28"]);
  assert.equal(months[0].photos.length, 2);
  const years = groupPeriods(photos, "years");
  assert.deepEqual(years.map(period => period.name), ["Undated", "2025", "2026"]);
  assert.equal(years[2].photos[0].name, files[3]);
  assert.deepEqual(years.map(period => period.id), ["undated", "2025", "2026"]);
  assert.ok(months.slice(1).every(month => years.some(year => month.id.startsWith(year.id))));
});

test("the cover of a period is a favourite, else its first photo, and names the day", () => {
  const photos = [shot("a.jpg", "2026-12-19T09:00:00Z"), shot("b.mp4", "2026-12-20T09:00:00Z", { mediaType: "video" }), shot("c.jpg", "2026-12-21T09:00:00Z")];
  const cover = favourites => groupPeriods(photos, "months", new Set(favourites))[0];
  assert.equal(cover([]).cover.name, "a.jpg");
  assert.equal(cover([]).name, "19");
  assert.equal(cover(["c.jpg"]).cover.name, "c.jpg");
  assert.equal(cover(["c.jpg"]).name, "21");
  assert.equal(cover(["b.mp4"]).cover.name, "b.mp4");
  assert.equal(groupPeriods(photos.slice(1), "months", new Set())[0].cover.name, "c.jpg");
});

test("recent days are newest first and have a weekday name within a week", () => {
  const photos = sortByDate([
    shot("a.jpg", "2026-12-23T00:10:00Z"), shot("b.jpg", "2026-12-20T09:00:00Z"), shot("c.jpg", "2026-12-20T23:59:00Z"),
    shot("d.jpg", "2026-12-17T09:00:00Z"), shot("e.jpg", "2026-12-16T09:00:00Z"), shot("f.jpg", "2026-09-05T09:00:00Z"), shot("g.jpg"),
    shot("h.jpg", "2026-12-24T09:00:00Z"),
  ]);
  const days = groupDays(photos, new Date(2026, 11, 23, 1));
  assert.deepEqual(days.map(day => day.label), ["24 Dec 2026", "Wednesday", "Sunday", "Thursday", "16 Dec 2026", "5 Sep 2026"]);
  assert.deepEqual(names(days[2].photos), ["b.jpg", "c.jpg"]);
  assert.equal(days[2].id, "day:2026-12-20");
});

test("filters show favourites, one kind or one file format", () => {
  const photos = [{ id: "1", name: "a.JPG" }, { id: "2", name: "b.jpeg" }, { id: "3", name: "c.png" }, { id: "4", name: "d.mp4", mediaType: "video" }, { id: "5", name: "plain" }];
  const ids = (filter, favourites) => filterPhotos(photos, filter, new Set(favourites)).map(photo => photo.id).join("");
  assert.deepEqual(photos.map(formatOf), ["JPG", "JPG", "PNG", "MP4", ""]);
  assert.equal(ids(""), "12345");
  assert.equal(ids("favorites", ["3"]), "3");
  assert.equal(ids("photos"), "1235");
  assert.equal(ids("videos"), "4");
  assert.equal(ids("JPG"), "12");
  assert.equal(ids("PNG"), "3");
});

test("search looks at the names of photos and of their albums", () => {
  const photos = [{ name: "japan.png", sectionLabel: "Travel" }, { name: "bali.jpg", sectionLabel: "Travel" }, { name: "cat.jpg", sectionLabel: "Home" }, { name: "plain.jpg" }];
  assert.deepEqual(names(searchPhotos(photos, " JAPAN ")), ["japan.png"]);
  assert.deepEqual(names(searchPhotos(photos, "travel")), ["japan.png", "bali.jpg"]);
  assert.deepEqual(searchPhotos(photos, "zzqx"), []);
});

const clip = { id: "drive:travel/clip.mp4", name: "clip.mp4", mediaType: "video", sectionId: "travel", takenAt: "2026-03-01T12:00:00Z", uploadedAt: "2026-03-05T12:00:00Z" };
const beach = { id: "travel/beach.jpg", name: "beach.jpg", sectionId: "travel", takenAt: "2026-05-01T12:00:00Z", uploadedAt: "2026-05-01T12:00:00Z", capturedAt: "2020-05-01T12:00:00Z" };
const sunset = { id: "favorites/sunset.jpg", name: "sunset.jpg", sectionId: "favorites" };
const lists = favourites => listPhotos(
  [clip, beach, sunset],
  [{ id: "drive-photos", label: "Drive Photos", photos: [] }, { id: "favorites", label: "Favorites", photos: [sunset] }, { id: "travel", label: "Travel", photos: [clip, beach] }],
  new Set(favourites),
);

test("the library has each photo once, also when it is liked and shown in Videos", () => {
  const { all, videos, images, favorites } = lists([clip.id, sunset.id]);
  assert.deepEqual(all, [sunset, beach, clip]);
  assert.deepEqual(videos, [clip]);
  assert.deepEqual(images, [sunset, beach]);
  assert.deepEqual(favorites, [sunset, clip]);
  assert.equal(groupPeriods(all, "months").at(-1).title, "Mar 2026");
});

test("albums keep their photos, and Favorites and empty folders are no albums", () => {
  const { albums, favorites } = lists([]);
  assert.deepEqual(albums, [{ id: "section:travel", label: "Travel", photos: [beach, clip] }]);
  assert.deepEqual(favorites, []);
});

test("Recently Saved has the order of the uploads and no local files", () => {
  assert.deepEqual(lists([]).saved, [clip, beach]);
});
