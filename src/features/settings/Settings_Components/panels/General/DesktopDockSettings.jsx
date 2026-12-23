import { useTheme } from "@/core/providers";
import React from "react";
import { SettingsPanel, SettingsGroup, ToggleSwitch, SettingsRow } from "../../SettingsPanel";

export const DesktopDockSettings = () => {
  const { dock, setDock } = useTheme();
  const update = patch => setDock(prev => ({ ...prev, ...patch }));
  return (
  <SettingsPanel hideHeader>
    <SettingsGroup label="Dock">
      <SettingsRow label="Size">
        <div className="settings-dock-size">
          <input type="range" className="ctrl-range" aria-label="Dock size" min="36" max="68" value={dock.size} aria-valuetext={dock.size + " pixels"} onChange={e => update({ size: Number(e.target.value) })} />
          <div aria-hidden="true"><span>Small</span><output>{dock.size} px</output><span>Large</span></div>
        </div>
      </SettingsRow>
      <ToggleSwitch label="Magnification" checked={dock.magnify} onChange={e => update({ magnify: e.target.checked })} />
      <ToggleSwitch label="Automatically hide and show the Dock" checked={dock.autoHide} onChange={e => update({ autoHide: e.target.checked })} />
    </SettingsGroup>
  </SettingsPanel>
  );
};
