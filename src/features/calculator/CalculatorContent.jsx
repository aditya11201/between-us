import React, { useState, useCallback, useLayoutEffect, useReducer, useRef, memo, useContext } from "react";
import { FiCheck } from "react-icons/fi";
import { WindowContext } from "@/windows";
import { ContextMenu } from "@/ui";
import { SECOND, clearLabel, createFormat, display, drawEntry, initialState, press } from "./calculatorModel.js";

const format = createFormat();

const BASIC_WIDTH = 232;
const SCIENTIFIC_WIDTH = 676;
const HISTORY_WIDTH = 228;

const ROWS = [
  ["(", ")", "mc", "m+", "m-", "mr", "delete", "clear", "%", "÷"],
  ["2nd", "x²", "x³", "xʸ", "eˣ", "10ˣ", "7", "8", "9", "×"],
  ["1/x", "²√", "³√", "ʸ√", "ln", "log", "4", "5", "6", "-"],
  ["x!", "sin", "cos", "tan", "e", "EE", "1", "2", "3", "+"],
  ["Rand", "sinh", "cosh", "tanh", "π", "Rad", "sign", "0", ".", "="],
];

const glyph = (path, extra) => (
  <svg className="calc__glyph" viewBox="-13 -13 26 26" aria-hidden="true"><path d={path} />{extra}</svg>
);
const radical = degree => <>
  <sup className="calc__degree">{degree}</sup>
  <svg className="calc__radical" viewBox="0 0 19 18" aria-hidden="true"><path d="M.7 11.3 3.4 17.2 8 .7H18.6" /></svg>x
</>;
const inverse = name => <>{name}<sup>-1</sup></>;

// [label, spoken name], in the words of Calculator on macOS.
const KEYS = {
  "(": ["(", "Open Parenthesis"],
  ")": [")", "Close Parenthesis"],
  mc: ["mc", "Clear Memory"],
  "m+": ["m+", "Add to Memory"],
  "m-": ["m-", "Subtract from Memory"],
  mr: ["mr", "Recall Memory"],
  delete: [glyph("M-3.1-8.2H6.3a2.5 2.5 0 0 1 2.5 2.5V5.9a2.5 2.5 0 0 1-2.5 2.5H-3.1a2.5 2.5 0 0 1-1.8-.8L-10.9 1.2a1.6 1.6 0 0 1 0-2.2L-4.9-7.4a2.5 2.5 0 0 1 1.8-.8ZM-2.6-3.3 4.2 3.5M4.2-3.3-2.6 3.5"), "Delete"],
  "%": [glyph("M-5.7 9.4 6.1-8.6", <><ellipse cx="-5.8" cy="-4.7" rx="3" ry="4.2" /><ellipse cx="6.2" cy="5.5" rx="3" ry="4.2" /></>), "Percent"],
  "÷": [glyph("M-7.8 0H7.8", <><circle cy="-6.2" r=".75" /><circle cy="6.2" r=".75" /></>), "Divide"],
  "×": [glyph("M-6-6 6 6M6-6-6 6"), "Multiply"],
  "-": [glyph("M-7.8 0H7.8"), "Subtract"],
  "+": [glyph("M-7.8 0H7.8M0-7.8V7.8"), "Add"],
  "=": [glyph("M-6.4-3.3H6.4M-6.4 3.3H6.4"), "Equals"],
  "2nd": [<>2<sup>nd</sup></>, "Secondary Functions"],
  "x²": [<>x<sup>2</sup></>, "X Squared"],
  "x³": [<>x<sup>3</sup></>, "X Cubed"],
  "xʸ": [<>x<sup>y</sup></>, "X to the Y"],
  "eˣ": [<>𝑒<sup>x</sup></>, "e to the X"],
  "yˣ": [<>y<sup>x</sup></>, "Y to the X"],
  "10ˣ": [<>10<sup>x</sup></>, "10 to the X"],
  "2ˣ": [<>2<sup>x</sup></>, "2 to the X"],
  "1/x": [<><sup>1</sup>⁄<sub>x</sub></>, "1 over x"],
  "²√": [radical(2), "Square Root"],
  "³√": [radical(3), "Cube Root"],
  "ʸ√": [radical("y"), "Y root of X"],
  ln: ["ln", "Natural Log"],
  logʸ: [<>log<sub>y</sub></>, "Log Base Y"],
  log: [<>log<sub>10</sub></>, "Log Base 10"],
  "log₂": [<>log<sub>2</sub></>, "Log Base 2"],
  "x!": ["x!", "X Factorial"],
  sin: ["sin", "Sine"],
  cos: ["cos", "Cosine"],
  tan: ["tan", "Tangent"],
  "sin⁻¹": [inverse("sin"), "Inverse Sine"],
  "cos⁻¹": [inverse("cos"), "Inverse Cosine"],
  "tan⁻¹": [inverse("tan"), "Inverse Tangent"],
  e: ["𝑒", "e"],
  EE: ["EE", "Enter Exponent"],
  Rand: ["Rand", "Random Number"],
  sinh: ["sinh", "Hyperbolic Sine"],
  cosh: ["cosh", "Hyperbolic Cosine"],
  tanh: ["tanh", "Hyperbolic Tangent"],
  "sinh⁻¹": [inverse("sinh"), "Inverse Hyperbolic Sine"],
  "cosh⁻¹": [inverse("cosh"), "Inverse Hyperbolic Cosine"],
  "tanh⁻¹": [inverse("tanh"), "Inverse Hyperbolic Tangent"],
  π: ["π", "Pi"],
  sign: [<><sup>+</sup><i>/</i><sub>−</sub></>, "Change Sign"],
  ".": [format.decimal, "Point"],
};
for (let digit = 0; digit < 10; digit++) KEYS[digit] = [format.number(String(digit))];

