import { BackIcon, ForwardIcon } from "@/ui/icons.jsx";
import { MediaVideo } from "./MediaVideo";
import { PanImage } from "./PanImage";
import { mediaSizes } from "./PhotoMedia";
import { VideoIcon } from "./PhotosSymbols";
import { isVideo } from "./photosViewModel.js";

export function PhotoDetail({
  ref, photo, photos, index, zoom, rotation = 0, failed, playing, strip, onPinch, onLoad, onFail, onRetry, onShow, onBack,
}) {
  const size = mediaSizes.get(photo.url);
  return (
    <section className="photos-detail" data-initial-focus="" tabIndex={-1} ref={ref} aria-label="Photo detail">
      <div className="photos-detail__stage" data-turned={rotation % 180 ? "" : undefined}
        style={size && { "--ratio": size.width / size.height }}>
        {failed ? <button type="button" className="photos-retry" onClick={onRetry}>Retry {isVideo(photo) ? "video" : "image"}</button> :
          isVideo(photo) ? <MediaVideo key={photo.id} item={photo} onLoadedMetadata={onLoad} onError={onFail} /> :
          <PanImage src={photo.url} alt={photo.name} zoom={zoom} rotation={rotation} onPinch={onPinch}
            onLoad={onLoad} onError={onFail} onDoubleClick={onBack} />}
      </div>
      <button type="button" className="photos-detail__step photos-detail__step--previous" aria-label="Previous photo" title="Previous"
        disabled={index === 0} onClick={() => onShow(photos[index - 1])}><BackIcon /></button>
      <button type="button" className="photos-detail__step photos-detail__step--next" aria-label="Next photo" title="Next"
        disabled={index === photos.length - 1} onClick={() => onShow(photos[index + 1])}><ForwardIcon width="9" height="14.6" /></button>
      {strip && (
        <div className="photos-filmstrip" role="group" aria-label="Filmstrip" hidden={playing}>
          {photos.map((item, position) => (
            <button type="button" key={item.id} aria-label={`Photo ${position + 1}`} aria-pressed={position === index}
              style={isVideo(item) ? undefined : { backgroundImage: `url("${item.url}")` }}
              onClick={() => onShow(item)}>{isVideo(item) && <VideoIcon />}</button>
          ))}
        </div>
      )}
    </section>
  );
}
