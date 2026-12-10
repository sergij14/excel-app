import {
  FormulaError,
  cellName,
  evaluateFormula,
  parseFormula,
  references,
} from "./table.formula";

// Cell ids are "row:col", zero-based, as in the table's data-id.
const toId = ({ row, col }) => `${row}:${col}`;
const toName = (id) => {
  const [row, col] = id.split(":").map(Number);
  return cellName({ row, col });
};

// Keeps every cell's value up to date. Each formula's references form a
// dependency graph: an edit recalculates the edited cell and the cells
// downstream of it, each once and only after everything it reads, and leaves
// the rest of the sheet alone.
export class Sheet {
  #raw = new Map(); // id -> text as typed
  #formulas = new Map(); // id -> { node } or { error } for text starting "="
  #values = new Map(); // id -> number, text or FormulaError
  #precedents = new Map(); // id -> ids it reads
  #dependents = new Map(); // id -> ids that read it

  constructor({ rows, cols }, cells = {}) {
    this.rows = rows;
    this.cols = cols;

    for (const [id, raw] of Object.entries(cells)) {
      this.#store(id, raw);
    }
    this.#recalculate(this.#raw.keys());
  }

  // Sets a cell's text. Returns the ids whose value may have changed: the
  // cell and everything downstream of it.
  set(id, raw = "") {
    this.#store(id, raw);
    return this.#recalculate([id]);
  }

  raw(id) {
    return this.#raw.get(id) ?? "";
  }

  // A number, text, or FormulaError. Empty cells are "".
  value(id) {
    return this.#values.get(id) ?? "";
  }

  // What the cell shows: an error's code, a number without floating-point
  // noise (0.1+0.2 shows 0.3), or the text. A formula that doesn't parse
  // shows as typed.
  display(id) {
    const value = this.value(id);
    if (value instanceof FormulaError) return value.code;
    if (typeof value === "number") return formatNumber(value);
    return value;
  }

  // Why a cell shows an error, or why its formula is shown as typed.
  error(id) {
    const value = this.value(id);
    if (value instanceof FormulaError) return value.message;
    return this.#formulas.get(id)?.error ?? "";
  }

  // Ids of the cells a cell's formula reads, for tests and debugging.
  precedents(id) {
    return [...(this.#precedents.get(id) ?? [])];
  }

  #store(id, raw) {
    this.#unlink(id);
    this.#formulas.delete(id);

    if (raw === "") {
      this.#raw.delete(id);
      return;
    }

    this.#raw.set(id, raw);
    if (!raw.startsWith("=")) return;

    let node;
    try {
      node = parseFormula(raw.slice(1));
    } catch (err) {
      // Includes RangeError from absurdly deep nesting.
      this.#formulas.set(id, { error: err.message });
      return;
    }

    this.#formulas.set(id, { node });
    for (const address of references(node)) {
      if (this.#inBounds(address)) {
        this.#link(id, toId(address));
      }
    }
  }

  #link(id, precedent) {
    if (!this.#precedents.has(id)) this.#precedents.set(id, new Set());
    if (!this.#dependents.has(precedent)) this.#dependents.set(precedent, new Set());

    this.#precedents.get(id).add(precedent);
    this.#dependents.get(precedent).add(id);
  }

  #unlink(id) {
    for (const precedent of this.#precedents.get(id) ?? []) {
      const dependents = this.#dependents.get(precedent);
      dependents.delete(id);
      if (!dependents.size) this.#dependents.delete(precedent);
    }
    this.#precedents.delete(id);
  }

  #inBounds({ row, col }) {
    return row >= 0 && row < this.rows && col >= 0 && col < this.cols;
  }

  // Recomputes `roots` and everything downstream of them in topological
  // order (Kahn's algorithm). Cells left over can't be ordered: they are on a
  // cycle or read from one.
  #recalculate(roots) {
    const affected = new Set();
    const stack = [...roots];

    while (stack.length) {
      const id = stack.pop();
      if (affected.has(id)) continue;
      affected.add(id);
      stack.push(...(this.#dependents.get(id) ?? []));
    }

    // How many of each cell's precedents still need computing.
    const waiting = new Map();
    const ready = [];

    for (const id of affected) {
      let count = 0;
      for (const precedent of this.#precedents.get(id) ?? []) {
        if (affected.has(precedent)) count++;
      }
      waiting.set(id, count);
      if (count === 0) ready.push(id);
    }

    while (ready.length) {
      const id = ready.pop();
      waiting.delete(id);
      this.#compute(id);

      for (const dependent of this.#dependents.get(id) ?? []) {
        const count = waiting.get(dependent) - 1;
        waiting.set(dependent, count);
        if (count === 0) ready.push(dependent);
      }
    }

    for (const id of waiting.keys()) {
      const cycle = this.#cycleThrough(id, waiting);
      const message = cycle
        ? `Circular reference: ${cycle.map(toName).join(" → ")}`
        : "Reads from a cell with a circular reference";
      this.#values.set(id, new FormulaError("#CYCLE!", message));
    }

    return affected;
  }

  // The shortest chain of reads from a cell back to itself, staying within
  // `cells`, or null when the cell only reads from a cycle. Breadth-first.
  #cycleThrough(id, cells) {
    const readBy = new Map();
    const queue = [id];

    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];

      for (const precedent of this.#precedents.get(current) ?? []) {
        if (precedent === id) {
          const chain = [];
          for (let step = current; step !== id; step = readBy.get(step)) {
            chain.push(step);
          }
          return [id, ...chain.reverse(), id];
        }
        if (cells.has(precedent) && !readBy.has(precedent)) {
          readBy.set(precedent, current);
          queue.push(precedent);
        }
      }
    }

    return null;
  }

  #compute(id) {
    const raw = this.#raw.get(id);
    const formula = this.#formulas.get(id);

    if (raw === undefined) {
      this.#values.delete(id);
      return;
    }

    if (!formula || formula.error) {
      this.#values.set(id, raw);
      return;
    }

    try {
      this.#values.set(id, evaluateFormula(formula.node, (address) => this.#read(address)));
    } catch (err) {
      if (!(err instanceof FormulaError)) throw err;
      this.#values.set(id, err);
    }
  }

  #read(address) {
    if (!this.#inBounds(address)) {
      throw new FormulaError("#REF!", `${cellName(address)} is outside the table`);
    }
    return this.value(toId(address));
  }
}

function formatNumber(value) {
  return Number.isFinite(value) ? String(Number(value.toPrecision(15))) : String(value);
}
