import { memo } from "react";
import { PhotoCard } from "./PhotoCard";
import { firstRowGap } from "./photosViewModel.js";

// `fillEnd` leaves the gap in the first row, so that the last row is full.
export const PhotoGrid = memo(function PhotoGrid({
  label, photos, columns, square, fillEnd, selectedIds, favoriteIds, rotations, onToggle, onToggleFavorite, onOpen, onMenu,
}) {
  return (
    <div className="photos-grid" data-rows="" data-square={square ? "" : undefined} role="group" aria-label={label}
      style={{ "--columns": columns, "--start": fillEnd ? firstRowGap(photos.length, columns) + 1 : 1 }}
      // Safari leaves clicked buttons unfocused. Keep keyboard navigation on the card.
      onClickCapture={event => event.target.closest(".photos-card")?.focus({ preventScroll: true })}>
      {photos.map(photo => (
        <PhotoCard
          key={photo.id}
          photo={photo}
          selected={selectedIds.has(photo.id)}
          favorite={favoriteIds?.has(photo.id)}
          rotation={rotations?.get(photo.id)}
          onToggle={onToggle}
          onToggleFavorite={onToggleFavorite}
          onDoubleClick={onOpen}
          onContextMenu={onMenu}
        />
      ))}
    </div>
  );
});
