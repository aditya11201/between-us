import assert from "node:assert/strict";
import { test } from "node:test";
import { clearLabel, createFormat, display, drawEntry, initialState, press } from "./calculatorModel.js";

const english = createFormat("en-US");
const names = { "*": "×", "/": "÷", "~": "sign", "<": "delete", C: "clear", x2: "x²", x3: "x³", xy: "xʸ", ex: "eˣ",
  "10x": "10ˣ", r2: "²√", r3: "³√", ry: "ʸ√", pi: "π", rand: "Rand", rad: "Rad" };
// "9 x2 =" is a list of keys. Without a space, every character is a key.
const split = keys => (keys.includes(" ") ? keys.split(" ") : [...keys]).map(key => names[key] ?? key);
const run = (keys, state = initialState) => split(keys).reduce((now, key) => press(now, key, () => 0.5901826), state);

const text = parts => parts.map(part => typeof part === "string" ? part
  : part.sup ? `^{${text(part.sup)}}` : part.sub ? `_{${text(part.sub)}}` : `[${text(part.index)}]`).join("");
function shown(state, format = english) {
  const { expression, value } = display(state, format);
  return expression.length ? `${text(expression)} ‖ ${text(value)}` : text(value);
}
function check(cases, format) {
  for (const [keys, expected] of cases) assert.equal(shown(run(keys), format), expected, keys);
}

test("multiplication and division go before addition and subtraction", () => check([
  ["12+3=", "12+3 ‖ 15"],
  ["2+3*4", "2+3×4"],
  ["2+3*4=", "2+3×4 ‖ 14"],
  ["2*3+4*5=", "2×3+4×5 ‖ 26"],
  ["8/2/2=", "8÷2÷2 ‖ 2"],
]));

test("equals repeats the last operation, and the result can be continued, replaced or edited", () => check([
  ["12+3==", "15+3 ‖ 18"],
  ["12+3===", "18+3 ‖ 21"],
  ["12+3=*", "15×"],
  ["12+3=*2=", "15×2 ‖ 30"],
  ["12+3=4", "4"],
  ["12+3=<", "1"],
  ["2+3=~", "(-5)"],
  ["2+3=%", "5%"],
  ["2/3=*3=", "0.66666667×3 ‖ 2"],
]));

test("equals applies the last operation to a new number until it is cleared or deleted", () => check([
  ["2+3*4==", "14×4 ‖ 56"],
  ["12+3=4=", "4+3 ‖ 7"],
  ["2+3*4=5==", "20×4 ‖ 80"],
  ["9-2=~=", "(-7)-2 ‖ -9"],
  ["12+3=C5=", "5"],
  ["12+3=4<5=", "5"],
  ["12+3=%=", "15% ‖ 0.15"],
  ["1/0=5=", "5"],
  ["9~=", "(-9)"],
]));

test("a second operator replaces the first and an unfinished sum does nothing on equals", () => check([
  ["5+*", "5×"],
  ["5+*3=", "5×3 ‖ 15"],
  ["-", "-"],
  ["-5", "-5"],
  ["-5+2=", "-5+2 ‖ -3"],
  ["5+=", "5+"],
  ["5=", "5"],
  ["7.=", "7."],
  ["4+2-=", "4+2- ‖ 6"],
]));

test("a percentage after plus or minus is a share of what stands before it", () => check([
  ["100+10%=", "100+10% ‖ 110"],
  ["100-10%=", "100-10% ‖ 90"],
  ["200*10%=", "200×10% ‖ 20"],
  ["50%=", "50% ‖ 0.5"],
  ["50%+2=", "50%+2 ‖ 2.5"],
  ["50%5", "50%5"],
  ["10%%", "(10%)%"],
]));

test("change sign wraps the last number and does nothing without one", () => check([
  ["9~", "(-9)"],
  ["9~~", "9"],
  ["5*3~", "5×(-3)"],
  ["5*3~=", "5×(-3) ‖ -15"],
  ["5*3~4", "5×(-3)×4"],
  ["~", "0"],
  ["~5", "5"],
  ["5-~3", "5-3"],
]));

test("C takes back the last entry, AC and holding delete clear everything", () => {
  check([["12+3C", "12+"], ["12+3CC", "0"], ["5*3~C", "5×"], ["12+3=C", "0"]]);
  assert.equal(shown(press(run("12+3"), "allClear")), "0");
  for (const [keys, label] of [["C", "AC"], ["12+3", "C"], ["12+", "AC"], ["12+3=", "AC"], ["5", "C"]]) {
    assert.equal(clearLabel(run(keys)), label, keys);
  }
});

