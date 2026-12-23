import {
  isDriveConfigured,
  driveListUrl,
  getDriveFolderId,
  getDriveApiKey,
} from "./driveConfig.js";
import { parseTime } from "./photosViewModel.js";

const DRIVE_IMAGE_URL = "https://lh3.googleusercontent.com/d/";
const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
const DRIVE_ROOT_SECTION = { id: "drive-photos", label: "Drive Photos" };

function resolveTimes(file) {
  const capturedAt = parseTime(file.imageMediaMetadata?.time)?.toISOString() ?? null;
  const uploadedAt = parseTime(file.createdTime)?.toISOString() ?? null;
  return { capturedAt, uploadedAt, takenAt: capturedAt ?? uploadedAt };
}

function driveMediaUrl(fileId) {
  const params = new URLSearchParams({ alt: "media", key: getDriveApiKey() });
  return `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`;
}

export function mapDriveFiles(files, sectionId, sectionLabel) {
  return files
    .filter(
      (file) =>
        typeof file.mimeType === "string" &&
        (file.mimeType.startsWith("image/") || file.mimeType.startsWith("video/")),
    )
    .map((file) => {
      const mediaType = file.mimeType.startsWith("video/") ? "video" : "image";
      return {
        id: `drive:${sectionId}/${file.name}`,
        // ponytail: favorit permanen = favorites.json, bukan copy file.
        driveFileId: file.id,
        sectionId,
        sectionLabel,
        name: file.name,
        url: mediaType === "video" ? driveMediaUrl(file.id) : `${DRIVE_IMAGE_URL}${file.id}`,
        mediaType,
        ...resolveTimes(file),
      };
    })
    .sort((left, right) => {
      if (left.takenAt && right.takenAt) {
        const dateDifference = Date.parse(right.takenAt) - Date.parse(left.takenAt);
        return dateDifference || left.name.localeCompare(right.name);
      }
      if (left.takenAt) return -1;
      if (right.takenAt) return 1;
      return left.name.localeCompare(right.name);
    });
}

// ponytail: Drive folder "Favorites" dan lokal "favorites" satu identitas; lowercase saja cukup.
function normalizeDriveSectionId(name) {
  return typeof name === "string" ? name.toLowerCase() : name;
}

 function humanizeName(name) {
   return name
     .replace(/[-_]+/g, " ")
     .replace(/\b\w/g, (letter) => letter.toUpperCase());
 }

async function listChildren(fetchImpl, folderId) {
  const files = new Map();
  const seenTokens = new Set();
  let pageToken;
  do {
    const url = driveListUrl("/files", {
      q: `'${folderId}' in parents and trashed = false`,
      pageSize: "200",
      fields: "nextPageToken,files(id, name, mimeType, createdTime, imageMediaMetadata(time))",
      ...(pageToken ? { pageToken } : {}),
    });
    const response = await fetchImpl(url);
    if (!response.ok) throw new Error(`Drive list failed: ${response.status}`);
    const payload = await response.json();
    for (const file of payload.files ?? []) files.set(file.id, file);
    pageToken = payload.nextPageToken;
    if (pageToken && seenTokens.has(pageToken)) throw new Error("Repeated Drive page token");
    seenTokens.add(pageToken);
  } while (pageToken);
  return [...files.values()];
}

// ponytail: favorit permanen = satu file favorites.json di root Drive; baca anonim, tulis butuh login.
export const FAVORITES_JSON_NAME = "favorites.json";

function favoritesJsonUrl(fileId, extra = {}) {
  const params = new URLSearchParams({ ...extra, key: getDriveApiKey() });
  return `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`;
}

export function parseFavoritesJson(text) {
  try {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed?.favorites;
    if (!Array.isArray(list)) return [];
    return [...new Set(list.filter((id) => typeof id === "string" && id))];
  } catch {
    return [];
  }
}

export async function fetchDriveFavoriteIds(fetchImpl, folderId) {
  const listUrl = driveListUrl("/files", {
    q: `'${folderId}' in parents and trashed = false and name = '${FAVORITES_JSON_NAME}'`,
    pageSize: "1",
    fields: "files(id)",
  });
  const listResponse = await fetchImpl(listUrl);
  if (!listResponse.ok) return { ids: [], fileId: null };
  const [entry] = (await listResponse.json()).files ?? [];
  if (!entry?.id) return { ids: [], fileId: null };
  const fileResponse = await fetchImpl(favoritesJsonUrl(entry.id, { alt: "media" }));
  if (!fileResponse.ok) return { ids: [], fileId: entry.id };
  return { ids: parseFavoritesJson(await fileResponse.text()), fileId: entry.id };
}
export async function fetchDrivePhotos(fetchImpl = fetch) {
  if (!isDriveConfigured()) return { photos: [], sections: [], favoriteIds: [], favoritesFileId: null };
  const folderId = getDriveFolderId();
  const [children, favorites] = await Promise.all([
    listChildren(fetchImpl, folderId),
    fetchDriveFavoriteIds(fetchImpl, folderId),
  ]);
  const folders = children.filter((file) => file.mimeType === DRIVE_FOLDER_MIME);
  const rootPhotos = mapDriveFiles(children, DRIVE_ROOT_SECTION.id, DRIVE_ROOT_SECTION.label);

  const sections = new Map([[DRIVE_ROOT_SECTION.id, { ...DRIVE_ROOT_SECTION, photos: rootPhotos }]]);
  for (const folder of folders) {
    const id = normalizeDriveSectionId(folder.name);
    const label = humanizeName(folder.name);
    const files = await listChildren(fetchImpl, folder.id);
    const section = sections.get(id) ?? { id, label, photos: [] };
    section.photos.push(...mapDriveFiles(files, id, label));
    if (section.photos.length) sections.set(id, section);
  }

  const visibleSections = [...sections.values()];
  const photos = visibleSections.flatMap(section => section.photos);
  // Preserve existing favorite IDs and distinguish same-name files within an album.
  const used = new Set();
  for (const photo of photos) {
    if (used.has(photo.id)) photo.id += "#" + photo.driveFileId;
    used.add(photo.id);
  }
  return { photos, sections: visibleSections, favoriteIds: favorites.ids, favoritesFileId: favorites.fileId };
}
