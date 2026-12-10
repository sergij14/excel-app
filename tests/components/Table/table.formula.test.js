import { afterEach, describe, expect, it, vi } from "vitest";
import { Sheet } from "../../../src/components/Table/table.sheet";

// The value a formula gives in a sheet of its own.
function sheetWith(formula) {
  return new Sheet({ rows: 20, cols: 26 }, { "0:0": formula });
}
const parse = (formula = "") => sheetWith(formula).value("0:0");

describe("formula evaluation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns non-formula values untouched", () => {
    expect(parse("hello")).toBe("hello");
    expect(parse("2+2")).toBe("2+2");
    expect(parse("")).toBe("");
    expect(parse()).toBe("");
  });

  it.each([
    ["=2+2", 4],
    ["=2+3*4", 14],
    ["=(2+3)*4", 20],
    ["=10-4-3", 3],
    ["=20/2/5", 2],
    ["=7%4", 3],
    ["=2**3", 8],
    ["=2**3**2", 512],
    ["=2**-1", 0.5],
    ["=-2**2", -4],
    ["=-(2+3)", -5],
    ["=--2", 2],
    ["=+2", 2],
    ["=1.5+.5", 2],
    ["=1e3", 1000],
    ["=2.5E-1", 0.25],
    ["= 2 + 2 ", 4],
    ["=0", 0],
  ])("evaluates arithmetic: %s", (formula, expected) => {
    expect(parse(formula)).toBe(expected);
  });

  it.each([
    ["=Math.sqrt(16)", 4],
    ["=Math.max(1, 5, 3)", 5],
    ["=Math.pow(2, 3) + 1", 9],
    ["=Math.abs(Math.min(-4, 2))", 4],
    ["=Math.max()", -Infinity],
    ["=Math.PI", Math.PI],
    ["=2*Math.E", 2 * Math.E],
  ])("evaluates Math members: %s", (formula, expected) => {
    expect(parse(formula)).toBe(expected);
  });

  it("keeps JavaScript's results for undefined arithmetic", () => {
    expect(parse("=1/0")).toBe(Infinity);
    expect(parse("=Math.sqrt(-1)")).toBeNaN();
  });

  it.each([
    "=",
    "=2+",
    "=(2+3",
    "=2+3)",
    "=2 2",
    "=1.2.3",
    "=1e",
    "=2^3",
    "=Math",
    "=Math.sqrt",
    "=Math.sqrt(",
    "=Math.sqrt(1,)",
    "=Math.PI()",
    "=Math.nope(1)",
    "=math.sqrt(16)",
    "=Infinity",
    '="a"+"b"',
  ])("returns the raw text for invalid formula: %s", (formula) => {
    const sheet = sheetWith(formula);
    expect(sheet.value("0:0")).toBe(formula);
    expect(sheet.error("0:0")).not.toBe("");
  });

  it.each([
    "=alert(1)",
    "=window",
    "=globalThis",
    "=this",
    "=document.cookie",
    "=localStorage.clear()",
    "=Math.constructor",
    "=Math.__proto__",
    '=Math.constructor.constructor("return 1")()',
    '=Math.max.constructor("return 1")()',
    "=(function(){return 1})()",
    "=(()=>1)()",
    "=x=1",
    "=2 constructor",
  ])("does not execute code: %s", (formula) => {
    expect(parse(formula)).toBe(formula);
  });

  it("does not run side effects from a formula", () => {
    const sideEffect = vi.fn();
    vi.stubGlobal("sideEffect", sideEffect);

    expect(parse("=sideEffect()")).toBe("=sideEffect()");
    expect(sideEffect).not.toHaveBeenCalled();
  });

  it("survives pathologically nested input", () => {
    const formula = `=${"(".repeat(100000)}1${")".repeat(100000)}`;
    expect(parse(formula)).toBe(formula);
  });
});
