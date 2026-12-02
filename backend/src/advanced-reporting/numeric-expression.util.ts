const TOKEN_PATTERN = /(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|[()+\-*/%^]/iy;

type Token = { type: 'number'; value: number } | { type: 'identifier'; value: string } | { type: 'operator'; value: string };

/** Evaluates bounded arithmetic expressions without JavaScript or SQL evaluation. */
export function evaluateNumericExpression(
  expression: string,
  variables: Record<string, number> = {},
): number {
  if (typeof expression !== 'string' || expression.length === 0 || expression.length > 256) {
    throw new Error('Formula must contain between 1 and 256 characters');
  }

  const tokens: Token[] = [];
  let offset = 0;
  while (offset < expression.length) {
    if (/\s/.test(expression[offset])) {
      offset += 1;
      continue;
    }

    TOKEN_PATTERN.lastIndex = offset;
    const match = TOKEN_PATTERN.exec(expression);
    if (!match || match.index !== offset) throw new Error('Formula contains an unsupported token');
    const raw = match[0];
    if (/^(?:\d|\.)/.test(raw)) {
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new Error('Formula contains a non-finite number');
      tokens.push({ type: 'number', value });
    } else if (/^[A-Za-z_]/.test(raw)) {
      tokens.push({ type: 'identifier', value: raw });
    } else {
      tokens.push({ type: 'operator', value: raw });
    }
    offset = TOKEN_PATTERN.lastIndex;
    if (tokens.length > 128) throw new Error('Formula contains too many operations');
  }

  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = () => tokens[cursor++];
  const checked = (value: number): number => {
    if (!Number.isFinite(value)) throw new Error('Formula result is not finite');
    return value;
  };

  const parsePrimary = (): number => {
    const token = take();
    if (!token) throw new Error('Formula ended unexpectedly');
    if (token.type === 'number') return token.value;
    if (token.type === 'identifier') {
      const value = variables[token.value];
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`Formula variable "${token.value}" is not defined`);
      }
      return value;
    }
    if (token.value === '(') {
      const value = parseAdditive();
      const close = take();
      if (close?.type !== 'operator' || close.value !== ')') throw new Error('Formula has unmatched parentheses');
      return value;
    }
    throw new Error('Formula expected a number, variable, or parenthesized expression');
  };

  const parsePower = (): number => {
    const left = parsePrimary();
    if (peek()?.type === 'operator' && peek()?.value === '^') {
      take();
      return checked(left ** parseUnary());
    }
    return left;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'operator' && (peek()?.value === '+' || peek()?.value === '-')) {
      const sign = take().value;
      const value = parseUnary();
      return sign === '-' ? -value : value;
    }
    return parsePower();
  };

  const parseMultiplicative = (): number => {
    let value = parseUnary();
    while (peek()?.type === 'operator' && ['*', '/', '%'].includes(String(peek()!.value))) {
      const operator = take().value;
      const right = parseUnary();
      if ((operator === '/' || operator === '%') && right === 0) throw new Error('Formula divides by zero');
      value = checked(operator === '*' ? value * right : operator === '/' ? value / right : value % right);
    }
    return value;
  };

  const parseAdditive = (): number => {
    let value = parseMultiplicative();
    while (peek()?.type === 'operator' && (peek()?.value === '+' || peek()?.value === '-')) {
      const operator = take().value;
      const right = parseMultiplicative();
      value = checked(operator === '+' ? value + right : value - right);
    }
    return value;
  };

  if (tokens.length === 0) throw new Error('Formula is empty');
  const result = parseAdditive();
  if (cursor !== tokens.length) throw new Error('Formula contains an unexpected trailing token');
  return checked(result);
}
