/** Evaluates the predicate subset used by the XPath labs: names, quoted strings, =, and, or, (). */
export function xpathUsers<T extends Record<string, string>>(
  users: T[],
  predicate: string,
): T[] | null {
  const tokens: string[] = [];
  const re = /\s*(?:('[^']*'|"[^"]*"|[A-Za-z]+|=|\(|\))|(\S))/y;
  const source = predicate.trimEnd();
  while (re.lastIndex < source.length) {
    const m = re.exec(source);
    if (!m || m[2]) return null;
    tokens.push(m[1]!);
  }
  let at = 0;
  let broken = false;
  const operand = (u: T): string => {
    const t = tokens[at++];
    if (t && /^['"]/.test(t)) return t.slice(1, -1);
    if (t && /^[A-Za-z]+$/.test(t) && t !== 'and' && t !== 'or')
      return Object.hasOwn(u, t) ? u[t]! : '';
    broken = true;
    return '';
  };
  const term = (u: T): boolean => {
    if (tokens[at] === '(') {
      at++;
      const inner = or(u);
      if (tokens[at++] !== ')') broken = true;
      return inner;
    }
    const left = operand(u);
    if (tokens[at++] !== '=') broken = true;
    return left === operand(u);
  };
  const and = (u: T): boolean => {
    let value = term(u);
    while (!broken && tokens[at] === 'and') {
      at++;
      const next = term(u);
      value = value && next;
    }
    return value;
  };
  const or = (u: T): boolean => {
    let value = and(u);
    while (!broken && tokens[at] === 'or') {
      at++;
      const next = and(u);
      value = value || next;
    }
    return value;
  };
  const found = users.filter((u) => {
    at = 0;
    const hit = or(u);
    if (at !== tokens.length) broken = true;
    return hit;
  });
  return broken ? null : found;
}
