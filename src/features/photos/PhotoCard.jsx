import { memo } from "react";
import { PhotoMedia, useMediaSize } from "./PhotoMedia";
import { HeartFillIcon, HeartIcon } from "./PhotosSymbols";
import { fitSquare } from "./photosViewModel.js";

function lengthText(duration) {
  const seconds = Math.round(duration);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export const PhotoCard = memo(function PhotoCard({
  photo, selected, favorite = false, rotation = 0, onToggle, onToggleFavorite, onDoubleClick, onContextMenu,
}) {
  const [size, measure] = useMediaSize(photo.url);
  const drawn = fitSquare(size, rotation);
  const HeartSymbol = favorite ? HeartFillIcon : HeartIcon;
  return (
    <div className="photos-card-wrap" style={{ "--w": drawn.width, "--h": drawn.height }}>
      <button
        type="button"
        className={`photos-card${selected ? " photos-card--selected" : ""}`}
        aria-pressed={selected}
        aria-label={photo.name}
        data-photo-id={photo.id}
        onContextMenu={event => onContextMenu?.(event, photo)}
        onClick={event => onToggle(photo.id, event.metaKey || event.ctrlKey, event.shiftKey)}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onDoubleClick(photo);
          }
        }}
        onDoubleClick={event => {
          event.stopPropagation();
          onDoubleClick(photo);
        }}
      >
        <span className="photos-card__picture">
          <PhotoMedia photo={photo} rotation={rotation} alt={photo.name} onMeasure={measure} />
          {Number.isFinite(size?.duration) && <span className="photos-card__length">{lengthText(size.duration)}</span>}
        </span>
      </button>
      {onToggleFavorite && (
        <button
          type="button"
          className={`photos-card__favorite${favorite ? " photos-card__favorite--active" : ""}`}
          aria-pressed={favorite}
          aria-label={`${favorite ? "Unlike" : "Like"} ${photo.name}`}
          title={favorite ? "Unlike" : "Like"}
          onClick={() => onToggleFavorite(photo.id)}
        >
          <HeartSymbol />
        </button>
      )}
    </div>
  );
});
