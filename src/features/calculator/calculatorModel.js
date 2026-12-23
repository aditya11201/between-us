// Every value is an exact fraction of two BigInts. null is Undefined.
const LARGEST = 400;
const MAX_DIGITS = 100;
const MAX_TOKENS = 300;
const MAX_POWER = 1000000n;
const PLACES = 8;

const size = value => String(value).length;
const abs = value => (value < 0n ? -value : value);
const roundDivide = (n, d) => (2n * n + d) / (2n * d);

function fraction(n, d = 1n) {
  if (!d) return null;
  let a = abs(n);
  let b = abs(d);
  while (b) [a, b] = [b, a % b];
  if (d < 0n) a = -a;
  n /= a;
  d /= a;
  const magnitude = size(abs(n)) - size(d);
  if (magnitude > LARGEST) return null;
  if (magnitude < -LARGEST) return { n: 0n, d: 1n };
  if (Math.max(size(abs(n)), size(d)) <= LARGEST) return { n, d };
  // Endless fractions keep 60 digits, so repeated powers stay quick.
  const shift = 60 - magnitude;
  return shift < 0
    ? { n: n / (d * 10n ** BigInt(-shift)) * 10n ** BigInt(-shift), d: 1n }
    : { n: n * 10n ** BigInt(shift) / d, d: 10n ** BigInt(shift) };
}

const defined = compute => (...values) => (values.every(Boolean) ? compute(...values) : null);
const add = defined((a, b) => fraction(a.n * b.d + b.n * a.d, a.d * b.d));
const multiply = defined((a, b) => fraction(a.n * b.n, a.d * b.d));
const divide = defined((a, b) => fraction(a.n * b.d, a.d * b.n));
const negate = defined(({ n, d }) => ({ n: -n, d }));

function parseNumber(text) {
  const [digits, exponent = ""] = text.split("e");
  const [whole, places = ""] = digits.split(".");
  const n = BigInt(whole + places);
  // "5e" and "5e-" are still being typed.
  const shift = (Number(exponent) || 0) - places.length;
  if (!n || shift < -2 * LARGEST) return { n: 0n, d: 1n };
  if (shift > 2 * LARGEST) return null;
  return shift < 0 ? fraction(n, 10n ** BigInt(-shift)) : fraction(n * 10n ** BigInt(shift));
}

// The first digits of a positive fraction as a whole number, and its power of ten.
function scientific({ n, d }, places) {
  const scale = power => (power < 0
    ? roundDivide(n, d * 10n ** BigInt(-power))
    : roundDivide(n * 10n ** BigInt(power), d));
  let exponent = size(n) - size(d);
  if (exponent < 0 ? n * 10n ** BigInt(-exponent) < d : n < d * 10n ** BigInt(exponent)) exponent--;
  const digits = scale(places - exponent);
  return size(digits) > places + 1 ? [digits / 10n, exponent + 1] : [digits, exponent];
}

function toNumber(value) {
  if (!value.n) return 0;
  const [digits, exponent] = scientific({ n: abs(value.n), d: value.d }, 20);
  return Number(`${value.n < 0n ? "-" : ""}${digits}e${exponent - 20}`);
}

// Fifteen digits hide the last binary digit of a Number, so sin(30) is 0.5.
function fromNumber(number) {
  if (!Number.isFinite(number)) return null;
  const value = parseNumber(String(Math.abs(Number(number.toPrecision(15)))));
  return number < 0 ? negate(value) : value;
}

function withPoint(digits, places) {
  const text = String(digits).padStart(places + 1, "0");
  return `${text.slice(0, -places)}.${text.slice(-places)}`.replace(/\.?0+$/, "");
}

// Plain digits from 0.000001 up to 21 digits, like a JavaScript number. History shortens from 17 digits.
function resultText(value, short = false) {
  if (!value.n) return "0";
  const sign = value.n < 0n ? "-" : "";
  const positive = { n: abs(value.n), d: value.d };
  const places = short ? 2 : PLACES;
  const [digits, exponent] = scientific(positive, places);
  if (exponent < -6 || exponent >= (short ? 16 : 21)) return `${sign}${withPoint(digits, places)}e${exponent}`;
  return sign + withPoint(roundDivide(positive.n * 10n ** BigInt(PLACES), positive.d), PLACES);
}

