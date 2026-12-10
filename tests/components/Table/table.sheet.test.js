import { describe, expect, it } from "vitest";
import { Sheet } from "../../../src/components/Table/table.sheet";
import { cellName } from "../../../src/components/Table/table.formula";

const GRID = { rows: 20, cols: 26 };

// Cells by name ("A1") instead of id ("0:0"), to keep tests readable.
function id(name) {
  const [, letters, digits] = name.match(/^([A-Z]+)(\d+)$/);
  const col = [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  return `${Number(digits) - 1}:${col}`;
}

function sheetOf(cells) {
  const byId = Object.fromEntries(
    Object.entries(cells).map(([name, raw]) => [id(name), raw])
  );
  const sheet = new Sheet(GRID, byId);

  return {
    sheet,
    value: (name) => sheet.value(id(name)),
    display: (name) => sheet.display(id(name)),
    error: (name) => sheet.error(id(name)),
    set: (name, raw) => [...sheet.set(id(name), raw)].map(toName),
  };
}

function toName(cellId) {
  const [row, col] = cellId.split(":").map(Number);
  return cellName({ row, col });
}

describe("Sheet", () => {
  describe("references", () => {
    it("reads other cells", () => {
      const { value } = sheetOf({ A1: "2", B1: "3", C1: "=A1*B1+1" });

      expect(value("C1")).toBe(7);
    });

    it("accepts lowercase references", () => {
      expect(sheetOf({ A1: "2", B1: "=a1*2" }).value("B1")).toBe(4);
    });

    it("treats empty cells as 0 in arithmetic", () => {
      expect(sheetOf({ B1: "=A1+1" }).value("B1")).toBe(1);
    });

    it("treats numeric text as a number", () => {
      expect(sheetOf({ A1: " 1.5e1 ", B1: "=A1*2" }).value("B1")).toBe(30);
    });

    it("keeps text when a formula is only a reference", () => {
      expect(sheetOf({ A1: "hello", B1: "=A1" }).value("B1")).toBe("hello");
      expect(sheetOf({ B1: "=A1" }).value("B1")).toBe(0);
    });

    it("gives #VALUE! for arithmetic on text", () => {
      const { display, error } = sheetOf({ A1: "hello", B1: "=A1+1" });

      expect(display("B1")).toBe("#VALUE!");
      expect(error("B1")).toBe('"hello" is not a number');
    });

    it("gives #VALUE! for a reference to a formula that didn't parse", () => {
      expect(sheetOf({ A1: "=2+", B1: "=A1+1" }).display("B1")).toBe("#VALUE!");
    });

    it.each([
      ["a row past the last", "=A21"],
      ["a column past Z", "=AA1"],
      ["row zero", "=A0"],
      ["a range that leaves the table", "=SUM(A19:A22)"],
    ])("gives #REF! for %s", (_, formula) => {
      const { display, error } = sheetOf({ B1: formula });

      expect(display("B1")).toBe("#REF!");
      expect(error("B1")).toMatch(/is outside the table$/);
    });

    it("passes an error on to every cell downstream", () => {
      const { display } = sheetOf({ A1: "=Z99", B1: "=A1+1", C1: "=SUM(B1)" });

      expect(display("B1")).toBe("#REF!");
      expect(display("C1")).toBe("#REF!");
    });

    it("lists a formula's precedents", () => {
      const { sheet } = sheetOf({ C1: "=A1+SUM(A2:B2)" });

      expect(sheet.precedents(id("C1")).map(toName).sort()).toEqual([
        "A1",
        "A2",
        "B2",
      ]);
    });
  });

  describe("functions", () => {
    const cells = { A1: "1", A2: "2", A3: "x", A4: "", A5: "=A1+A2" };

    it.each([
      ["=SUM(A1:A5)", 6],
      ["=AVERAGE(A1:A5)", 2],
      ["=MIN(A1:A5)", 1],
      ["=MAX(A1:A5)", 3],
      ["=COUNT(A1:A5)", 3],
      ["=SUM(A5:A1)", 6],
      ["=SUM(A1:A2, 10, A5)", 16],
      ["=SUM(A1, A3)", 1],
      ["=sum(a1:a2)*2", 6],
      ["=SUM()", 0],
      ["=MAX(A3:A4)", 0],
      ["=Math.max(A1, A2) + SUM(A1:A2)", 5],
    ])("%s", (formula, expected) => {
      expect(sheetOf({ ...cells, B1: formula }).value("B1")).toBe(expected);
    });

    it("skips text and empty cells in a range but not in a direct value", () => {
      expect(sheetOf({ ...cells, B1: "=SUM(A1:A3)" }).value("B1")).toBe(3);
      expect(sheetOf({ ...cells, B1: "=SUM(A3+1)" }).display("B1")).toBe(
        "#VALUE!"
      );
    });

    it("gives #DIV/0! for the average of no numbers", () => {
      expect(sheetOf({ B1: "=AVERAGE(A1:A3)" }).display("B1")).toBe("#DIV/0!");
    });

    it("passes on an error inside a range", () => {
      expect(sheetOf({ A1: "=A30", B1: "=SUM(A1:A2)" }).display("B1")).toBe(
        "#REF!"
      );
    });

    it.each(["=SUM(A1:)", "=SUM(A1:2)", "=A1:A2", "=SUM", "=UNKNOWN(1)", "=constructor()"])(
      "rejects %s",
      (formula) => {
        const { value, error } = sheetOf({ B1: formula });

        expect(value("B1")).toBe(formula);
        expect(error("B1")).not.toBe("");
      }
    );
  });

  describe("recalculation", () => {
    it("updates cells that read an edited cell, directly or not", () => {
      const { value, set } = sheetOf({ A1: "1", B1: "=A1*2", C1: "=B1+1" });

      set("A1", "10");

      expect(value("B1")).toBe(20);
      expect(value("C1")).toBe(21);
    });

    it("computes a cell only after everything it reads", () => {
      // D1 reads A1 along two paths; it is only right if both are done first.
      const { value, set } = sheetOf({
        A1: "1",
        B1: "=A1+1",
        C1: "=A1*10",
        D1: "=B1+C1",
      });
      expect(value("D1")).toBe(12);

      set("A1", "2");

      expect(value("D1")).toBe(23);
    });

    it("returns the edited cell and its dependents, and nothing else", () => {
      const { set } = sheetOf({
        A1: "1",
        B1: "=A1",
        C1: "=B1",
        D1: "5",
        E1: "=D1",
      });

      expect(set("A1", "2").sort()).toEqual(["A1", "B1", "C1"]);
    });

    it("loads cells in any order", () => {
      const { value } = sheetOf({ C1: "=B1+1", B1: "=A1+1", A1: "1" });

      expect(value("C1")).toBe(3);
    });

    it("follows a formula when its references change", () => {
      const { display, set } = sheetOf({ A1: "1", C1: "100", B1: "=A1" });

      set("B1", "=C1");
      expect(display("B1")).toBe("100");
      expect(set("A1", "2")).toEqual(["A1"]);
      expect(display("B1")).toBe("100");
    });

    it("updates dependents when a cell is cleared", () => {
      const { value, set } = sheetOf({ A1: "5", B1: "=A1*3" });

      set("A1", "");

      expect(value("A1")).toBe("");
      expect(value("B1")).toBe(0);
    });

    it("updates dependents of a cell that was empty", () => {
      const { value, set } = sheetOf({ B1: "=A1*3" });

      set("A1", "4");

      expect(value("B1")).toBe(12);
    });
  });

  describe("cycles", () => {
    it("marks a cell that reads itself", () => {
      const { display, error } = sheetOf({ A1: "=A1+1" });

      expect(display("A1")).toBe("#CYCLE!");
      expect(error("A1")).toBe("Circular reference: A1 → A1");
    });

    it("marks every cell on a cycle with the path from it", () => {
      const { display, error } = sheetOf({ A1: "=B1", B1: "=C1+1", C1: "=A1" });

      expect(display("A1")).toBe("#CYCLE!");
      expect(display("B1")).toBe("#CYCLE!");
      expect(error("A1")).toBe("Circular reference: A1 → B1 → C1 → A1");
      expect(error("C1")).toBe("Circular reference: C1 → A1 → B1 → C1");
    });

    it("marks cells that read from a cycle without being on it", () => {
      const { display, error } = sheetOf({ A1: "=B1", B1: "=A1", C1: "=A1*2" });

      expect(display("C1")).toBe("#CYCLE!");
      expect(error("C1")).toBe("Reads from a cell with a circular reference");
    });

    it("finds a cycle through a range", () => {
      expect(sheetOf({ A3: "=SUM(A1:A5)" }).display("A3")).toBe("#CYCLE!");
    });

    it("recovers once the cycle is broken", () => {
      const { display, set } = sheetOf({ A1: "=B1", B1: "=A1+1", C1: "=A1*2" });

      set("B1", "5");

      expect(display("A1")).toBe("5");
      expect(display("C1")).toBe("10");
    });

    it("leaves cells outside the cycle alone", () => {
      const { value } = sheetOf({ A1: "=B1", B1: "=A1", C1: "2", D1: "=C1*2" });

      expect(value("D1")).toBe(4);
    });
  });

  describe("display", () => {
    it.each([
      ["=0.1+0.2", "0.3"],
      ["=1/3", "0.333333333333333"],
      ["=2*3", "6"],
      ["=1/0", "Infinity"],
      ["=1e21", "1e+21"],
      ["plain text", "plain text"],
    ])("%s shows as %s", (raw, shown) => {
      expect(sheetOf({ A1: raw }).display("A1")).toBe(shown);
    });
  });
});
