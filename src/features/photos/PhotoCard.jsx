import { FiHeart } from "react-icons/fi";

export function PhotoCard({ photo, selected, favorite, onToggle, onToggleFavorite, onDoubleClick, onContextMenu }) {
  const isVideo = photo.mediaType === "video";
  return (
    <div className={`photos-card-wrap${favorite ? " photos-card-wrap--favorite" : ""}`}>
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
        onDoubleClick={(event) => {
          event.stopPropagation();
          onDoubleClick(photo);
        }}
      >
        {isVideo ? (
          <video
            src={photo.url}
            width="140"
            height="140"
            muted
            playsInline
            preload="metadata"
            aria-hidden="true"
          />
        ) : (
          <img
            src={photo.url}
            alt={photo.name}
            width="140"
            height="140"
            loading="lazy"
            decoding="async"
          />
        )}
        <span className="photos-card__caption">{photo.name}</span>
      </button>
      {typeof onToggleFavorite === "function" && (
          <button
            type="button"
            className={`photos-card__favorite${favorite ? " photos-card__favorite--active" : ""}`}
            aria-pressed={favorite === true}
            aria-label={favorite ? `Unlike ${photo.name}` : `Like ${photo.name}`}
            title={favorite ? "Unlike" : "Like"}
            onClick={(event) => {
              event.stopPropagation();
              onToggleFavorite(photo.id);
            }}
          >
            <FiHeart aria-hidden="true" />
          </button>
      )}
    </div>
  );
}
