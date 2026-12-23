import { historyFor } from "../../core/navigation.js";

export const emptySelection = { anchor: null, focus: null, names: [] };

export function createTab(id, folder = "recents") {
  return { id, history: historyFor(folder), query: "", selection: emptySelection, sort: null, viewMode: "list" };
}

export function selectFile(selection, orderedNames, name, { shiftKey, metaKey, ctrlKey } = {}) {
  const index = orderedNames.indexOf(name);
  if (index < 0) return selection;
  const anchorIndex = orderedNames.indexOf(selection.anchor);
  if (shiftKey && anchorIndex >= 0) {
    const names = orderedNames.slice(Math.min(anchorIndex, index), Math.max(anchorIndex, index) + 1);
    return { anchor: selection.anchor, focus: name, names };
  }
  if (metaKey || ctrlKey) {
    const names = orderedNames.filter(item => selection.names.includes(item) !== (item === name));
    if (!names.length) return emptySelection;
    const focus = names.includes(name) ? name : names.at(-1);
    return { anchor: focus, focus, names };
  }
  return { anchor: name, focus: name, names: [name] };
}

const recency = ["Last week", "3 days ago", "2 days ago", "Yesterday", "Today", "Just now"];
export const kind = file => ({ app: "Application", folder: "Folder", alias: "Alias" }[file.type] || "Document");

function sortValue(file, key) {
  if (key === "modified") return recency.indexOf(file.modified);
  if (key === "kind") return kind(file);
  if (key === "size") {
    const [number, unit] = (file.size || "--").split(" ");
    return Number(number) * ({ KB: 1000, MB: 1e6, GB: 1e9 }[unit] || 1) || 0;
  }
  return file.name;
}

export function sortFiles(files, sort) {
  if (!sort) return files;
  return [...files].sort((a, b) => {
    const x = sortValue(a, sort.key);
    const y = sortValue(b, sort.key);
    const order = typeof x === "number" ? x - y : x.localeCompare(y, undefined, { numeric: true });
    return sort.descending ? -order : order;
  });
}
