import { beforeEach, describe, expect, it } from "vitest";
import { $ } from "../../src/core/DOM/dom";

describe("Dom.attr", () => {
  let $el;

  beforeEach(() => {
    $el = $(document.createElement("div"));
    $el.$el.setAttribute("data-value", "old");
  });

  it("reads the attribute when no value is given", () => {
    expect($el.attr("data-value")).toBe("old");
  });

  it("writes a value and returns the Dom for chaining", () => {
    expect($el.attr("data-value", "new")).toBe($el);
    expect($el.$el.getAttribute("data-value")).toBe("new");
  });

  it("writes an empty string instead of reading", () => {
    expect($el.attr("data-value", "")).toBe($el);
    expect($el.$el.getAttribute("data-value")).toBe("");
  });

  it("writes 0 instead of reading", () => {
    expect($el.attr("data-value", 0)).toBe($el);
    expect($el.$el.getAttribute("data-value")).toBe("0");
  });
});