export function createFormat(locale) {
  const intl = new Intl.NumberFormat(locale);
  const decimal = intl.formatToParts(1.1).find(part => part.type === "decimal").value;
  const digits = Array.from({ length: 10 }, (_, i) => intl.format(i));
  const localize = (text = "") => text.replace(/\d/g, digit => digits[digit]);
  return {
    decimal,
    // Intl gets a BigInt, because a Number or an old engine would round long numbers.
    number(text) {
      const [, sign, whole, point, places, exponent] = /^(-?)(\d+)(\.?)(\d*)(e.*)?$/.exec(text);
      return sign + intl.format(BigInt(whole)) + (point && decimal) + localize(places) + localize(exponent);
    },
  };
}

const integer = value => ({ n: BigInt(value), d: 1n });
const CONSTANTS = {
  π: parseNumber("3.14159265358979323846264338327950288419716939937510"),
  𝑒: parseNumber("2.71828182845904523536028747135266249775724709369995"),
};

function power(base, exponent) {
  if (!base || !exponent) return null;
  if (exponent.n % exponent.d || abs(exponent.n / exponent.d) > MAX_POWER) {
    return fromNumber(Math.pow(toNumber(base), toNumber(exponent)));
  }
  let rest = abs(exponent.n / exponent.d);
  let square = exponent.n < 0n ? divide(integer(1), base) : base;
  let result = integer(1);
  while (rest && square) {
    if (rest & 1n) result = multiply(result, square);
    rest >>= 1n;
    if (rest) square = multiply(square, square);
  }
  return square && result;
}

function root(value, degree) {
  const odd = degree.d === 1n && degree.n & 1n;
  const number = toNumber(value);
  const result = Math.pow(odd ? Math.abs(number) : number, 1 / toNumber(degree));
  return degree.n ? fromNumber(odd && number < 0 ? -result : result) : null;
}

function factorial({ n, d }) {
  if (d !== 1n || n < 0n || n > LARGEST) return null;
  let result = 1n;
  for (let i = 2n; i <= n; i++) result *= i;
  return fraction(result);
}

const toDegrees = (value, radians) => (radians ? divide(multiply(value, integer(180)), CONSTANTS.π) : value);

// The number of right angles in a whole multiple of 90 degrees, else null.
function rightAngles({ n, d }) {
  return n % (90n * d) ? null : Number((n / (90n * d) % 4n + 4n) % 4n);
}
const angle = ({ n, d }) => toNumber(fraction(n % (360n * d), d)) * Math.PI / 180;

function sine(degrees) {
  const right = rightAngles(degrees);
  return right === null ? fromNumber(Math.sin(angle(degrees))) : integer([0, 1, 0, -1][right]);
}

function tangent(degrees) {
  const right = rightAngles(degrees);
  if (right === null) return fromNumber(Math.tan(angle(degrees)));
  return right % 2 ? null : integer(0);
}

const real = compute => value => fromNumber(compute(toNumber(value)));
const inverseAngle = compute => (value, radians) => fromNumber(compute(toNumber(value)) * (radians ? 1 : 180 / Math.PI));
const inverse = name => [name, { sup: ["-1"] }];

