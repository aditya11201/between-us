import { matchesQuery } from "../../utils/search.js";

const MONTHS = "January February March April May June July August September October November December".split(" ");
const WEEKDAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const DAY = 24 * 60 * 60 * 1000;
// macOS puts thin spaces around the dash.
const DASH = "\u2009–\u2009";

// Cameras write "2026:05:14 10:20:30", without a time zone.
export function parseTime(text) {
  if (typeof text !== "string") return null;
  const [, year, month, day, time = "00:00"] = text.match(/^(\d{4}):(\d\d):(\d\d)(?: (\d\d:\d\d(?::\d\d)?))?$/) ?? [];
  const date = new Date(year ? `${year}-${month}-${day}T${time}Z` : text);
  return Number.isNaN(date.getTime()) ? null : date;
}

// The catalog has DD-MM-YY[-HHMM] and named image export dates in file names.
function nameDate(name) {
  const numeric = name.match(/(?:^|[- ])(\d{2})-(\d{2})-(\d{4}|\d{2})(?:-(\d{2})(\d{2}))?(?:\(\d+\))?\.\w+$/);
  const named = name.match(/^ChatGPT Image ([A-Z][a-z]{2}) (\d{1,2}), (\d{4}),/);
  if (!numeric && !named) return null;
  const day = Number(numeric ? numeric[1] : named[2]);
  const month = numeric ? Number(numeric[2]) - 1 : MONTHS.findIndex(item => item.startsWith(named[1]));
  const year = Number((numeric ?? named)[3].padStart(4, "20"));
  const date = new Date(Date.UTC(year, month, day, numeric?.[4] ?? 0, numeric?.[5] ?? 0));
  return date.getUTCMonth() === month && date.getUTCDate() === day ? date : null;
}

// `takenAt` is the upload time when there is no capture time, so a date in the name goes first.
export function photoDate({ name, capturedAt, takenAt }) {
  return parseTime(capturedAt) ?? nameDate(name) ?? parseTime(takenAt);
}

function sortByTime(photos, timeOf) {
  return photos
    .map(photo => ({ photo, time: timeOf(photo)?.getTime() ?? -Infinity }))
    .sort((a, b) => (a.time === b.time ? a.photo.name.localeCompare(b.photo.name, "en", { numeric: true }) : a.time - b.time))
    .map(({ photo }) => photo);
}

// Oldest first. Photos without a date come before the oldest.
export function sortByDate(photos) {
  return sortByTime(photos, photoDate);
}

const dateParts = (date, months) => [date.getUTCDate(), months[date.getUTCMonth()], date.getUTCFullYear()];
const SHORT_MONTHS = MONTHS.map(month => month.slice(0, 3));

// Writes the start only as far as it differs from the end: "4 Sep – 21 Dec 2026".
function rangeText(from, to) {
  let same = 0;
  while (same < to.length && from.at(-1 - same) === to.at(-1 - same)) same++;
  const start = from.slice(0, from.length - same).join(" ");
  return start ? `${start}${DASH}${to.join(" ")}` : to.join(" ");
}

export const dayText = date => dateParts(date, SHORT_MONTHS).join(" ");
export const dateRangeText = (from, to) => rangeText(dateParts(from, SHORT_MONTHS), dateParts(to, SHORT_MONTHS));
export const monthRangeText = (from, to) => rangeText(dateParts(from, MONTHS).slice(1), dateParts(to, MONTHS).slice(1));
export const momentText = date => `${dateParts(date, MONTHS).join(" ")} at ${date.toISOString().slice(11, 16)}`;

export const isVideo = photo => photo.mediaType === "video";
export const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function countText(photos) {
  const videos = photos.filter(isVideo).length;
  const images = photos.length - videos;
  return [images && plural(images, "Photo"), videos && plural(videos, "Video")].filter(Boolean).join(", ") || "No Items";
}

// Dates of sorted photos. Undated ones stand before the others.
export function photoRange(photos, text) {
  const dates = photos.map(photoDate).filter(Boolean);
  return dates.length ? text(dates[0], dates.at(-1)) : "";
}

// Covers show the newest picture. A video only when there is nothing else, because it loads slowly.
export const newestPhoto = photos => photos.findLast(photo => !isVideo(photo)) ?? photos.at(-1);

export const firstRowGap = (count, columns) => (columns - count % columns) % columns;

// The first index that passes. Every index after it must pass too.
export function bisect(count, test) {
  let low = 0;
  let high = count;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (test(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}

// The drawn size of a picture in a square with sides of 1.
export function fitSquare(size, rotation = 0) {
  if (!size) return { width: 1, height: 1 };
  const ratio = rotation % 180 ? size.height / size.width : size.width / size.height;
  return { width: Math.min(1, ratio), height: Math.min(1, 1 / ratio) };
}

// Map.groupBy needs Safari 17.4.
function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (groups.has(key)) groups.get(key).push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export function groupPeriods(photos, unit, favoriteIds) {
  const groups = groupBy(photos,photo => photoDate(photo)?.toISOString().slice(0, unit === "years" ? 4 : 7) ?? "undated");
  return [...groups].map(([id, items]) => {
    const images = items.filter(photo => !isVideo(photo));
    const cover = items.find(photo => favoriteIds?.has(photo.id)) ?? images[0] ?? items[0];
    const [day, month, year] = id === "undated" ? [""] : dateParts(photoDate(cover), SHORT_MONTHS);
    const title = month ? `${month} ${year}` : "Undated";
    return { id, title, name: unit === "months" ? String(day) : String(year ?? title), photos: items, cover };
  });
}

// Photo dates are the time on the camera's clock, so they compare with this computer's calendar.
export function groupDays(photos, now) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY;
  const groups = groupBy(photos.filter(photoDate),photo => photoDate(photo).toISOString().slice(0, 10));
  return [...groups].reverse().map(([id, items]) => {
    const date = new Date(id);
    const age = today - date / DAY;
    return { id: `day:${id}`, label: age >= 0 && age < 7 ? WEEKDAYS[date.getUTCDay()] : dayText(date), photos: items };
  });
}

export function formatOf({ name }) {
  return name.match(/\.(\w+)$/)?.[1].toUpperCase().replace("JPEG", "JPG") ?? "";
}

// `filter` is "favorites", "photos", "videos" or a file format such as "JPG".
export function filterPhotos(photos, filter, favoriteIds) {
  switch (filter) {
    case "": return photos;
    case "favorites": return photos.filter(photo => favoriteIds?.has(photo.id));
    case "photos": return photos.filter(photo => !isVideo(photo));
    case "videos": return photos.filter(isVideo);
    default: return photos.filter(photo => formatOf(photo) === filter);
  }
}

export function searchPhotos(photos, query) {
  return photos.filter(photo => matchesQuery(photo.name, query) || matchesQuery(photo.sectionLabel, query));
}

export function listPhotos(catalog, sections, favoriteIds) {
  const all = sortByDate(catalog);
  return {
    all,
    favorites: filterPhotos(all, "favorites", favoriteIds),
    videos: filterPhotos(all, "videos"),
    images: filterPhotos(all, "photos"),
    saved: sortByTime(all.filter(photo => photo.uploadedAt), photo => parseTime(photo.uploadedAt)),
    // The folder "Favorites" is not an album. Its photos are favourites.
    albums: sections.filter(section => section.id !== "favorites" && section.photos.length)
      .map(({ id, label, photos }) => ({ id: `section:${id}`, label, photos: sortByDate(photos) })),
  };
}
