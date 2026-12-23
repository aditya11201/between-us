import { useState } from "react";
import * as shared from "@/ui/Menu.jsx";
import { NotesIcon } from "./MusicIcons.jsx";

// The menus of Music are red under the pointer.
export const useMenu = () => shared.useMenu("music-menu");
export const MenuButton = props => <shared.MenuButton menuClass="music-menu" {...props} />;

export function Artwork({ src, className = "" }) {
  const [failed, setFailed] = useState(null);
  return (
    <div className={`music-art ${className}`}>
      {src && src !== failed
        ? <img src={src} alt="" draggable={false} onError={() => setFailed(src)} />
        : <NotesIcon />}
    </div>
  );
}

export function MusicEmpty({ Icon, message, children }) {
  return (
    <div className="music-search-empty" role="status">
      {Icon && <Icon />}
      <h1>{message}</h1>
      {children && <p>{children}</p>}
    </div>
  );
}
