import { createTable } from "./table.template";
import { getNextCellSelector, resizeHandler } from "./table.helpers";
import { TableSelection } from "./TableSelection";
import { Sheet } from "./table.sheet";
import { $ } from "../../core/DOM/dom";
import { CHAR_CODES, DEFAULT_STYLES } from "../../constants";
import { AppComponent } from "../../core/AppComponent/AppComponent";

export class Table extends AppComponent {
  static cn = "excel-table";
  static ROWS_COUNT = 20;
  static COLS_COUNT = CHAR_CODES.Z - CHAR_CODES.A + 1;

  constructor($el, config = {}) {
    super($el, {
      name: "Table",
      listeners: ["mousedown", "keydown", "input"],
      ...config,
    });
  }

  getHTML() {
    return createTable(Table.ROWS_COUNT, this.store.getStore(), this.sheet);
  }

  prepare() {
    this.selection = new TableSelection();
    this.sheet = new Sheet(
      { rows: Table.ROWS_COUNT, cols: Table.COLS_COUNT },
      this.store.getStore().dataState
    );
  }

  // The selected cell is the one being edited, so it shows its formula; the
  // cell it replaces goes back to showing its result.
  selectCell($cell, { group = false } = {}) {
    const $previous = this.selection.current?.$cell;
    if ($previous && $previous.$el !== $cell.$el) {
      this.showResult($previous);
    }
    $cell.text($cell.attr("data-value"));

    const currentStyles = $cell.getStyle(Object.keys(DEFAULT_STYLES));

    this.emit(`${this.name}:Select`, { $cell, currentStyles });
    this.syncCurrentText($cell.attr("data-value"));

    const colId = $cell.attr("data-col");
    const rowId = parseInt($cell.attr("data-row")) + 1;

    const $col = this.$el.find(`[data-is-col="${colId}"]`);
    const $row = this.$el.find(`[data-is-row="${rowId}"]`);

    const selection = { $cell, $col, $row };

    if (group) {
      return this.selection.selectGroup(selection);
    }
    this.selection.select(selection);
  }

  // Store writes trigger a save, so skip no-ops: otherwise just opening a new table would save it.
  syncCurrentText(text) {
    if (this.store.getStore().currentText !== text) {
      this.store.setStore((prev) => ({ ...prev, currentText: text }));
    }
  }

  init() {
    super.init();
    const $cell = this.$el.find('[data-id="0:0"]');
    this.selectCell($cell);

    this.subscribe("Formula:Input", (text) => {
      const { $cell } = this.selection.current;
      $cell.attr("data-value", text).text(text);
      this.updateCell($cell, text);
    });

    this.subscribe("Formula:InputDone", () => {
      this.selection.current.$cell.focus();
    });

    this.subscribe("Toolbar:ApplyStyle", (value) => {
      this.selection.applyStyle(value);
      this.selection.group.forEach(({ $cell }) => {
        const { id } = $cell.dataset;
        this.store.setStore((prev) => ({
          ...prev,
          dataStyles: {
            ...prev.dataStyles,
            [id]: {
              ...(prev.dataStyles[id] || {}),
              ...value,
            },
          },
        }));
      });
    });
  }

  async resizeTable(ev) {
    try {
      const { id, value, type } = await resizeHandler(ev, this.$el);
      const stateStype = [`${type}State`];

      this.store.setStore((prev) => ({
        ...prev,
        [stateStype]: {
          ...prev[stateStype],
          [id]: value,
        },
      }));
    } catch (err) {
      console.warn("Table: resize error", err);
    }
  }

  onMousedown(ev) {
    if (ev.target.dataset.resize) {
      this.resizeTable(ev);
    } else if (ev.target.dataset.type === "cell") {
      if (ev.ctrlKey) {
        return this.selectCell($(ev.target), { group: true });
      }
      this.selectCell($(ev.target));
    }
  }

  showResult($cell) {
    $cell.text(this.sheet.display($cell.dataset.id));
    this.markError($cell);
  }

  markError($cell) {
    const error = this.sheet.error($cell.dataset.id);
    $cell.attr("title", error);
    if (error) $cell.addClass("cell-error");
    else $cell.removeClass("cell-error");
  }

  // Recalculates the cells that read this one, directly or not, and updates
  // only those in the DOM. The edited cell keeps showing what was typed.
  updateCell($cell, text) {
    const { id } = $cell.dataset;

    for (const changed of this.sheet.set(id, text)) {
      if (changed !== id) {
        this.showResult(this.$el.find(`[data-id="${changed}"]`));
      }
    }
    this.markError($cell);
    this.updateCellInStore(id, text);
  }

  updateCellInStore(id, text) {
    this.store.setStore((prev) => ({
      ...prev,
      currentText: text,
      dataState: { ...prev.dataState, [id]: text },
    }));
  }

  onInput(ev) {
    const $target = $(ev.target);
    const text = $target.text();
    $target.attr("data-value", text);

    this.updateCell($target, text);
  }

  onKeydown(ev) {
    const keys = [
      "Enter",
      "Tab",
      "ArrowRight",
      "ArrowLeft",
      "ArrowUp",
      "ArrowDown",
    ];
    const { key } = ev;

    if (keys.includes(key)) {
      ev.preventDefault();
      const id = this.selection.current.$cell.dataset.id.split(":").map(Number);

      const $next = this.$el.find(
        getNextCellSelector(key, {
          id,
          maxRow: Table.ROWS_COUNT,
          maxCol: Table.COLS_COUNT,
        })
      );

      this.selectCell($next);
    }
  }
}
