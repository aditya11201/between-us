import { filterPhotoSections } from "./photoSelectionModel.js";

const SECTION_VIEW_ALIASES = {
  favorites: "favorites",
  videos: "videos",
};

export function getPhotoSectionId(activeView) {
  if (activeView.startsWith("section:")) {
    return activeView.slice("section:".length);
  }

  return SECTION_VIEW_ALIASES[activeView] ?? null;
}

const months = "January February March April May June July August September October November December".split(" ");

// The catalog stores DD-MM-YY[-HHMM] and named image export dates in filenames.
function catalogDate({ name, takenAt }) {
  if (takenAt && Number.isFinite(Date.parse(takenAt))) return new Date(takenAt);
  const numeric = name.match(/(?:^|[- ])(\d{2})-(\d{2})-(\d{4}|\d{2})(?:-(\d{2})(\d{2}))?(?:\(\d+\))?\.\w+$/);
  const named = name.match(/^ChatGPT Image ([A-Z][a-z]{2}) (\d{1,2}), (\d{4}),/);
  if (!numeric && !named) return null;
  const day = Number(numeric ? numeric[1] : named[2]);
  const month = numeric ? Number(numeric[2]) - 1 : months.findIndex(m => m.startsWith(named[1]));
  const year = Number((numeric ?? named)[3].padStart(4, "20"));
  const date = new Date(Date.UTC(year, month, day, numeric?.[4] ?? 0, numeric?.[5] ?? 0));
  return date.getUTCMonth() === month && date.getUTCDate() === day ? date : null;
}

export function getVisiblePhotoSections(activeView, sections, query, timeline = "all", format = "") {
  const matching = filterPhotoSections(sections, query);
  const visible = format ? matching.map(section => ({
    ...section,
    photos: section.photos.filter(photo => photo.name.toLowerCase().endsWith("." + format)),
  })).filter(section => section.photos.length) : matching;

  if (activeView === "collections") return visible;
  if (activeView !== "library") {
    const sectionId = getPhotoSectionId(activeView);
    return visible.filter(section => section.id === sectionId);
  }
  // A favorite or video also appears in its source album. Keep a single timeline entry.
  const library = visible.map(section => ({
    ...section,
    photos: section.photos.filter(photo => !photo.sectionId || photo.sectionId === section.id),
  })).filter(section => section.photos.length);
  if (timeline === "all") return library;

  const grouped = new Map();
  const entries = library.flatMap(section => section.photos.map(photo => ({ photo, date: catalogDate(photo) })));
  entries.sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));
  for (const { photo, date } of entries) {
    const year = date?.getUTCFullYear();
    const label = !date ? "Undated" : timeline === "years" ? String(year) : `${months[date.getUTCMonth()]} ${year}`;
    const id = label.replace(" ", "-");
    if (!grouped.has(id)) grouped.set(id, { id, label, photos: [] });
    grouped.get(id).photos.push(photo);
  }
  return [...grouped.values()];
}