test("delete steps back one key and first steps into a closed bracket", () => check([
  ["12+<", "12"],
  ["12+<<", "1"],
  ["12+<<<", "0"],
  ["50%<", "50"],
  ["5*3~<", "5×(-3)"],
  ["5*3~<<", "5×(-)"],
  ["9 r2 <", "√(9)"],
  ["9 r2 < <", "√()"],
  ["9 r2 < < <", "0"],
  ["2 x2 <", "2"],
]));

test("typed digits keep their form", () => check([
  ["0005", "5"],
  [".", "0."],
  [".5+..5=", "0.5+0.5 ‖ 1"],
  ["1.50+1=", "1.50+1 ‖ 2.5"],
  ["1234567*1000=", "1,234,567×1,000 ‖ 1,234,567,000"],
  ["123456789.123456789", "123,456,789.123456789"],
]));

test("division by zero is Undefined until a digit starts again", () => check([
  ["1/0=", "1÷0 ‖ Undefined"],
  ["1/0=7", "7"],
  ["1/0=+", "1÷0 ‖ Undefined"],
  ["1/0=~", "1÷0 ‖ Undefined"],
  ["1/0==", "1÷0 ‖ Undefined"],
]));

test("results are exact decimals with at most eight places, or an exponent", () => check([
  ["0.1+0.2=", "0.1+0.2 ‖ 0.3"],
  ["2/3*3=", "2÷3×3 ‖ 2"],
  ["2/3=", "2÷3 ‖ 0.66666667"],
  ["100/3=", "100÷3 ‖ 33.33333333"],
  ["9999999999*9999999999=", "9,999,999,999×9,999,999,999 ‖ 99,999,999,980,000,000,001"],
  ["9999999*9999999*999=", "9,999,999×9,999,999×999 ‖ 99,899,980,020,000,999"],
  ["9999999999*9999999999*9999999999=", "9,999,999,999×9,999,999,999×9,999,999,999 ‖ 1e30"],
  ["1/3000000000=", "1÷3,000,000,000 ‖ 3.33333333e-10"],
]));

test("a function wraps the entry before it", () => check([
  ["9 r2 =", "√(9) ‖ 3"],
  ["8 r3 =", "[3]√(8) ‖ 2"],
  ["8 ry", "√(8)"],
  ["8 ry 3 =", "[3]√(8) ‖ 2"],
  ["3 0 sin =", "sin(30) ‖ 0.5"],
  ["3 0 sin cos", "cos(sin(30))"],
  ["1 0 0 log =", "log_{10}(100) ‖ 2"],
  ["1 ln =", "ln(1) ‖ 0"],
  ["4 1/x =", "(1÷4) ‖ 0.25"],
  ["5 x! =", "5! ‖ 120"],
  ["5 x! x2 =", "5!^{2} ‖ 14,400"],
  ["2 ex =", "𝑒^{2} ‖ 7.3890561"],
  ["2 10x =", "10^{2} ‖ 100"],
  ["1 sinh =", "sinh(1) ‖ 1.17520119"],
  ["2 + 9 r2 =", "2+√(9) ‖ 5"],
  ["9 r2 = x2 =", "3^{2} ‖ 9"],
]));

test("a function without an entry waits for its number", () => check([
  ["sin 3 0 =", "sin(30) ‖ 0.5"],
  ["sin =", "sin()"],
  ["r2 1 6 =", "√(16) ‖ 4"],
]));

test("powers go from the right and before the minus sign", () => check([
  ["9 x2 =", "9^{2} ‖ 81"],
  ["2 x3 + 1 =", "2^{3}+1 ‖ 9"],
  ["2 xy", "2"],
  ["2 xy 1 0 =", "2^{10} ‖ 1,024"],
  ["2 xy 3 xy 2 =", "2^{3^{2}} ‖ 512"],
  ["1 - 9 x2 =", "1-9^{2} ‖ -80"],
  ["2 xy 3 ~ =", "2^{(-3)} ‖ 0.125"],
]));

