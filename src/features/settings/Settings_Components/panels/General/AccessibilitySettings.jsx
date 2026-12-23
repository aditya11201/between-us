import React from "react";
import { useTheme } from "@/core/providers";
import { SettingsPanel, SettingsGroup, ToggleSwitch } from "../../SettingsPanel";

export const AccessibilitySettings = () => {
  const { reduceMotion, setReduceMotion } = useTheme();
  return (
    <SettingsPanel title="Accessibility" icon="accessibility">
      <SettingsGroup label="Vision">
        <ToggleSwitch label="VoiceOver" checked={false} onChange={() => {}} />
        <ToggleSwitch label="Zoom" checked={false} onChange={() => {}} />
        <ToggleSwitch label="Reduce Motion" checked={reduceMotion}
          onChange={event => setReduceMotion(event.target.checked)} />
      </SettingsGroup>
      <SettingsGroup label="Hearing">
        <ToggleSwitch label="Sound Recognition" checked={false} onChange={() => {}} />
      </SettingsGroup>
      <SettingsGroup label="Motor">
        <ToggleSwitch label="Pointer Control" checked={false} onChange={() => {}} />
      </SettingsGroup>
    </SettingsPanel>
  );
};
