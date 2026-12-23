import { mediaSizes } from "./PhotoMedia";
import { CloseIcon } from "./PhotosSymbols";
import { selectionText } from "./photoSelectionModel.js";
import { formatOf, isVideo, momentText, photoDate } from "./photosViewModel.js";

function Details({ photo }) {
  const date = photoDate(photo);
  const size = mediaSizes.get(photo.url);
  const rows = [
    ["Date", date ? momentText(date) : "No Date"],
    ["Kind", `${formatOf(photo)} ${isVideo(photo) ? "Video" : "Image"}`.trim()],
    ["Size", size && `${size.width} × ${size.height}`],
    ["Album", photo.sectionLabel],
  ];
  return (
    <>
      <p className="photos-info__name">{photo.name}</p>
      <dl>
        {rows.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </>
  );
}

export function PhotosInfo({ photos, onClose }) {
  return (
    <aside className="photos-info" aria-label="Info">
      <header>
        <h2>Info</h2>
        <button type="button" aria-label="Close Info" title="Close" onClick={onClose}><CloseIcon /></button>
      </header>
      {photos.length === 1 ? <Details photo={photos[0]} /> : <p className="photos-info__empty">{selectionText(photos) || "No Selection"}</p>}
    </aside>
  );
}
