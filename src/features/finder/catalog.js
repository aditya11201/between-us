import { APPS } from "@/core/constants/apps";

const metadata = {
  finder: ["12 MB", "Today"],
  safari: ["28 MB", "Today"],
  notes: ["6 MB", "Yesterday"],
  terminal: ["4 MB", "Today"],
  settings: ["8 MB", "Today"],
  music: ["45 MB", "Yesterday"],
};

export const filesystem = {
  macos: [
    { name: "Applications", type: "folder", iconType: "folder", size: "--", modified: "Today", path: "/Applications" },
    { name: "Library", type: "folder", iconType: "folder", size: "--", modified: "Today", path: "/Library" },
    { name: "System", type: "folder", iconType: "system", size: "--", modified: "Yesterday", path: "/System" },
    { name: "Users", type: "folder", iconType: "users", size: "--", modified: "Today", path: "/Users" },
    { name: "README.md", type: "file", iconType: "code", size: "4.2 KB", modified: "Today", preview: "# Between Us\n\nA personal macOS-inspired experience built with React.\n\n## Features\n- Native-like macOS interface\n- Working Finder with file preview\n- Terminal emulator\n- Notes app" },
    { name: "LICENSE", type: "file", iconType: "file", size: "1.2 KB", modified: "Yesterday", preview: "MIT License\n\nCopyright (c) 2026 Between Us..." },
  ],
  applications: APPS.map(app => {
    const [size, modified] = metadata[app.id] || ["--", "--"];
    return { name: app.name + ".app", type: "app", exec: app.id, app, size, modified };
  }),
  desktop: [
    { name: "Macintosh HD", type: "alias", iconType: "drive", size: "--", modified: "Today", target: "macos" },
    { name: "between-us", type: "folder", iconType: "folder", size: "2 KB", modified: "Just now", path: "between-us", preview: "A personal macOS-inspired experience built with React" },
    { name: "Projects", type: "folder", iconType: "folder", size: "--", modified: "2 days ago", path: "projects" },
    { name: "README.md", type: "file", iconType: "code", size: "4.2 KB", modified: "Today", preview: "# Between Us\n\nA personal macOS-inspired experience." },
  ],
  documents: [
    { name: "Projects", type: "folder", iconType: "folder", size: "--", modified: "2 days ago", path: "projects" },
    { name: "Resume.pdf", type: "file", iconType: "file", size: "128 KB", modified: "Last week", preview: "Professional experience in full-stack development..." },
    { name: "Notes.txt", type: "file", iconType: "file", size: "2 KB", modified: "Yesterday", preview: "- Coffee\n- Matcha\n- More RAM" },
  ],
  downloads: [
    { name: "between-us.zip", type: "archive", iconType: "archive", size: "8.2 MB", modified: "Today", preview: "Archive contents..." },
    { name: "wallpaper.png", type: "image", iconType: "image", size: "3.1 MB", modified: "Yesterday", preview: "macOS default wallpaper" },
  ],
  projects: [
    { name: "between-us", type: "folder", iconType: "folder", size: "--", modified: "Just now", path: "between-us" },
    { name: "portfolio", type: "folder", iconType: "folder", size: "--", modified: "3 days ago", path: "portfolio" },
  ],
  "between-us": [
    { name: "src", type: "folder", iconType: "folder", size: "--", modified: "Just now", path: "src" },
    { name: "public", type: "folder", iconType: "folder", size: "--", modified: "Just now", path: "public" },
    { name: "package.json", type: "file", iconType: "code", size: "1.2 KB", modified: "Just now", preview: JSON.stringify({ name: "between-us", version: "1.0.0" }, null, 2) },
    { name: "README.md", type: "file", iconType: "code", size: "3.4 KB", modified: "Just now", preview: "# Between Us\n\nA personal macOS-inspired experience built with React.\n\n## Attribution\nBetween Us is based on [macweb.dev](https://github.com/gaminghackintosh/macweb.dev) by gaminghackintosh." },
  ],
  portfolio: [
    { name: "index.html", type: "file", iconType: "code", size: "9 KB", modified: "3 days ago", preview: "<!DOCTYPE html>..." },
    { name: "style.css", type: "file", iconType: "code", size: "15 KB", modified: "3 days ago", preview: "body { margin: 0; }" },
  ],
  recents: [],
  network: [
    { name: "between-us.local", type: "computer", iconType: "computer", size: "--", modified: "Today" },
  ],
  icloud: [],
  shared: [],
};

export const desktopFolders = filesystem.desktop.filter(file => file.type === "folder");

export function openFolder(openApp, folder, selection) {
  openApp("finder", "Finder", { folder, selection });
}

const results = [
  ...APPS.map(app => ({ title: app.name, kind: "Application", app })),
  ...Object.entries(filesystem).flatMap(([parent, files]) => files
    .filter(file => file.type !== "app" && file.type !== "alias")
    .map(file => ({
      title: file.name,
      kind: file.type === "folder" ? "Folder" : "Document",
      folder: file.type === "folder" ? file.path.replace(/^\//, "").toLowerCase() : parent,
      selection: file.type === "folder" ? undefined : file.name,
      parent,
    }))),
];

export function searchDesktop(query) {
  const term = query.trim().toLowerCase();
  if (!term) return results.slice(0, 5);
  const rank = item => item.title.toLowerCase().indexOf(term);
  return results.filter(item => rank(item) >= 0 || (item.app?.id === "settings" && "system settings".includes(term)))
    .sort((a,b) => rank(a) - rank(b));
}