// Functions that put their entry in brackets. Those with "index" take a second number after it.
const FUNCTIONS = {
  "²√": { label: ["√"], apply: real(Math.sqrt) },
  "³√": { label: [{ index: ["3"] }, "√"], apply: real(Math.cbrt) },
  "ʸ√": { index: index => [{ index }, "√"], apply: (value, radians, index) => root(value, index) },
  "yˣ": { index: () => [], apply: (value, radians, index) => power(index, value) },
  logʸ: {
    index: index => ["log", { sub: index }],
    apply: (value, radians, index) => (index.n > 0n
      ? fromNumber(Math.log(toNumber(value)) / Math.log(toNumber(index))) : null),
  },
  ln: { label: ["ln"], apply: real(Math.log) },
  log: { label: ["log", { sub: ["10"] }], apply: real(Math.log10) },
  "log₂": { label: ["log", { sub: ["2"] }], apply: real(Math.log2) },
  sin: { label: ["sin"], apply: (value, radians) => sine(toDegrees(value, radians)) },
  cos: { label: ["cos"], apply: (value, radians) => sine(add(toDegrees(value, radians), integer(90))) },
  tan: { label: ["tan"], apply: (value, radians) => tangent(toDegrees(value, radians)) },
  sinh: { label: ["sinh"], apply: real(Math.sinh) },
  cosh: { label: ["cosh"], apply: real(Math.cosh) },
  tanh: { label: ["tanh"], apply: real(Math.tanh) },
  "sin⁻¹": { label: inverse("sin"), apply: inverseAngle(Math.asin) },
  "cos⁻¹": { label: inverse("cos"), apply: inverseAngle(Math.acos) },
  "tan⁻¹": { label: inverse("tan"), apply: inverseAngle(Math.atan) },
  "sinh⁻¹": { label: inverse("sinh"), apply: real(Math.asinh) },
  "cosh⁻¹": { label: inverse("cosh"), apply: real(Math.acosh) },
  "tanh⁻¹": { label: inverse("tanh"), apply: real(Math.atanh) },
};

export const SECOND = {
  "eˣ": "yˣ", "10ˣ": "2ˣ", ln: "logʸ", log: "log₂",
  sin: "sin⁻¹", cos: "cos⁻¹", tan: "tan⁻¹", sinh: "sinh⁻¹", cosh: "cosh⁻¹", tanh: "tanh⁻¹",
};

// Tokens are numbers as { text, value? } and strings: operators, constants, suffixes, ")",
// and opening brackets as "(", "-(" for a changed sign, or a function name with "(".
const OPERATORS = ["+", "-", "×", "÷", "^"];
const SUFFIXES = ["%", "!", "²", "³"];
const POWERS = { "²": "2", "³": "3" };
const isNumber = token => typeof token === "object";
const isOpen = token => typeof token === "string" && token.endsWith("(");
const functionOf = token => FUNCTIONS[token.slice(0, -1)];

function openingOf(tokens, end) {
  let depth = 0;
  for (let i = end; i >= 0; i--) {
    if (tokens[i] === ")") depth++;
    else if (isOpen(tokens[i]) && --depth === 0) return i;
  }
}

// True when the next key must start a number: nothing yet, or after an operator or a bracket.
function awaits(tokens) {
  const last = tokens.at(-1);
  if (last === undefined || OPERATORS.includes(last) || isOpen(last)) return true;
  return last === ")" && Boolean(functionOf(tokens[openingOf(tokens, tokens.length - 1)])?.index);
}

function openCount(tokens) {
  return tokens.reduce((open, token) => open + (isOpen(token) ? 1 : token === ")" ? -1 : 0), 0);
}

// Where the last entry starts, or -1. 2π and 50%5 count as one entry unless "single" is set.
function entryStart(tokens, single = false) {
  if (awaits(tokens)) return -1;
  let start = tokens.length;
  do {
    while (SUFFIXES.includes(tokens[start - 1])) start--;
    start--;
    if (tokens[start] === ")") start = openingOf(tokens, start);
  } while (!single && !awaits(tokens.slice(0, start)));
  return start;
}

// Drops what is unfinished at the end and closes the open brackets.
function complete(tokens) {
  let list = tokens;
  while (list.length) {
    if (awaits(list)) list = list.slice(0, list.at(-1) === ")" ? openingOf(list, list.length - 1) : -1);
    else if (openCount(list)) list = [...list, ")"];
    else break;
  }
  return list;
}

