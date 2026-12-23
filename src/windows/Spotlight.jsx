import { useLayoutEffect, useRef, useState } from "react";
import { FiFileText, FiSearch } from "react-icons/fi";
import { openFolder, searchDesktop } from "@/features/finder/catalog";
import { AppIcon } from "@/ui/AppIcon";
import folderIcon from "@/assets/icons/desktop/folder_icon.png";

export function Spotlight({ openApp, close }) {
  const dialog = useRef(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const results = searchDesktop(query);
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    node.querySelector("input").focus();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    dialog.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index, query]);

  function launch(item) {
    dialog.current.close();
    close();
    if (item.app) openApp(item.app.id);
    else openFolder(openApp, item.folder, item.selection);
  }
  function keys(event) {
    if (event.nativeEvent.isComposing || !results.length) return;
    if (event.key === "Enter") launch(results[index]);
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      setIndex((index + (event.key === "ArrowUp" ? -1 : 1) + results.length) % results.length);
    } else return;
    event.preventDefault();
  }

  return (
    <dialog className="spotlight" ref={dialog} onCancel={close} aria-label="Spotlight"
      onClick={event => { if (event.target === dialog.current) close(); }}>
      <div>
        <label>
          <FiSearch size={24} />
          <input role="combobox" aria-expanded="true" aria-controls="local-results" aria-label="Search Between Us"
            aria-activedescendant={results.length ? "result-" + index : undefined}
            placeholder="Spotlight Search" autoComplete="off" value={query}
            onKeyDown={keys} onChange={event => { setQuery(event.target.value); setIndex(0); }} />
        </label>
        <div className="spotlight-results" id="local-results" role="listbox" aria-label="Local results">
          {results.map((item, i) => (
            <button type="button" role="option" tabIndex={-1} id={"result-" + i}
              key={item.kind + item.parent + item.title} aria-selected={index === i}
              onMouseDown={event => event.preventDefault()} onClick={() => launch(item)}>
              {item.app ? <AppIcon app={item.app} size={28} /> : item.selection
                ? <FiFileText size={26} /> : <img src={folderIcon} alt="" width={28} />}
              {item.title}
              <small>{item.parent ? item.parent + " / " : ""}{item.kind}</small>
            </button>
          ))}
        </div>
        {!results.length && <p role="status">No results in Between Us</p>}
      </div>
    </dialog>
  );
}