const TYPED_KEYS = {
  ",": ".", Enter: "=", "*": "×", "/": "÷", "^": "xʸ", Escape: "clear", Backspace: "delete", Delete: "delete",
};

const CalculatorButton = memo(function CalculatorButton({
  name,
  label,
  className = "",
  active = false,
  ariaLabel,
  onPress,
  ...buttonProps
}) {
  return (
    <button
      className={`calc__btn ${className} ${active ? 'calc__btn--active' : ''}`}
      {...buttonProps}
      data-key={name}
      aria-label={ariaLabel}
      onClick={() => onPress(name)}
      type="button"
    >
      {label}
    </button>
  );
});

function keyClass(name, column) {
  if (column < 6) return "calc__btn--scientific";
  if (column === 9) return "calc__btn--operator";
  return ["delete", "clear", "%"].includes(name) ? "calc__btn--function" : "";
}

function Parts({ parts }) {
  return parts.map((part, index) => {
    if (typeof part === "string") return part;
    if (part.sub) return <sub key={index}><Parts parts={part.sub} /></sub>;
    return (
      <sup key={index} className={part.index && "calculator__degree"}>
        <Parts parts={part.sup ?? part.index} />
      </sup>
    );
  });
}

// Shrinks a long line to its box, then keeps the end in view.
function Line({ parts, size, ...props }) {
  const line = useRef(null);
  useLayoutEffect(() => {
    const box = line.current;
    box.style.fontSize = `${size}px`;
    if (box.scrollWidth > box.clientWidth) {
      box.style.fontSize = `${Math.max(size / 2, Math.floor(size * box.clientWidth / box.scrollWidth))}px`;
    }
    box.scrollLeft = box.scrollWidth;
  });
  return <div ref={line} {...props}><Parts parts={parts} /></div>;
}

