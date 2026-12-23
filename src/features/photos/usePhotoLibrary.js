import { useEffect, useMemo, useState } from "react";
import { photoCatalog, photoSections } from "./photoCatalog.js";
import { fetchDrivePhotos } from "./drivePhotos.js";
import { isDriveConfigured } from "./driveConfig.js";
import { FAVORITES_SECTION_ID, mergePhotoLibrary, withVirtualFavorites, withVirtualMediaViews } from "./photoLibraryModel.js";
import { loadFavoriteIds, toggleFavoriteId } from "./photoFavoritesModel.js";
const emptyDrive = { photos: [], sections: [], favoriteIds: [] };

export function usePhotoLibrary() {
  const [attempt, setAttempt] = useState(0);
  const [driveResult, setDriveResult] = useState(null);
  const [status, setStatus] = useState(isDriveConfigured() ? "loading" : "local");
  // ponytail: ♥ = lokal sementara; permanen = folder favorites + favorites.json (edit via Drive UI).
  const [likedIds, setLikedIds] = useState(() => loadFavoriteIds());

  useEffect(() => {
    if (!isDriveConfigured()) return undefined;

    const controller = new AbortController();
    const { signal } = controller;
    setStatus("loading");
    fetchDrivePhotos(url => fetch(url, { signal }))
      .then(result => {
        if (signal.aborted) return;
        setDriveResult(result);
        setStatus("ready");
      })
      .catch(() => {
        if (!signal.aborted) setStatus("error");
      });

    return () => controller.abort();
  }, [attempt]);

  // Keep the last complete snapshot visible during a refresh or outage.
  const driveData = driveResult ?? emptyDrive;
  const merged = useMemo(
    () => mergePhotoLibrary({ catalog: photoCatalog, sections: photoSections }, driveData),
    [driveData],
  );
  // ponytail: permanen (folder + favorites.json) menang atas lokal; unlike lokal tak bisa hapus permanen.
  const effectiveFavorites = useMemo(() => {
    const seeded = new Set(likedIds);
    for (const section of merged.sections) {
      if (section.id !== FAVORITES_SECTION_ID) continue;
      for (const photo of section.photos) seeded.add(photo.id);
    }
    for (const id of driveData.favoriteIds ?? []) seeded.add(id);
    return seeded;
  }, [merged.sections, likedIds, driveData.favoriteIds]);
  const sections = useMemo(
    () => withVirtualMediaViews(withVirtualFavorites(merged.sections, effectiveFavorites)),
    [merged.sections, effectiveFavorites],
  );
  return {
    catalog: merged.catalog,
    sections,
    status,
    refresh: () => setAttempt(n => n + 1),
    favoriteIds: effectiveFavorites,
    // ponytail: tanpa login — ♥ cuma lokal sementara; permanen via folder/JSON di Drive UI.
    toggleFavorite: (photoId) => setLikedIds((current) => toggleFavoriteId(current, photoId)),
  };
}
