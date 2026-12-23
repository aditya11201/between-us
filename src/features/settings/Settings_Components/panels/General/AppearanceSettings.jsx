import { useTheme } from "@/core/providers";
import React from "react";
import { SettingsPanel } from "../../SettingsPanel";
import { SettingsGroup } from "../../SettingsPanel";
import { SettingsRow } from "../../SettingsPanel";
import { ToggleSwitch } from "../../SettingsPanel";

const ACCENT_COLORS = [
  { id: "blue",   hex: "#007aff", label: "Blue"   },
  { id: "purple", hex: "#af52de", label: "Purple" },
  { id: "pink",   hex: "#ff375f", label: "Pink"   },
  { id: "red",    hex: "#ff3b30", label: "Red"    },
  { id: "orange", hex: "#ff9500", label: "Orange" },
  { id: "yellow", hex: "#ffcc00", label: "Yellow" },
  { id: "green",  hex: "#34c759", label: "Green"  },
  { id: "gray",   hex: "#8e8e93", label: "Graphite"},
];

export const AppearanceSettings = () => {
  const {
    appearance, setAppearance, accent, setAccent,
    reduceMotion, setReduceMotion, showScrollbars, setShowScrollbars,
  } = useTheme();

  return (
    <SettingsPanel hideHeader>
      <SettingsGroup>
        <SettingsRow label="Appearance">
          <div className="appearance-mode-picker">
            {["auto", "light", "dark"].map(mode => (
              <button
                key={mode} aria-pressed={appearance === mode}
                className={`mode-btn${appearance === mode ? " mode-btn--active" : ""}`}
                onClick={() => setAppearance(mode)}
              >
                <span className={`mode-icon mode-icon--${mode}`} />
                <span className="mode-label">{mode.charAt(0).toUpperCase() + mode.slice(1)}</span>
              </button>
            ))}
          </div>
        </SettingsRow>
      </SettingsGroup>

      {/* Accent color */}
      <SettingsGroup label="Theme">
        <SettingsRow label="Color">
          <div className="accent-palette">
            {ACCENT_COLORS.map(c => (
              <button
                key={c.id}
                aria-label={c.label} title={c.label} aria-pressed={accent === c.hex}
                className={`accent-swatch${accent === c.hex ? " accent-swatch--active" : ""}`}
                style={{ background: c.hex }}
                onClick={() => setAccent(c.hex)}
              />
            ))}
          </div>
        </SettingsRow>
      </SettingsGroup>

      {/* Accessibility */}
      <SettingsGroup label="Accessibility">
        <ToggleSwitch
          label="Reduce Motion"
          description="Limits the use of motion effects"
          checked={reduceMotion}
          onChange={e => setReduceMotion(e.target.checked)}
        />
        <SettingsRow label="Show Scroll Bars">
          <select
            className="ctrl-select"
            aria-label="Show Scroll Bars" value={showScrollbars}
            onChange={e => setShowScrollbars(e.target.value)}
          >
            <option value="automatic">Automatically</option>
            <option value="scrolling">When Scrolling</option>
            <option value="always">Always</option>
          </select>
        </SettingsRow>
      </SettingsGroup>
    </SettingsPanel>
  );
};