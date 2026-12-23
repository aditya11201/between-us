import React, { useState } from "react";
import { FiClock, FiGlobe, FiHardDrive, FiInfo, FiChevronRight } from "react-icons/fi";
import { SettingsPanel, SettingsGroup, SettingsRow, ToggleSwitch } from "../../SettingsPanel";

const languages = { en: "English", id: "Bahasa Indonesia", ru: "Русский", es: "Español", de: "Deutsch" };
const zones = ["UTC", "America/New_York", "Europe/Moscow", "Asia/Tokyo", "Asia/Jakarta"];
const links = [
  ["about", "About", FiInfo],
  ["storage", "Storage", FiHardDrive],
  ["time", "Date & Time", FiClock],
  ["region", "Language & Region", FiGlobe],
];

function readFormats() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem("between-us.formats")); } catch { /* Use defaults. */ }
  return {
    language: Object.hasOwn(languages, saved?.language) ? saved.language : "en",
    zone: zones.includes(saved?.zone) ? saved.zone : "UTC",
    automatic: saved?.automatic !== false,
  };
}

export function GeneralSettings({ panel, onNavigate }) {
  const [formats, setFormats] = useState(readFormats);
  const { language, zone, automatic } = formats;
  function change(patch) {
    const next = { ...formats, ...patch };
    setFormats(next);
    try { localStorage.setItem("between-us.formats", JSON.stringify(next)); } catch { /* Session only. */ }
  }
  const timeZone = automatic ? Intl.DateTimeFormat().resolvedOptions().timeZone : zone;
  const example = new Date().toLocaleString(language, { timeZone, dateStyle: "long", timeStyle: "short" });

  return (
    <SettingsPanel hideHeader>
      {panel === "time" ? (
        <SettingsGroup footer="Time zone for the simulated date and time preview.">
          <ToggleSwitch label="Set Time Zone Automatically" checked={automatic}
            onChange={e => change({ automatic: e.target.checked })} />
          <SettingsRow label="Time Zone">
            <select className="ctrl-select" aria-label="Time Zone" disabled={automatic} value={timeZone}
              onChange={e => change({ zone: e.target.value })}>
              {[...new Set([...zones, timeZone])].map(name => <option key={name}>{name}</option>)}
            </select>
          </SettingsRow>
          <SettingsRow label="Preview" value={example} />
        </SettingsGroup>
      ) : panel === "region" ? (
        <SettingsGroup footer="Language for the simulated date and time preview.">
          <SettingsRow label="Language">
            <select className="ctrl-select" aria-label="Language" value={language}
              onChange={e => change({ language: e.target.value })}>
              {Object.entries(languages).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </SettingsRow>
          <SettingsRow label="Preview" value={example} />
        </SettingsGroup>
      ) : (
        <SettingsGroup>
          {links.map(([id, label, Icon]) => (
            <button className="settings-link" key={id} onClick={() => onNavigate(id)}>
              <Icon aria-hidden="true" />{label}<FiChevronRight aria-hidden="true" />
            </button>
          ))}
        </SettingsGroup>
      )}
    </SettingsPanel>
  );
}
