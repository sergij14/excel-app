import { beforeEach, describe, expect, it, vi } from "vitest";
import { Excel } from "../../../src/components/Excel";
import { Formula } from "../../../src/components/Formula/Formula";
import { Table } from "../../../src/components/Table/Table";
import { Store } from "../../../src/core/Store/Store";

function setup(dataState = {}, onStoreWrite = () => {}) {
  const store = new Store({
    colState: {},
    rowState: {},
    dataState,
    dataStyles: {},
    currentText: "",
  });
  store.subscribe(onStoreWrite);

  const excel = new Excel({ components: [Formula, Table], store });
  document.body.append(excel.getContainer().$el);
  excel.init();

  return { store, formula: document.querySelector(".excel-formula-input") };
}

const cell = (id) => document.querySelector(`[data-id="${id}"]`);

function select(id) {
  cell(id).dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
}

function typeInto(id, text) {
  cell(id).textContent = text;
  cell(id).dispatchEvent(new Event("input", { bubbles: true }));
}

describe("Table and formula bar", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    // jsdom doesn't implement scrollIntoView.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("clearing two cells in a row empties the formula bar both times", () => {
    const { formula } = setup({ "0:0": "first", "0:1": "second" });

    select("0:0");
    typeInto("0:0", "");
    expect(formula.value).toBe("");

    select("0:1");
    expect(formula.value).toBe("second");
    typeInto("0:1", "");
    expect(formula.value).toBe("");
  });

  it("an edit matching the previously edited text still reaches the formula bar", () => {
    const { formula } = setup({ "0:1": "hello" });

    select("0:0");
    typeInto("0:0", "same");
    select("0:1");
    expect(formula.value).toBe("hello");

    typeInto("0:1", "same");
    expect(formula.value).toBe("same");
  });

  it("tracks the selected cell's raw value as currentText", () => {
    const { store } = setup({ "0:0": "=1+2" });

    select("0:1");
    expect(store.getStore().currentText).toBe("");

    select("0:0");
    expect(store.getStore().currentText).toBe("=1+2");
  });

  it("does not write to the store when an untouched table opens or empty cells are selected", () => {
    const onStoreWrite = vi.fn();
    setup({}, onStoreWrite);

    select("0:1");
    select("3:3");

    expect(onStoreWrite).not.toHaveBeenCalled();
  });

  it("shows the selected cell's formula and every other cell's result", () => {
    setup({ "0:0": "=1+2", "0:1": "=A1*2" });

    select("0:0");
    expect(cell("0:0").textContent).toBe("=1+2");
    expect(cell("0:1").textContent.trim()).toBe("6");

    select("0:1");
    expect(cell("0:0").textContent).toBe("3");
    expect(cell("0:1").textContent).toBe("=A1*2");
  });

  it("updates cells that read an edited cell", () => {
    setup({ "0:0": "1", "0:1": "=A1*10", "0:2": "=B1+1" });

    select("0:0");
    typeInto("0:0", "5");

    expect(cell("0:1").textContent).toBe("50");
    expect(cell("0:2").textContent).toBe("51");
  });

  it("updates cells that read a cell edited from the formula bar", () => {
    const { formula } = setup({ "1:0": "=A1+1" });

    select("0:0");
    formula.value = "41";
    formula.dispatchEvent(new Event("input", { bubbles: true }));

    expect(cell("1:0").textContent).toBe("42");
  });

  it("marks a cell whose result is an error and explains why", () => {
    setup({ "0:1": "=A1" });

    select("0:0");
    typeInto("0:0", "=B1");

    expect(cell("0:1").textContent).toBe("#CYCLE!");
    expect(cell("0:1").classList).toContain("cell-error");
    expect(cell("0:1").title).toBe("Circular reference: B1 → A1 → B1");

    typeInto("0:0", "7");

    expect(cell("0:1").textContent).toBe("7");
    expect(cell("0:1").classList).not.toContain("cell-error");
    expect(cell("0:1").title).toBe("");
  });
});
