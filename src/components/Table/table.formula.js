// Evaluates the arithmetic in a formula cell without executing it as code.
// Grammar, loosest binding first:
//
//   expression := term (("+" | "-") term)*
//   term       := unary (("*" | "/" | "%") unary)*
//   unary      := ("+" | "-") unary | power
//   power      := primary ("**" unary)?
//   primary    := NUMBER | "(" expression ")" | "Math" "." NAME call?
//   call       := "(" (expression ("," expression)*)? ")"

function tokenize(source) {
  const pattern =
    /\s*(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?|[a-z]\w*|\*\*|[-+*/%().,])/iy;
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

export function evaluate(source) {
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
    let value = term();
    while (peek() === "+" || peek() === "-") {
      const operator = next();
      const right = term();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  function term() {
    let value = unary();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const operator = next();
      const right = unary();
      if (operator === "*") value *= right;
      else if (operator === "/") value /= right;
      else value %= right;
    }
    return value;
  }

  function unary() {
    if (accept("-")) return -unary();
    if (accept("+")) return unary();
    return power();
  }

  function power() {
    const base = primary();
    return accept("**") ? base ** unary() : base;
  }

  function primary() {
    if (accept("(")) {
      const value = expression();
      expect(")");
      return value;
    }
    if (accept("Math")) {
      return mathMember();
    }

    const token = next();
    if (/^\.?\d/.test(token)) {
      return Number(token);
    }
    throw new SyntaxError(`Unexpected "${token}"`);
  }

  function mathMember() {
    expect(".");
    const name = next();

    // Own properties only, so Math.constructor and friends stay unreachable.
    if (!Object.hasOwn(Math, name)) {
      throw new SyntaxError(`Unknown member Math.${name}`);
    }

    const member = Math[name];
    return typeof member === "function" ? member(...callArguments()) : member;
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

  const result = expression();
  if (position < tokens.length) {
    throw new SyntaxError(`Unexpected "${peek()}"`);
  }
  return result;
}
