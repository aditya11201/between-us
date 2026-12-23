import { memo } from "react";
import { ForwardIcon } from "@/ui/icons.jsx";
import { PhotoMedia } from "./PhotoMedia";
import { DownIcon, HeartFillIcon, LockIcon } from "./PhotosSymbols";
import { countText, newestPhoto } from "./photosViewModel.js";

function Covers({ covers, rotations, onOpen }) {
  return covers.map(({ id, label, photos, locked }) => {
    const photo = newestPhoto(photos);
    return (
      <button type="button" key={id} className="photos-cover" onClick={() => onOpen(id)}>
        {photo && <PhotoMedia photo={photo} rotation={rotations.get(photo.id)} />}
        <span className="photos-cover__name">{label}</span>
        {id === "favorites" && <HeartFillIcon className="photos-cover__mark" width="13" height="12" />}
        {locked && <LockIcon className="photos-cover__mark" />}
      </button>
    );
  });
}

// `sections` is [{ id, title, covers }]. A page of one section has the larger cards.
export const Collections = memo(function Collections({ sections, columns, closed, rotations, onToggle, onOpen }) {
  return (
    <div className="photos-collections" style={{ "--columns": columns }}>
      {sections.map(({ id, title, covers }) => (
        <section key={id} className="photos-collection" aria-label={title}>
          <header className="photos-collection__header">
            <h2>
              <button type="button" className="photos-collection__title" onClick={() => onOpen(`page:${id}`)}>{title}<ForwardIcon /></button>
            </h2>
            <button type="button" className="photos-collection__toggle" aria-label={`${closed.has(id) ? "Open" : "Close"} ${title}`}
              aria-expanded={!closed.has(id)} onClick={() => onToggle(id)}><DownIcon /></button>
          </header>
          {!closed.has(id) && (
            <div className="photos-collection__row"><Covers covers={covers} rotations={rotations} onOpen={onOpen} /></div>
          )}
        </section>
      ))}
    </div>
  );
});

export const CoverPage = memo(function CoverPage({ label, covers, columns, rotations, onOpen }) {
  return (
    <div className="photos-cover-page" role="group" aria-label={label} style={{ "--columns": columns }}>
      <Covers covers={covers} rotations={rotations} onOpen={onOpen} />
    </div>
  );
});

export const Timeline = memo(function Timeline({ periods, unit, rotations, onOpen }) {
  return (
    <div className={`photos-timeline photos-timeline--${unit}`} data-rows="">
      {periods.map(period => (
        <section key={period.id} className="photos-month">
          {unit === "months" && <h2 className="photos-month__title">{period.title}</h2>}
          <button type="button" className="photos-period" onClick={() => onOpen(period)}
            aria-label={`${unit === "years" ? period.name : period.title}, ${countText(period.photos)}`}>
            <PhotoMedia photo={period.cover} rotation={rotations.get(period.cover.id)} />
            {period.name && <span className="photos-period__name">{period.name}</span>}
          </button>
        </section>
      ))}
    </div>
  );
});
