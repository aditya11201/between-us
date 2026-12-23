import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { WALLPAPERS } from "@/core/constants/wallpapers";

const ThemeContext = createContext(null);


function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Session only. */ }
}

export function ThemeProvider({ children }) {
  const [appearance, setAppearance] = useState(() => {
    const mode = read("theme");
    return ["auto", "light"].includes(mode) ? mode : "dark";
  });
  const [systemLight, setSystemLight] = useState(() => window.matchMedia?.("(prefers-color-scheme: light)").matches);
  const [accent, setAccent] = useState("#007aff");
  const [reduceMotion, setReduceMotion] = useState(() => read("between-us.reduceMotion") === "true");
  useEffect(() => save("between-us.reduceMotion", String(reduceMotion)), [reduceMotion]);
  const [showScrollbars, setShowScrollbars] = useState("automatic");
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--desktop-accent", accent);
    root.classList.toggle("reduce-motion", reduceMotion);
    root.dataset.scrollbars = showScrollbars;
  }, [accent, reduceMotion, showScrollbars]);
  const [wallpaperId, setWallpaperId] = useState(() => read("between-us.wallpaper"));
  const [dock, setDock] = useState(() => {
    let saved;
    try { saved = JSON.parse(read("between-us.dock")); } catch { /* Use defaults. */ }
    return {
      size: Number.isInteger(saved?.size) && saved.size >= 36 && saved.size <= 68 ? saved.size : 46,
      autoHide: saved?.autoHide === true,
      magnify: saved?.magnify !== false,
    };
  });
  const isLightTheme = appearance === "auto" ? Boolean(systemLight) : appearance === "light";
  const wallpaper = WALLPAPERS.find(w => w.id === wallpaperId) ||
    WALLPAPERS.find(w => w.id === "custom_between_us");

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-color-scheme: light)");
    const update = () => setSystemLight(query.matches);
    query?.addEventListener("change", update);
    return () => query?.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark-theme", !isLightTheme);
    document.documentElement.classList.toggle("light-theme", isLightTheme);
    save("theme", appearance);
  }, [appearance, isLightTheme]);
  useEffect(() => save("between-us.dock", JSON.stringify(dock)), [dock]);
  const setWallpaper = useCallback(wp => {
    setWallpaperId(wp.id);
    save("between-us.wallpaper", wp.id);
  }, []);
  const value = useMemo(() => ({
    isLightTheme, appearance, setAppearance, accent, setAccent, reduceMotion, setReduceMotion, showScrollbars, setShowScrollbars,
    toggleTheme: () => setAppearance(isLightTheme ? "dark" : "light"),
    setTheme: light => setAppearance(light ? "light" : "dark"),
    wallpaper, wallpaperId: wallpaper.id, setWallpaper, dock, setDock,
  }), [isLightTheme, appearance, wallpaper, setWallpaper, dock, accent, reduceMotion, showScrollbars]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
