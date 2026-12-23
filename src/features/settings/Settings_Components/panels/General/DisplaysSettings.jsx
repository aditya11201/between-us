import React from "react";
import { useDisplaySettings } from "@/core/providers";
import { SettingsPanel, SettingsGroup, SettingsRow } from "../../SettingsPanel";

export const DisplaysSettings = () => {
  const { brightness, setBrightness } = useDisplaySettings();


  return (
    <SettingsPanel title="Displays" icon="display">
      <SettingsGroup label="Settings">
        <SettingsRow label="Brightness">
          <input type="range" className="ctrl-range" min="0" max="100" value={brightness} onChange={e => setBrightness(Number(e.target.value))} aria-label="Display brightness" />
        </SettingsRow>
        <SettingsRow label="Resolution">
          <select className="ctrl-select" disabled>
            <option value="default">Default</option>
            <option value="scaled">Scaled</option>
            <option value="low">Low Resolution</option>
          </select>
        </SettingsRow>
        <SettingsRow label="Refresh Rate">
          <select disabled className="ctrl-select">
            <option>60Hz</option>
            <option>120Hz</option>
            <option>144Hz</option>
          </select>
        </SettingsRow>
      </SettingsGroup>
    </SettingsPanel>
  );
};
