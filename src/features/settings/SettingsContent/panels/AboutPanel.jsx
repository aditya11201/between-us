import React, { memo } from "react";
import { SettingsPanel } from "@/features/settings/Settings_Components/SettingsPanel";
import macOS26Tahoe from "@/assets/images/logo/MacOS_Tahoe_Logo.png";

import AppleIcon from "@/ui/AppleIcon";

const ChevronIcon = () => (
  <svg width="7" height="12" viewBox="0 0 7 12" fill="none">
    <path d="M1 1l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const SpecRow = ({ label, value, actionable = false, onClick }) => (
  <div className="sr-row">
    <div className="sr-left">
      <span className="sr-label">{label}</span>
    </div>
    <div className="sr-right">
      {actionable ? (
        <button className="spec-action" onClick={onClick}>
          <span>{value}</span>
          <ChevronIcon />
        </button>
      ) : (
        <span className="sr-value">{value}</span>
      )}
    </div>
  </div>
);

export const AboutPanel = memo(({ storageOnly = false }) => {
  const handleSerialClick = () => {
    navigator.clipboard?.writeText("HACKW192K98X");
  };

  if (storageOnly) return <SettingsPanel hideHeader><div className="about-panel"><Storage /></div></SettingsPanel>;
  return (
    <SettingsPanel title="About" hideHeader>
      <div className="about-panel">

        {/* ── Hero ── */}
        <div className="about-hero">
          <div className="about-icon-bg">
            <AppleIcon size={40} />
          </div>
          <div className="about-hero-text">
            <h1 className="about-title">Between Us</h1>
            <p className="about-subtitle">A personal macOS-inspired experience</p>
          </div>
        </div>

        {/* ── Specifications ── */}
        <div className="sg-wrapper">
          <div className="sg-card">
            <SpecRow label="Chip" value="Apple M3 Max (Virtual 16-Core)" />
            <div className="sg-divider" />
            <SpecRow label="Memory" value="16 GB LPDDR5X" />
            <div className="sg-divider" />
            <SpecRow label="Startup Disk" value="Macintosh HD" />
            <div className="sg-divider" />
            <SpecRow
              label="Serial Number"
              value="HACKW192K98X"
              actionable
              onClick={handleSerialClick}
            />
          </div>
        </div>

        {/* ── macOS Version ── */}
        <div className="sg-wrapper">
          <div className="sg-label">Operating System</div>
          <div className="sg-card">
            <div className="os-row">
              <div className="os-row-left">
                <div className="os-icon">
                  <img src={macOS26Tahoe} alt="macOS Tahoe" className="os-icon-img" />
                </div>
                <div className="os-info">
                  <div className="os-name-row">
                    <span className="os-name">macOS Tahoe</span>
                    <span className="os-version">Version 26.0.1</span>
                  </div>
                  <span className="os-build">Build 23A344</span>
                </div>
              </div>
              <button className="apple-btn-secondary">Software Update…</button>
            </div>
          </div>
        </div>

        <Storage />

        {/* ── Footer ── */}
        <div className="about-footer">
          <div className="footer-links">
            <button className="footer-link">System Report…</button>
            <span className="footer-divider" />
            <button className="footer-link">License Agreement</button>
          </div>
          <p className="footer-copyright">™ &amp; © 1983–2026 Apple Inc. All rights reserved.</p>
          <p className="footer-disclaimer">
            Between Us is a fan project and is not affiliated with Apple Inc.
          </p>
        </div>

      </div>
    </SettingsPanel>
  );
});


function Storage() {
  return (
    <div className="sg-wrapper">
      <div className="sg-label">Storage</div>
      <div className="sg-card">
        <div className="storage-row">
          <div className="storage-header">
            <span className="storage-name">Macintosh HD</span>
            <span className="storage-capacity">342 GB available of 512 GB</span>
          </div>
          <div className="storage-bar">
            <div className="storage-bar-fill" style={{ width: "33%" }} />
          </div>
          <div className="storage-legend">
            <div className="legend-item">
              <span className="legend-dot system" />
              <span>System</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot available" />
              <span>Available</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
