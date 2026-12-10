// Formulas are parsed into a tree first, so the sheet can see which cells a
// formula reads before evaluating it, and evaluated by walking that tree. No
// formula is ever executed as code.
//
// Grammar, loosest binding first:
//
//   expression := term (("+" | "-") term)*
//   term       := unary (("*" | "/" | "%") unary)*
//   unary      := ("+" | "-") unary | power
//   power      := primary ("**" unary)?
//   primary    := NUMBER | CELL | "(" expression ")"
//               | "Math" "." NAME call? | FUNCTION "(" arguments? ")"
//   arguments  := argument ("," argument)*
//   argument   := CELL ":" CELL | expression
//   call       := "(" (expression ("," expression)*)? ")"
//
// CELL is a column letter and a row number (A1, c12), FUNCTION one of the
// names in FUNCTIONS. Ranges (A1:B3) are only allowed as function arguments.

// A spreadsheet error value (#REF!, #VALUE!, ...). It is the result of the
// cell, and of any formula that reads it.
export class FormulaError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const NUMBER = /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i;
const CELL = /^([a-z]+)(\d+)$/i;

// A cell's value as a number: empty is 0, numeric text is its number, other
// text can't take part in arithmetic.
function toNumber(value) {
  if (value instanceof FormulaError) throw value;
  if (typeof value === "number") return value;
  if (value === "") return 0;
  if (NUMBER.test(value)) return Number(value);
  throw new FormulaError("#VALUE!", `"${value}" is not a number`);
}

// The numbers among a function's arguments. As in Excel, a reference skips
// empty cells and text, while a value given directly must be a number.
function numbers(args) {
  const found = [];

  for (const arg of args) {
    if (!arg.range) {
      found.push(toNumber(arg.value));
      continue;
    }

    for (const value of arg.values) {
      if (value instanceof FormulaError) throw value;
      if (typeof value === "number") found.push(value);
      else if (value !== "" && NUMBER.test(value)) found.push(Number(value));
    }
  }

  return found;
}

const FUNCTIONS = {
  SUM: (args) => numbers(args).reduce((sum, n) => sum + n, 0),
  AVERAGE: (args) => {
    const found = numbers(args);
    if (!found.length) {
      throw new FormulaError("#DIV/0!", "AVERAGE of no numbers");
    }
    return found.reduce((sum, n) => sum + n, 0) / found.length;
  },
  MIN: (args) => {
    const found = numbers(args);
    return found.length ? Math.min(...found) : 0;
  },
  MAX: (args) => {
    const found = numbers(args);
    return found.length ? Math.max(...found) : 0;
  },
  COUNT: (args) => numbers(args).length,
};

// "B3" -> { row: 2, col: 1 }, zero-based like the table's data-id.
function cellAddress(name) {
  const [, letters, digits] = name.match(CELL);
  let col = 0;
  for (const letter of letters.toUpperCase()) {
    col = col * 26 + (letter.charCodeAt(0) - 64);
  }
  return { row: Number(digits) - 1, col: col - 1 };
}

// { row: 2, col: 1 } -> "B3", for messages.
export function cellName({ row, col }) {
  let letters = "";
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return `${letters}${row + 1}`;
}

function tokenize(source) {
  const pattern =
    /\s*(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?|[a-z]\w*|\*\*|[-+*/%().,:])/iy;
  const input = source.trimEnd();
  const tokens = [];

  while (pattern.lastIndex < input.length) {
    const match = pattern.exec(input);
    if (!match) {
      throw new SyntaxError(`Invalid formula: ${input}`);
    }
    tokens.push(match[1]);
  }

  return tokens;
}