function parse(tokens) {
  let at = 0;
  const startsEntry = () => at < tokens.length
    && (isNumber(tokens[at]) || tokens[at] in CONSTANTS || isOpen(tokens[at]));

  function sum() {
    let left = tokens[at] === "-" ? { type: "negative", sign: tokens[at++], body: product() } : product();
    while (tokens[at] === "+" || tokens[at] === "-") {
      left = { type: "operation", left, operator: tokens[at++], right: product() };
    }
    return left;
  }

  function product() {
    let left = entry();
    while (tokens[at] === "×" || tokens[at] === "÷") {
      left = { type: "operation", left, operator: tokens[at++], right: entry() };
    }
    return left;
  }

  function entry() {
    let left = raised();
    while (startsEntry()) left = { type: "operation", left, operator: "", right: raised() };
    return left;
  }

  function raised() {
    const base = single();
    if (!base || tokens[at] !== "^") return base;
    at++;
    return { type: "power", base, exponent: raised() };
  }

  function single() {
    if (!startsEntry()) return null;
    const token = tokens[at++];
    let node = isNumber(token) ? { type: "number", ...token } : { type: "constant", name: token };
    if (isOpen(token)) {
      node = { type: "group", token, body: sum() };
      if (tokens[at] === ")") {
        at++;
        if (functionOf(token)?.index) node.index = raised();
      }
    }
    while (SUFFIXES.includes(tokens[at])) node = { type: "suffix", suffix: tokens[at++], body: node };
    return node;
  }

  return sum();
}

const OPERATIONS = { "+": add, "-": (a, b) => add(a, negate(b)), "×": multiply, "": multiply, "÷": divide };
const isSuffix = (node, ...suffixes) => node?.type === "suffix" && suffixes.includes(node.suffix);

function evaluate(node, radians) {
  const value = child => evaluate(child, radians);
  switch (node.type) {
    case "number": return node.value ?? parseNumber(node.text);
    case "constant": return CONSTANTS[node.name];
    case "negative": return negate(value(node.body));
    case "power": return power(value(node.base), value(node.exponent));
    case "suffix": {
      const body = value(node.body);
      if (node.suffix === "%") return divide(body, integer(100));
      if (node.suffix === "!") return body && factorial(body);
      return power(body, integer(POWERS[node.suffix]));
    }
    case "group": {
      const body = value(node.body);
      if (node.token === "(") return body;
      if (node.token === "-(") return negate(body);
      const index = node.index && value(node.index);
      return body && index !== null ? functionOf(node.token).apply(body, radians, index) : null;
    }
    default: {
      const left = value(node.left);
      const share = "+-".includes(node.operator || " ") && isSuffix(node.right, "%");
      const right = value(node.right);
      return OPERATIONS[node.operator](left, share ? multiply(left, right) : right);
    }
  }
}

// A drawn line is a list of strings and { sup }, { sub } or { index } lists.
function draw(node, format) {
  if (!node) return [];
  const parts = child => draw(child, format);
  const bracketed = (child, needed) => (needed ? ["(", ...parts(child), ")"] : parts(child));
  const isPower = child => child?.type === "power" || isSuffix(child, "²", "³") || child?.token === "yˣ(";
  switch (node.type) {
    case "number": return [format.number(node.text)];
    case "constant": return [node.name];
    case "negative": return [node.sign, ...parts(node.body)];
    case "power": return [...bracketed(node.base, isPower(node.base)), { sup: parts(node.exponent) }];
    case "suffix": {
      const raised = POWERS[node.suffix];
      const body = bracketed(node.body, raised ? isPower(node.body) : node.suffix === "%" && isSuffix(node.body, "%"));
      return [...body, raised ? { sup: [format.number(raised)] } : node.suffix];
    }
    case "group": {
      const body = parts(node.body);
      if (node.token === "yˣ(") return [...bracketed(node.index, isPower(node.index)), { sup: body }];
      if (node.token === "(" || node.token === "-(") return [node.token === "(" ? "(" : "(-", ...body, ")"];
      const { label, index } = functionOf(node.token);
      return [...(label ?? index(parts(node.index))), "(", ...body, ")"];
    }
    default: return [...parts(node.left), node.operator, ...parts(node.right)];
  }
}

const isEmpty = part => (typeof part === "string" ? !part : Object.values(part)[0].every(isEmpty));

function drawTokens(tokens, format) {
  return draw(parse(tokens), format).filter(part => !isEmpty(part));
}

export function drawEntry({ tokens, value }, format) {
  return { expression: drawTokens(tokens, format), value: [format.number(resultText(value, true))] };
}

