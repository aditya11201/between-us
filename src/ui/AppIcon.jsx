import { useId } from "react";
import { AssetIcon } from "./AssetIcon";
import { PhotosIcon } from "@/features/photos/PhotosIcon";
import { MailIcon } from "@/features/mail/MailIcon";

// The default Tahoe icon set keeps its full colour even on a dark desktop.
export function AppIcon({ app, size = 46 }) {
  const gradient = useId();
  if (app.id === "terminal") return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x2="0" y2="1">
          <stop stopColor="#3a3a3e" />
          <stop offset="1" stopColor="#111114" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="15" fill={`url(#${gradient})`} stroke="#ffffff70" />
      <path d="m12 15 10 5.5L12 26" fill="none" stroke="#fafafa" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 32h11" stroke="#888" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
  if (app.id === "photos") return <PhotosIcon size={size} />;
  if (app.id === "mail") return <MailIcon size={size} />;
  if (app.id === "preview") return (
    <span className="preview-glyph" style={{ width: size, height: size }} aria-hidden="true">
      <span />
    </span>
  );
  return (
    <AssetIcon path={app.iconPathLight || app.iconPath} fallback={app.icon}
      size={size} alt={app.name} />
  );
}
