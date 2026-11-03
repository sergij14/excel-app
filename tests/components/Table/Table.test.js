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
});
