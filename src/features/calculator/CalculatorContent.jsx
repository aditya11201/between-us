import React, { useState, useCallback, useLayoutEffect, useRef, memo, useContext } from "react";
import { FiDelete, FiCheck } from "react-icons/fi";
import { BsCalculator } from "react-icons/bs";
import { WindowContext } from "@/windows";

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 10 });
const decimal = numberFormat.formatToParts(1.1).find(part => part.type === "decimal").value;
const digits = Array.from({ length: 10 }, (_, i) => numberFormat.format(i));

const functions = [
  ["x²", x => x * x],
  ["√x", Math.sqrt],
  ["1/x", x => 1 / x],
  ["ln", Math.log],
];

function formatEntry(raw) {
  if (raw.includes("e")) return numberFormat.format(raw);
  const [whole, fraction] = raw.split(".");
  const tail = fraction === undefined ? "" : decimal + fraction.replace(/\d/g, n => digits[n]);
  return numberFormat.format(whole) + tail;
}

const CalculatorButton = memo(function CalculatorButton({ 
  label, 
  onClick, 
  className = "", 
  active = false,
  ariaLabel,
  ...buttonProps
}) {
  return (
    <button
      className={`calc__btn ${className} ${active ? 'calc__btn--active' : ''}`}
      {...buttonProps}
      aria-label={ariaLabel}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
});

export function CalculatorContent({ onClose, onMinimize }) {
  const calculator = useRef(null);
  const { onTitlePointerDown, isActive } = useContext(WindowContext);
  const [display, setDisplay] = useState('0');
  const [previousValue, setPreviousValue] = useState(null);
  const [operation, setOperation] = useState(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [history, setHistory] = useState('');

  const [panel, setPanel] = useState(null);
  const [scientific, setScientific] = useState(false);
  const [results, setResults] = useState([]);
  const trigger = useRef(null);
  const popover = useRef(null);
  const dismiss = () => {
    setPanel(null);
    trigger.current?.focus();
  };
  function togglePanel(event, name) {
    trigger.current = event.currentTarget;
    setPanel(panel === name ? null : name);
  }

  useLayoutEffect(() => {
    if (!panel) return;
    if (!isActive) {
      setPanel(null);
      return;
    }
    const box = popover.current;
    (box.querySelector("button:enabled") || box).focus();
    const outside = event => {
      if (!box.contains(event.target) && !trigger.current.contains(event.target)) setPanel(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [panel, isActive]);

  const record = useCallback((expression, value) => {
    setHistory(expression);
    setDisplay(String(value));
    setWaitingForOperand(true);
    if (Number.isFinite(value)) {
      setResults(items => [{ expression, value }, ...items].slice(0, 50));
    }
  }, []);

  const inputDigit = useCallback((digit) => {
    if (waitingForOperand) {
      setDisplay(String(digit));
      setWaitingForOperand(false);
    } else {
      setDisplay(display === '0' ? String(digit) : display === '-0' ? '-' + digit : display + digit);
    }
  }, [display, waitingForOperand]);

  const inputDecimal = useCallback(() => {
    if (waitingForOperand) {
      setDisplay('0.');
      setWaitingForOperand(false);
    } else if (!display.includes('.')) {
      setDisplay(display + '.');
    }
  }, [display, waitingForOperand]);

  const clear = useCallback(() => {
    setDisplay('0');
    setPreviousValue(null);
    setOperation(null);
    setWaitingForOperand(false);
    setHistory('');
  }, []);

  const toggleSign = useCallback(() => {
    if (!Number.isFinite(Number(display))) return;
    setDisplay(display.startsWith("-") ? display.slice(1) : "-" + display);
  }, [display]);

  const inputPercent = useCallback(() => {
    const value = parseFloat(display);
    setDisplay(String(value / 100));
  }, [display]);

  const performOperation = useCallback((nextOperation) => {
    const inputValue = parseFloat(display);

    if (previousValue === null) {
      setPreviousValue(inputValue);
      setHistory(`${formatEntry(display)} ${nextOperation}`);
    } else if (operation) {
      const currentValue = previousValue || 0;
      let result;

      switch (operation) {
        case '+': result = currentValue + inputValue; break;
        case '-': result = currentValue - inputValue; break;
        case '×': result = currentValue * inputValue; break;
        case '÷': result = currentValue / inputValue; break;
        default: result = inputValue;
      }

      setDisplay(String(result));
      setPreviousValue(result);
      setHistory(`${numberFormat.format(result)} ${nextOperation}`);
    }

    setWaitingForOperand(true);
    setOperation(nextOperation);
  }, [display, previousValue, operation]);

  const calculate = useCallback(() => {
    if (!operation || previousValue === null) return;

    const inputValue = parseFloat(display);
    let result;

    switch (operation) {
      case '+': result = previousValue + inputValue; break;
      case '-': result = previousValue - inputValue; break;
      case '×': result = previousValue * inputValue; break;
      case '÷': result = previousValue / inputValue; break;
      default: result = inputValue;
    }

    record(`${numberFormat.format(previousValue)} ${operation} ${formatEntry(display)} =`, result);
    setPreviousValue(null);
    setOperation(null);
  }, [display, previousValue, operation, record]);

  const deleteTimer = useRef();
  const cancelDelete = useCallback(() => window.clearTimeout(deleteTimer.current), []);
  useLayoutEffect(() => {
    window.addEventListener("blur", cancelDelete);
    window.addEventListener("between-us:lock", cancelDelete);
    return () => {
      cancelDelete();
      window.removeEventListener("blur", cancelDelete);
      window.removeEventListener("between-us:lock", cancelDelete);
    };
  }, [isActive, cancelDelete]);

  const backspace = useCallback(() => {
    if (!Number.isFinite(Number(display))) return clear();
    setWaitingForOperand(false);
    if (waitingForOperand) {
      setHistory("");
      if (operation) {
        setPreviousValue(null);
        setOperation(null);
        return;
      }
    }
    if (display.length > 1 && display.slice(0, -1) !== '-') {
      setDisplay(display.slice(0, -1));
    } else {
      setDisplay('0');
    }
  }, [display, clear, waitingForOperand, operation]);

  useLayoutEffect(() => {
    if (!isActive) return;
    const owner = calculator.current.closest(".app-window");
    if (!owner) return;
    const handleKeyDown = (event) => {
      const { key, target } = event;
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.altKey || event.ctrlKey) return;
      if (target.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu]")) return;
      if (key === "Enter" && target.closest("button")) return;

      if (/^[0-9]$/.test(key)) inputDigit(Number(key));
      else if (key === "." || key === ",") inputDecimal();
      else if (key === "Enter" || key === "=") calculate();
      else if (key === "Escape") clear();
      else if (key === "Backspace" || key === "Delete") backspace();
      else if (key === "+" || key === "-") performOperation(key);
      else if (key === "*") performOperation("×");
      else if (key === "/") performOperation("÷");
      else return;
      event.preventDefault();
    };
    owner.addEventListener("keydown", handleKeyDown);
    return () => owner.removeEventListener("keydown", handleKeyDown);
  }, [isActive, inputDigit, inputDecimal, calculate, clear, backspace, performOperation]);

  const formattedDisplay = display === "NaN" ? "Error" : waitingForOperand ? numberFormat.format(display) : formatEntry(display);

  return (
    <div className="calculator" ref={calculator}>
      <div 
        className="calculator__header" 
        onPointerDown={(e) => !e.target.closest('button') && onTitlePointerDown?.(e)}
      >
        <div className="calculator-traffic-lights">
          <button aria-label="Close Calculator" className="traffic-light traffic-light--close" onClick={onClose} type="button" />
          <button aria-label="Minimize Calculator" className="traffic-light traffic-light--minimize" onClick={onMinimize} type="button" />
          <button aria-label="Zoom Calculator" className="traffic-light traffic-light--disabled" disabled type="button" />
        </div>
        <button className="calculator__tool" aria-label="History" aria-expanded={panel === "history"}
          onClick={event => togglePanel(event, "history")}><svg width="20" height="18" viewBox="0 0 20 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
            <rect x="1" y="2" width="18" height="14" rx="2.5" />
            <path d="M7 2v14M3.5 5h1M3.5 7.5h1M3.5 10h1" />
          </svg></button>
        <button className="calculator__tool" aria-label="Calculator Mode" aria-expanded={panel === "mode"}
          onClick={event => togglePanel(event, "mode")}><BsCalculator size={18} /></button>
      </div>
      {panel && (
        <div ref={popover} role="dialog" tabIndex={-1} className="calculator__popover"
          aria-label={panel === "mode" ? "Calculator Mode" : "History"}
          onKeyDown={event => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              dismiss();
            }
          }}>
          {panel === "mode" ? ["Basic", "Scientific"].map(name => (
            <button key={name} aria-pressed={scientific === (name === "Scientific")}
              onClick={() => { setScientific(name === "Scientific"); dismiss(); }}>
              {name}{scientific === (name === "Scientific") && <FiCheck />}
            </button>
          )) : <>
            <strong>History</strong>
            {!results.length && <p>No calculations yet</p>}
            {results.map(({ expression, value }, index) => (
              <button key={index} onClick={() => {
                clear();
                setDisplay(String(value));
                setWaitingForOperand(true);
                dismiss();
              }}>{expression} {numberFormat.format(value)}</button>
            ))}
            {results.length > 0 && <button onClick={() => { setResults([]); dismiss(); }}>Clear History</button>}
          </>}
        </div>
      )}

      <div className="calculator__display">
        <div className="calculator__history">{history}</div>
        <div className="calculator__value" aria-live="polite" style={{ fontSize: Math.max(14, Math.min(scientific ? 24 : 31, 300 / formattedDisplay.length)) }}>{formattedDisplay}</div>
      </div>

      {scientific && <div className="calculator__functions">
        {functions.map(([name, apply]) => (
          <button key={name} onClick={() => {
            const value = apply(Number(display));
            const operand = formatEntry(display);
            const expression = name.includes("x") ? name.replace("x", `(${operand})`) : `${name}(${operand})`;
            record(`${expression} =`, value);
          }}>{name}</button>
        ))}
      </div>}
      <div className="calculator__buttons">
        <CalculatorButton label={<FiDelete size={22} />} ariaLabel="Delete" onClick={backspace}
          title="Delete last digit or operation. Hold to clear all."
          onPointerDown={event => {
            if (event.button === 0 && event.isPrimary) deleteTimer.current = window.setTimeout(clear, 500);
          }}
          onPointerUp={cancelDelete} onPointerLeave={cancelDelete} onPointerCancel={cancelDelete} className="calc__btn--function" />
        <CalculatorButton label={display === "0" ? "AC" : "C"} onClick={clear} className="calc__btn--function" />
        <CalculatorButton label="%" onClick={inputPercent} className="calc__btn--function" />
        <CalculatorButton label="÷" onClick={() => performOperation('÷')} className="calc__btn--operator" active={operation === '÷'} />
        <CalculatorButton label="7" onClick={() => inputDigit(7)} />
        <CalculatorButton label="8" onClick={() => inputDigit(8)} />
        <CalculatorButton label="9" onClick={() => inputDigit(9)} />
        <CalculatorButton label="×" onClick={() => performOperation('×')} className="calc__btn--operator" active={operation === '×'} />
        <CalculatorButton label="4" onClick={() => inputDigit(4)} />
        <CalculatorButton label="5" onClick={() => inputDigit(5)} />
        <CalculatorButton label="6" onClick={() => inputDigit(6)} />
        <CalculatorButton label="−" onClick={() => performOperation('-')} className="calc__btn--operator" active={operation === '-'} />
        <CalculatorButton label="1" onClick={() => inputDigit(1)} />
        <CalculatorButton label="2" onClick={() => inputDigit(2)} />
        <CalculatorButton label="3" onClick={() => inputDigit(3)} />
        <CalculatorButton label="+" onClick={() => performOperation('+')} className="calc__btn--operator" active={operation === '+'} />
        <CalculatorButton label={<><sup>+</sup>/<sub>−</sub></>} ariaLabel="+/−" onClick={toggleSign} />
        <CalculatorButton label="0" onClick={() => inputDigit(0)} />
        <CalculatorButton label={decimal} onClick={inputDecimal} />
        <CalculatorButton label="=" onClick={calculate} className="calc__btn--operator" />
      </div>
    </div>
  );
}

export default CalculatorContent;