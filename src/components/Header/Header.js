import { AppComponent } from "../../core/AppComponent/AppComponent";
import { confirmDialog } from "../../core/DOM/confirmDialog";
import { $ } from "../../core/DOM/dom";
import { activeRoute } from "../../core/Router/Router";
import { debounce, escapeHtml } from "../../core/utils";
import { icon } from "../../icons";

export class Header extends AppComponent {
  static cn = "excel-header";

  constructor($el, config = {}) {
    super($el, { name: "Table", listeners: ["input", "click"], ...config });
  }

  prepare() {
    this.onInput = debounce(this.onInput, 300).bind(this);
  }

  getHTML() {
    const { tableTitle } = this.store.getStore();
    return `
        <input type="text" value="${escapeHtml(tableTitle)}" class="excel-title" aria-label="Table name" />
        <div class="excel-actions">
          <button data-type="delete" class="btn btn-danger-quiet">${icon("trash")}Delete</button>
          <button data-type="exit" class="btn">${icon("exit")}Exit</button>
        </div>
      `;
  }

  async onClick(ev) {
    const action = ev.target.closest("[data-type]")?.dataset.type;

    if (action === "delete") {
      const storageKey = `excel:${activeRoute.getParams().list[0]}`;
      const confirmed = await confirmDialog({
        title: "Delete this table?",
        message: "This permanently removes the table and its data.",
        confirmLabel: "Delete",
      });

      if (confirmed) {
        localStorage.removeItem(storageKey);
        activeRoute.navigate("/");
      }
    } else if (action === "exit") {
      activeRoute.navigate("/");
    }
  }

  onInput(ev) {
    const $target = $(ev.target);
    this.store.setStore((prev) => ({ ...prev, tableTitle: $target.text() }));
  }
}
