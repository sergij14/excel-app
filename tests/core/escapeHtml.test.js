import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTable } from "../../src/components/Table/table.template";
import { Header } from "../../src/components/Header/Header";
import { $ } from "../../src/core/DOM/dom";
import { escapeHtml } from "../../src/core/utils";
import { DashboardPage } from "../../src/pages/DashboardPage";

const NASTY = `Q3 "final" <img src=x onerror="window.hacked=1"> & 'more'`;

function emptyState(overrides = {}) {
  return {
    colState: {},
    rowState: {},
    dataState: {},
    dataStyles: {},
    ...overrides,
  };
}

function render(html) {
  const container = document.createElement("div");
  container.innerHTML = html;
  return container;
}

describe("escapeHtml", () => {
  it("escapes every HTML-significant character", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });

  it("does not double-escape an ampersand", () => {
    expect(escapeHtml("&lt;")).toBe("&amp;lt;");
  });

  it("stringifies numbers, such as evaluated formula results", () => {
    expect(escapeHtml(3)).toBe("3");
  });
});

describe("rendering stored text", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("cell text renders literally and keeps its raw value", () => {
    const table = render(
      createTable(1, emptyState({ dataState: { "0:0": NASTY } }))
    );
    const cell = table.querySelector('[data-id="0:0"]');

    expect(table.querySelector("img")).toBeNull();
    expect(cell.dataset.value).toBe(NASTY);
    expect(cell.textContent.trim()).toBe(NASTY);
  });

  it("a formula that fails to parse still renders literally", () => {
    const value = `=<img src=x>`;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const table = render(
      createTable(1, emptyState({ dataState: { "0:0": value } }))
    );

    expect(table.querySelector("img")).toBeNull();
    expect(table.querySelector('[data-id="0:0"]').dataset.value).toBe(value);
  });

  it("formula results still render", () => {
    const table = render(
      createTable(1, emptyState({ dataState: { "0:0": "=1+2" } }))
    );
    const cell = table.querySelector('[data-id="0:0"]');

    expect(cell.textContent.trim()).toBe("3");
    expect(cell.dataset.value).toBe("=1+2");
  });

  it("the title input keeps a title with quotes intact", () => {
    const store = { getStore: () => ({ tableTitle: NASTY }) };
    const header = new Header($(document.createElement("div")), { store });
    const rendered = render(header.getHTML());

    expect(rendered.querySelector("img")).toBeNull();
    expect(rendered.querySelector("input").value).toBe(NASTY);
  });

  it("the dashboard shows a title as text, not HTML", () => {
    localStorage.setItem(
      "excel:1700000000000",
      JSON.stringify({ tableTitle: NASTY, date: "11/14/2023" })
    );

    const { $el } = new DashboardPage().getContainer();

    expect($el.querySelector("img")).toBeNull();
    expect($el.querySelector(".dashboard-card-title").textContent).toBe(NASTY);
  });
});