export function parseFormula(source) {
  const tokens = tokenize(source);
  let position = 0;

  const peek = () => tokens[position];
  const next = () => tokens[position++];

  function accept(token) {
    if (peek() !== token) return false;
    position++;
    return true;
  }

  function expect(token) {
    if (!accept(token)) {
      throw new SyntaxError(`Expected "${token}" but found "${peek()}"`);
    }
  }

  function expression() {
    let node = term();
    while (peek() === "+" || peek() === "-") {
      node = { type: "binary", operator: next(), left: node, right: term() };
    }
    return node;
  }

  function term() {
    let node = unary();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      node = { type: "binary", operator: next(), left: node, right: unary() };
    }
    return node;
  }

  function unary() {
    if (peek() === "-" || peek() === "+") {
      return { type: "unary", operator: next(), operand: unary() };
    }
    return power();
  }

  function power() {
    const base = primary();
    return accept("**")
      ? { type: "binary", operator: "**", left: base, right: unary() }
      : base;
  }

  function primary() {
    if (accept("(")) {
      const node = expression();
      expect(")");
      return node;
    }
    if (accept("Math")) {
      return mathMember();
    }

    const token = next();
    if (token === undefined) {
      throw new SyntaxError("Unexpected end of formula");
    }
    if (/^\.?\d/.test(token)) {
      return { type: "number", value: Number(token) };
    }
    if (CELL.test(token)) {
      return { type: "cell", ...cellAddress(token) };
    }

    const name = token.toUpperCase();
    if (Object.hasOwn(FUNCTIONS, name) && peek() === "(") {
      return { type: "call", name, args: functionArguments() };
    }
    throw new SyntaxError(`Unexpected "${token}"`);
  }

  function functionArguments() {
    const args = [];
    expect("(");
    if (accept(")")) return args;

    do {
      args.push(argument());
    } while (accept(","));
    expect(")");

    return args;
  }

  function argument() {
    if (CELL.test(peek() || "") && tokens[position + 1] === ":") {
      const from = cellAddress(next());
      next();
      const to = next() || "";
      if (!CELL.test(to)) {
        throw new SyntaxError(`Expected a cell after ":" but found "${to}"`);
      }
      return { type: "range", from, to: cellAddress(to) };
    }
    return expression();
  }

  function mathMember() {
    expect(".");
    const name = next();

    // Own properties only, so Math.constructor and friends stay unreachable.
    if (!Object.hasOwn(Math, name)) {
      throw new SyntaxError(`Unknown member Math.${name}`);
    }

    if (typeof Math[name] !== "function") {
      return { type: "number", value: Math[name] };
    }
    return { type: "math", name, args: callArguments() };
  }

  function callArguments() {
    const args = [];
    expect("(");
    if (accept(")")) return args;

    do {
      args.push(expression());
    } while (accept(","));
    expect(")");

    return args;
  }

  const node = expression();
  if (position < tokens.length) {
    throw new SyntaxError(`Unexpected "${peek()}"`);
  }
  return node;
}

// The rows and columns a range covers, corners in any order.
function rangeBounds({ from, to }) {
  return {
    top: Math.min(from.row, to.row),
    bottom: Math.max(from.row, to.row),
    left: Math.min(from.col, to.col),
    right: Math.max(from.col, to.col),
  };
}

// Every cell a formula reads, as { row, col }, ranges expanded.
export function references(node) {
  const found = [];

  (function visit(node) {
    switch (node.type) {
      case "cell":
        found.push({ row: node.row, col: node.col });
        break;
      case "range": {
        const { top, bottom, left, right } = rangeBounds(node);
        for (let row = top; row <= bottom; row++) {
          for (let col = left; col <= right; col++) {
            found.push({ row, col });
          }
        }
        break;
      }
      case "unary":
        visit(node.operand);
        break;
      case "binary":
        visit(node.left);
        visit(node.right);
        break;
      case "math":
      case "call":
        node.args.forEach(visit);
        break;
    }
  })(node);

  return found;
}

// Evaluates a parsed formula. `read({ row, col })` returns a cell's value (a
// number, text, or a FormulaError) and throws a FormulaError for a cell that
// doesn't exist. A formula that is only a reference keeps the cell's value,
// text included; arithmetic needs numbers.
export function evaluateFormula(node, read) {
  function value(node) {
    switch (node.type) {
      case "number":
        return node.value;
      case "cell":
        return toNumber(read(node));
      case "unary":
        return node.operator === "-" ? -value(node.operand) : value(node.operand);
      case "binary":
        return binary(node.operator, value(node.left), value(node.right));
      case "math":
        return Math[node.name](...node.args.map(value));
      case "call":
        return FUNCTIONS[node.name](node.args.map(argument));
    }
    throw new SyntaxError(`Unknown node "${node.type}"`);
  }

  // As in Excel, a reference passes its cells (a single cell is a range of
  // one), anything else passes its value.
  function argument(node) {
    if (node.type === "cell") {
      return { range: true, values: [read(node)] };
    }
    if (node.type !== "range") {
      return { range: false, value: value(node) };
    }

    const { top, bottom, left, right } = rangeBounds(node);
    const values = [];
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        values.push(read({ row, col }));
      }
    }
    return { range: true, values };
  }

  if (node.type === "cell") {
    const result = read(node);
    if (result instanceof FormulaError) throw result;
    return result === "" ? 0 : result;
  }
  return value(node);
}

function binary(operator, left, right) {
  switch (operator) {
    case "+":
      return left + right;
    case "-":
      return left - right;
    case "*":
      return left * right;
    case "/":
      return left / right;
    case "%":
      return left % right;
    case "**":
      return left ** right;
  }
}