export function display({ tokens, result }, format) {
  if (!result) {
    const value = drawTokens(tokens, format);
    return { expression: [], value: value.length ? value : [format.number("0")] };
  }
  return {
    expression: drawTokens(result.tokens, format),
    value: [result.value ? format.number(resultText(result.value)) : "Undefined"],
  };
}

export const initialState = {
  tokens: [], result: null, repeat: null, history: [], memory: null, second: false, radians: false,
};

// A finished value as an entry, so that a negative one keeps its brackets.
function asEntry(value) {
  const text = resultText(value);
  return value.n < 0n
    ? ["-(", { text: text.slice(1), value: negate(value) }, ")"]
    : [{ text, value }];
}

function addEntry(tokens, entry) {
  const last = tokens.at(-1);
  const joined = awaits(tokens) || last === "%" || (isNumber(last) && entry[0] in CONSTANTS);
  return joined ? [...tokens, ...entry] : [...tokens, "×", ...entry];
}

function typeDigit(tokens, key) {
  const last = tokens.at(-1);
  if (!isNumber(last) || last.value) return addEntry(tokens, [{ text: key === "." ? "0." : key }]);
  if (last.text.length >= MAX_DIGITS || (key === "." && /[.e]/.test(last.text))) return tokens;
  return [...tokens.slice(0, -1), { text: last.text === "0" && key !== "." ? key : last.text + key }];
}

function wrap(tokens, before, after) {
  const start = entryStart(tokens);
  return start < 0 ? addEntry(tokens, before) : [...tokens.slice(0, start), ...before, ...tokens.slice(start), ...after];
}

// 𝑒^2π would only raise the 2.
function raise(tokens, base) {
  const start = entryStart(tokens);
  return start === entryStart(tokens, true) ? wrap(tokens, [base, "^"], []) : wrap(tokens, [base, "^", "("], [")"]);
}

function changeSign(tokens) {
  const start = entryStart(tokens);
  if (/e-?$/.test(tokens.at(-1)?.text)) return typeMinus(tokens);
  if (start < 0) return tokens;
  if (tokens[start - 1] === "-(") return [...tokens.slice(0, start - 1), ...tokens.slice(start)];
  const inside = tokens.slice(start + 1, -1);
  if (tokens[start] === "-(" && tokens.at(-1) === ")" && entryStart(inside) === 0) return [...tokens.slice(0, start), ...inside];
  return wrap(tokens, ["-("], [")"]);
}

function typeMinus(tokens) {
  const { text } = tokens.at(-1);
  return [...tokens.slice(0, -1), { text: text.endsWith("-") ? text.slice(0, -1) : `${text}-` }];
}

function operate(tokens, operator) {
  if (operator === "-" && tokens.at(-1)?.text?.endsWith("e")) return typeMinus(tokens);
  const list = OPERATORS.includes(tokens.at(-1)) ? tokens.slice(0, -1) : tokens;
  if (!awaits(list)) return [...list, operator];
  if (operator === "-" && (!list.length || isOpen(list.at(-1)))) return [...list, operator];
  return list.length ? tokens : [{ text: "0" }, operator];
}

function stepBack(tokens) {
  const { text } = tokens.at(-1) ?? {};
  return text?.length > 1 ? [...tokens.slice(0, -1), { text: text.slice(0, -1) }] : tokens.slice(0, -1);
}

function lastOperation(tokens) {
  const list = complete(tokens);
  let depth = 0;
  for (let i = list.length - 1; i > 0; i--) {
    if (list[i] === ")") depth++;
    else if (isOpen(list[i])) depth--;
    else if (!depth && "+-×÷".includes(list[i])) return list.slice(i);
  }
  return null;
}

// A number alone, also with a changed sign, has nothing to calculate.
function isPlain(tokens) {
  const [number, ...rest] = tokens[0] === "-(" ? tokens.slice(1, -1) : tokens;
  return isNumber(number) && !number.text.includes("e") && !rest.length;
}