test("constants, exponents, brackets, memory and random numbers", () => {
  check([
    ["pi =", "π ‖ 3.14159265"],
    ["e =", "𝑒 ‖ 2.71828183"],
    ["2 pi =", "2π ‖ 6.28318531"],
    ["5 EE", "5e"],
    ["5 EE 3 + 1 =", "5e3+1 ‖ 5,001"],
    ["5 EE - 3 =", "5e-3 ‖ 0.005"],
    ["( 2 +", "(2+)"],
    ["( 2 + 3 ) * 4 =", "(2+3)×4 ‖ 20"],
    ["( 2 + 3 =", "(2+3) ‖ 5"],
    ["5 m+ C mr", "5"],
    ["5 m+ C m- mr", "5"],
    ["5 m+ C 2 * mr =", "2×5 ‖ 10"],
    ["5 m+ C 2 m- C mr", "3"],
    ["5 m+ C mc mr", "0"],
    ["rand +", "0.5901826+"],
  ]);
  assert.ok(run("5 m+ C").memory);
  assert.equal(run("5 m+ mc").memory, null);
});

test("angles are degrees until the key switches to radians", () => check([
  ["1 8 0 sin =", "sin(180) ‖ 0"],
  ["9 0 cos =", "cos(90) ‖ 0"],
  ["9 0 tan =", "tan(90) ‖ Undefined"],
  ["4 5 tan =", "tan(45) ‖ 1"],
  ["rad 1 sin =", "sin(1) ‖ 0.84147098"],
  ["rad pi sin =", "sin(π) ‖ 0"],
  ["rad rad 3 0 sin =", "sin(30) ‖ 0.5"],
  ["9 ~ r2 =", "√((-9)) ‖ Undefined"],
]));

test("2nd changes the second functions", () => check([
  ["2nd . 5 sin =", "sin^{-1}(0.5) ‖ 30"],
  ["2nd 8 log =", "log_{2}(8) ‖ 3"],
  ["2nd 8 ln 2 =", "log_{2}(8) ‖ 3"],
  ["2nd 3 ex 2 =", "2^{3} ‖ 8"],
  ["2nd 5 10x =", "2^{5} ‖ 32"],
  ["2nd 0 tanh =", "tanh^{-1}(0) ‖ 0"],
]));

test("history keeps fifty finished sums, newest first, and an entry can be used again", () => {
  let state = run("2/3=");
  assert.equal(state.history.length, 1);
  assert.equal(run("1/0=", state).history.length, 1);
  assert.equal(run("C5=", state).history.length, 1);
  state = run("9999999*9999999*999=", state);
  const [newest, first] = state.history.map(entry => drawEntry(entry, english));
  assert.equal(text(newest.expression), "9,999,999×9,999,999×999");
  assert.equal(text(newest.value), "9.99e16");
  assert.equal(text(first.expression), "2÷3");
  const again = press(run("7+", state), { recall: state.history[1] });
  assert.equal(shown(again), "0.66666667");
  assert.equal(shown(run("*3=", again)), "0.66666667×3 ‖ 2");
  assert.equal(shown(run("4", again)), "4");
  for (let i = 0; i < 60; i++) state = run("1+1=", state);
  assert.equal(state.history.length, 50);
  assert.equal(press(state, "forget").history.length, 0);
});

test("numbers follow the locale", () => check([
  ["1234567.50*2=", "1.234.567,50×2 ‖ 2.469.135"],
  ["1/3000000000=", "1÷3.000.000.000 ‖ 3,33333333e-10"],
], createFormat("id-ID")));

test("no input can freeze the page", () => {
  const started = performance.now();
  check([
    ["9 9 9 9 9 9 9 9 9 x! =", "999,999,999! ‖ Undefined"],
    ["9 xy 9 xy 9 xy 9 =", "9^{9^{9^{9}}} ‖ Undefined"],
    ["1 EE 9 9 9 9 9 9 =", "1e999999 ‖ Undefined"],
    ["1 EE - 9 9 9 9 9 9 =", "1e-999999 ‖ 0"],
    ["2 0 0 x! =", "200! ‖ 7.88657867e374"],
  ]);
  run(`${"1 . 0 0 0 0 0 1 xy 9 9 9 9 9 9 * ".repeat(100)}1 =`);
  run("( ".repeat(5000) + "1 =");
  run("sin ".repeat(5000) + "1 =");
  run(`${"7 ".repeat(5000)}x2 =`);
  run(`2 ${"x3 ".repeat(5000)}=`);
  assert.ok(performance.now() - started < 3000);
});
