// ponytail: satu identitas favorit ("favorites"): folder Drive + favorites.json + like lokal.
export const FAVORITES_SECTION_ID = "favorites";

// ponytail: section id sama (lokal "favorites" + Drive "Favorites") digabung, bukan double section.
export function mergePhotoLibrary(local, drive) {
  const sections = local.sections.map((section) => ({ ...section, photos: [...section.photos] }));
  for (const section of drive.sections) {
    const existing = sections.find((item) => item.id === section.id);
    if (existing) {
      const knownIds = new Set(existing.photos.map((photo) => photo.id));
      existing.photos = [...existing.photos, ...section.photos.filter((photo) => !knownIds.has(photo.id))];
    } else sections.push({ ...section, photos: [...section.photos] });
  }
  return {
    catalog: [...local.catalog, ...drive.photos],
    sections,
  };
}

// ponytail: favorit permanen = favorites.json, tidak ada flag per foto.