const HistoryPanel = memo(function HistoryPanel({ history, onRecall, onClear }) {
  return (
    <div className="calculator__sidebar" role="region" aria-label="History">
      {history.length ? <>
        <h2 className="calculator__sidebar-title">Today</h2>
        <div className="calculator__entries">
          {history.map((entry, index) => {
            const { expression, value } = drawEntry(entry, format);
            return (
              <button key={history.length - index} className="calculator__entry" onClick={() => onRecall({ recall: entry })} type="button">
                <span className="calculator__entry-expression"><Parts parts={expression} /></span>
                <span className="calculator__entry-result"><Parts parts={value} /></span>
              </button>
            );
          })}
        </div>
        <button className="calculator__clear-history" onClick={onClear} type="button">Clear History</button>
      </> : <p>No calculations yet</p>}
    </div>
  );
});

const MODES = [
  ["Basic", <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M1 3.5h5M3.5 1v5M8.5 3.5h5M1.5 8.7l4 4M5.5 8.7l-4 4M8.5 10.7h5M11 8.3v.1M11 13v.1" /></svg>],
  ["Scientific", <span className="calculator__fx" aria-hidden="true" />],
];

export function CalculatorContent({ onClose, onMinimize, onResize }) {
  const calculator = useRef(null);
  const { onTitlePointerDown, isActive } = useContext(WindowContext);
  const [state, dispatch] = useReducer(press, initialState);
  const [showHistory, setShowHistory] = useState(false);
  const [scientific, setScientific] = useState(false);
  const [menu, setMenu] = useState(null);
  const historyButton = useRef(null);
  const modeButton = useRef(null);

  const width = (scientific ? SCIENTIFIC_WIDTH : BASIC_WIDTH) + (showHistory ? HISTORY_WIDTH : 0);
  useLayoutEffect(() => { onResize?.({ width }); }, [width, onResize]);

  const closeMenu = useCallback(() => {
    // The Mode button closes the menu with its own click.
    if (!window.event?.composedPath?.().includes(modeButton.current)) setMenu(null);
  }, []);
  function toggleMenu() {
    modeButton.current.focus();
    if (menu) return setMenu(null);
    const { left, bottom } = modeButton.current.getBoundingClientRect();
    setMenu({
      x: left - 5,
      y: bottom + 3,
      items: MODES.map(([name, icon]) => ({
        label: (
          <span className="calculator__mode">
            <span className="calculator__check">
              {scientific === (name === "Scientific") && <FiCheck role="img" aria-label="Selected" />}
            </span>
            {icon}
            <span>{name}</span>
          </span>
        ),
        action: () => {
          setScientific(name === "Scientific");
          modeButton.current.focus();
        },
      })),
    });
  }

  const clearHistory = useCallback(() => {
    dispatch("forget");
    historyButton.current.focus();
  }, []);

  const deleteTimer = useRef();
  const cancelDelete = useCallback(() => window.clearTimeout(deleteTimer.current), []);
  const holdDelete = useCallback(event => {
    if (event.button === 0 && event.isPrimary) deleteTimer.current = window.setTimeout(() => dispatch("allClear"), 500);
  }, []);
  useLayoutEffect(() => {
    window.addEventListener("blur", cancelDelete);
    window.addEventListener("between-us:lock", cancelDelete);
    return () => {
      cancelDelete();
      window.removeEventListener("blur", cancelDelete);
      window.removeEventListener("between-us:lock", cancelDelete);
    };
  }, [isActive, cancelDelete]);

  useLayoutEffect(() => {
    if (!isActive) return;
    const owner = calculator.current.closest(".app-window");
    if (!owner) return;
    const handleKeyDown = (event) => {
      const { key, target } = event;
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.altKey || event.ctrlKey) return;
      if (target.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu]")) return;
      if (key === "Enter" && target.closest("button")) return;

      if (key === "Escape" && target.closest(".calculator__sidebar")) historyButton.current.focus();
      else if (/^[0-9.=+\-%()]$/.test(key)) dispatch(key);
      else if (Object.hasOwn(TYPED_KEYS, key)) dispatch(TYPED_KEYS[key]);
      else return;
      event.preventDefault();
    };
    owner.addEventListener("keydown", handleKeyDown);
    return () => owner.removeEventListener("keydown", handleKeyDown);
  }, [isActive]);

  const { expression, value } = display(state, format);

  function renderKey(name, column) {
    const props = { name, className: keyClass(name, column), onPress: dispatch };
    if (name === "clear") {
      const label = clearLabel(state);
      return <CalculatorButton key={name} {...props} label={label} ariaLabel={label === "AC" ? "All Clear" : "Clear"} />;
    }
    if (name === "Rad") {
      return <CalculatorButton key={name} {...props} label={state.radians ? "Deg" : "Rad"} ariaLabel={state.radians ? "Degrees" : "Radians"} />;
    }
    if (name === "delete") {
      Object.assign(props, {
        title: "Delete last digit or operation. Hold to clear all.",
        onPointerDown: holdDelete,
        onPointerUp: cancelDelete, onPointerLeave: cancelDelete, onPointerCancel: cancelDelete,
      });
    }
    if (name === "2nd") props["aria-pressed"] = state.second;
    const [label, ariaLabel] = KEYS[(state.second && SECOND[name]) || name];
    const active = name === "2nd" ? state.second : name === "mr" && state.memory !== null;
    return <CalculatorButton key={name} {...props} label={label} ariaLabel={ariaLabel} active={active} />;
  }

  return (
    <div
      className={`calculator ${scientific ? "calculator--scientific" : ""} ${showHistory ? "calculator--history" : ""}`}
      ref={calculator}
    >
      <div
        className="calculator__header"
        onPointerDown={(e) => !e.target.closest('button') && onTitlePointerDown?.(e)}
      >
        <div className="calculator-traffic-lights">
          <button aria-label="Close Calculator" className="traffic-light traffic-light--close" onClick={onClose} type="button" />
          <button aria-label="Minimize Calculator" className="traffic-light traffic-light--minimize" onClick={onMinimize} type="button" />
          <button aria-label="Zoom Calculator" className="traffic-light traffic-light--disabled" disabled type="button" />
        </div>
        <button ref={historyButton} className="calculator__tool" aria-label="History" aria-expanded={showHistory}
          onClick={() => setShowHistory(!showHistory)} type="button"><svg width="20" height="16" viewBox="0 0 20 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <rect x="1.1" y="1.1" width="17.8" height="13.8" rx="2.6" />
            <path d="M7.4 1.1v13.8" /><path strokeWidth="1" d="M3.2 4.3h1.8M3.2 6.5h1.8M3.2 8.7h1.8" />
          </svg></button>
        {/* Safari moves focus to the window on mouse down, which would close the menu before the click. */}
        <button ref={modeButton} className="calculator__tool" aria-label="Calculator Mode" aria-haspopup="menu" aria-expanded={Boolean(menu)}
          onMouseDown={event => event.preventDefault()} onClick={toggleMenu} type="button"><svg width="12" height="17" viewBox="0 0 12 17" fill="currentColor" fillRule="evenodd" aria-hidden="true">
            <path d="M2 0h8a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2ZM2.3 1.5a.8.8 0 0 0-.8.8v2.4a.8.8 0 0 0 .8.8h7.4a.8.8 0 0 0 .8-.8V2.3a.8.8 0 0 0-.8-.8Z" />
            <path className="calculator__dots" d="M2.7 8.1v0M6 8.1v0M9.3 8.1v0M2.7 11.3v0M6 11.3v0M9.3 11.3v0M2.7 14.4v0M6 14.4v0M9.3 14.4v0" />
          </svg></button>
      </div>
      {menu && <ContextMenu {...menu} onClose={closeMenu} />}
      {showHistory && <HistoryPanel history={state.history} onRecall={dispatch} onClear={clearHistory} />}

      <div className="calculator__main">
        <Line className="calculator__history" size={22} parts={expression} />
        <Line className="calculator__value" size={31} parts={value} aria-live="polite" />
        {scientific && state.radians && <div className="calculator__angle">Rad</div>}
        <div className="calculator__buttons">
          {ROWS.flatMap(row => row.map((name, column) => (scientific || column > 5) && renderKey(name, column)))}
        </div>
      </div>
    </div>
  );
}

export default CalculatorContent;
