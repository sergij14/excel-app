export function confirmDialog({ title, message, confirmLabel }) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "dialog";
    dialog.innerHTML = `
      <form method="dialog" class="dialog-form">
        <h2 class="dialog-title">${title}</h2>
        <p class="dialog-message">${message}</p>
        <div class="dialog-actions">
          <button class="btn" value="cancel">Cancel</button>
          <button class="btn btn-danger" value="confirm">${confirmLabel}</button>
        </div>
      </form>
    `;

    // The form fills the dialog, so a click that targets the dialog itself landed on the backdrop.
    dialog.addEventListener("click", (ev) => {
      if (ev.target === dialog) {
        dialog.close();
      }
    });

    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });

    document.body.append(dialog);
    dialog.showModal();
  });
}