function calculate(state) {
  const { result, radians, repeat } = state;
  let tokens = result ? result.value && asEntry(result.value) : state.tokens;
  if (result || isPlain(tokens)) {
    if (!repeat || !tokens) return state;
    tokens = [...tokens, ...repeat];
  }
  const list = complete(tokens);
  if (!list.length || isPlain(list)) return state;
  const finished = { tokens, value: evaluate(parse(list), radians) };
  return {
    ...state, tokens: [], result: finished, repeat: finished.value && lastOperation(tokens),
    history: finished.value ? [finished, ...state.history].slice(0, 50) : state.history,
  };
}

function remember(state, sign) {
  const list = complete(state.tokens);
  const value = state.result ? state.result.value
    : list.length ? evaluate(parse(list), state.radians) : integer(0);
  return { ...state, memory: add(state.memory ?? integer(0), sign < 0 ? negate(value) : value) ?? state.memory };
}

const EDITS = {
  delete: stepBack,
  sign: changeSign,
  "(": tokens => addEntry(tokens, ["("]),
  ")": tokens => (awaits(tokens) || !openCount(tokens) ? tokens : [...tokens, ")"]),
  π: tokens => addEntry(tokens, ["π"]),
  e: tokens => addEntry(tokens, ["𝑒"]),
  EE: tokens => (/^[\d.]+$/.test(tokens.at(-1)?.text)
    ? [...tokens.slice(0, -1), { text: `${tokens.at(-1).text}e` }] : tokens),
  "xʸ": tokens => operate(tokens, "^"),
  "eˣ": tokens => raise(tokens, "𝑒"),
  "10ˣ": tokens => raise(tokens, { text: "10" }),
  "2ˣ": tokens => raise(tokens, { text: "2" }),
  "1/x": tokens => wrap(tokens, ["(", { text: "1" }, "÷"], [")"]),
};
for (const [key, suffix] of [["%", "%"], ["x!", "!"], ["x²", "²"], ["x³", "³"]]) {
  EDITS[key] = tokens => (awaits(tokens) ? tokens : [...tokens, suffix]);
}
for (const operator of ["+", "-", "×", "÷"]) EDITS[operator] = tokens => operate(tokens, operator);
for (const name of Object.keys(FUNCTIONS)) EDITS[name] = tokens => wrap(tokens, [`${name}(`], [")"]);
for (const digit of "0123456789.") EDITS[digit] = tokens => typeDigit(tokens, digit);

const STARTS_NEW = /^([\d.(πe]|Rand|mr)$/;

export function clearLabel({ tokens, result }) {
  return result || entryStart(tokens) < 0 ? "AC" : "C";
}

export function press(state, key, random = Math.random) {
  if (key.recall) return { ...state, tokens: [], result: { tokens: [], value: key.recall.value }, repeat: null };
  const { result, memory } = state;
  const cleared = { ...state, tokens: [], result: null, repeat: null };
  switch (key) {
    case "=": return calculate(state);
    case "2nd": return { ...state, second: !state.second };
    case "Rad": return { ...state, radians: !state.radians };
    case "mc": return { ...state, memory: null };
    case "m+": return remember(state, 1);
    case "m-": return remember(state, -1);
    case "forget": return { ...state, history: [] };
    case "allClear": return cleared;
    case "clear":
      return clearLabel(state) === "AC" ? cleared : { ...state, tokens: state.tokens.slice(0, entryStart(state.tokens)) };
    default:
  }
  if (key === "mr" && !memory) return state;

  let { tokens } = state;
  if (result) {
    if (STARTS_NEW.test(key)) tokens = [];
    else if (!result.value) return key === "delete" ? cleared : state;
    else tokens = asEntry(result.value);
    if (key === "delete" && tokens.at(-1) === ")") tokens = tokens.slice(0, -1);
  }
  const name = (state.second && SECOND[key]) || key;
  const next = key === "mr" ? addEntry(tokens, asEntry(memory))
    : key === "Rand" ? addEntry(tokens, asEntry(fraction(BigInt(Math.floor(random() * 1e8)), 100000000n)))
      : EDITS[name](tokens);
  if (next.length > MAX_TOKENS) return state;
  return { ...state, tokens: next, result: null, repeat: next.length ? state.repeat : null };
}
