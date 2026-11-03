import { beforeEach, describe, expect, it, vi } from "vitest";
import { confirmDialog } from "../../src/core/DOM/confirmDialog";

function open() {
  const result = confirmDialog({
    title: "Delete this table?",
    message: "This permanently removes the table.",
    confirmLabel: "Delete",
  });

  return { result, dialog: document.querySelector("dialog") };
}

function closeWith(dialog, returnValue) {
  dialog.returnValue = returnValue;
  dialog.dispatchEvent(new Event("close"));
}

describe("confirmDialog", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    // jsdom doesn't implement the modal dialog methods.
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event("close"));
    };
  });

  it("opens as a modal with the given text", () => {
    const { dialog } = open();

    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledOnce();
    expect(dialog.querySelector("h2").textContent).toBe("Delete this table?");
    expect(dialog.querySelector('[value="confirm"]').textContent).toBe("Delete");
  });

  it("resolves true when confirmed", async () => {
    const { result, dialog } = open();
    closeWith(dialog, "confirm");

    await expect(result).resolves.toBe(true);
  });

  it("resolves false when cancelled", async () => {
    const { result, dialog } = open();
    closeWith(dialog, "cancel");

    await expect(result).resolves.toBe(false);
  });

  it("resolves false when dismissed with Escape", async () => {
    const { result, dialog } = open();
    closeWith(dialog, "");

    await expect(result).resolves.toBe(false);
  });

  it("closes on a backdrop click but not on a click inside the form", async () => {
    const { result, dialog } = open();

    dialog.querySelector("h2").click();
    expect(document.querySelector("dialog")).not.toBeNull();

    dialog.click();
    await expect(result).resolves.toBe(false);
  });

  it("removes the dialog once closed", () => {
    const { dialog } = open();
    closeWith(dialog, "cancel");

    expect(document.querySelector("dialog")).toBeNull();
  });
});
