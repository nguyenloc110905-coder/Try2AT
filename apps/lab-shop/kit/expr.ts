/**
 * Tiny expression language for template and filter labs: literals, member access, calls,
 * comparison, boolean logic and "+". Only values placed in the scope are reachable; nothing
 * is ever compiled to JavaScript.
 */
export interface EvalOptions {
  /** Return false to make a property unreadable (a sandbox rule). */
  allow?: (object: unknown, key: string) => boolean;
  steps?: number;
}

type Token = { k: 'num' | 'str' | 'id' | 'op'; v: string };

function lex(src: string): Token[] {
  const out: Token[] = [];
  const re =
    /\s*(?:(\d+(?:\.\d+)?)|'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([A-Za-z_$][\w$]*)|(===|!==|==|!=|<=|>=|&&|\|\||[()[\].,+\-*/<>!?:]))/y;
  let at = 0;
  while (at < src.length) {
    if (/^\s*$/.test(src.slice(at))) break;
    re.lastIndex = at;
    const m = re.exec(src);
    if (!m) throw new Error('Unexpected character in expression');
    at = re.lastIndex;
    if (m[1] !== undefined) out.push({ k: 'num', v: m[1] });
    else if (m[2] !== undefined || m[3] !== undefined)
      out.push({ k: 'str', v: (m[2] ?? m[3]!).replace(/\\(.)/g, '$1') });
    else if (m[4] !== undefined) out.push({ k: 'id', v: m[4] });
    else out.push({ k: 'op', v: m[5]! });
  }
  return out;
}

const METHODS: Record<string, string[]> = {
  string: [
    'toUpperCase',
    'toLowerCase',
    'slice',
    'charAt',
    'charCodeAt',
    'includes',
    'startsWith',
    'endsWith',
    'split',
    'concat',
    'trim',
    'indexOf',
    'replace',
    'at',
  ],
  array: ['join', 'slice', 'includes', 'indexOf', 'concat', 'at', 'reverse'],
};

export function evaluate(
  source: string,
  scope: Record<string, unknown>,
  opts: EvalOptions = {},
): unknown {
  const tokens = lex(source.slice(0, 600));
  let pos = 0;
  let steps = opts.steps ?? 400;
  const peek = (v: string) => tokens[pos]?.k === 'op' && tokens[pos]!.v === v;
  const eat = (v: string) => {
    if (!peek(v)) return false;
    pos++;
    return true;
  };
  const expect = (v: string) => {
    if (!eat(v)) throw new Error(`Expected "${v}"`);
  };
  const tick = () => {
    if (--steps < 0) throw new Error('Expression too complex');
  };

  const read = (object: unknown, key: string): unknown => {
    tick();
    if (object === null || object === undefined)
      throw new Error(`Cannot read "${key}" of ${object}`);
    if (opts.allow && !opts.allow(object, key))
      throw new Error(`Access to "${key}" is not allowed`);
    if (typeof object === 'string' || Array.isArray(object)) {
      if (key === 'length') return object.length;
      if (/^\d+$/.test(key)) return object[Number(key)];
      const kind = Array.isArray(object) ? 'array' : 'string';
      if (METHODS[kind]!.includes(key))
        return (...args: unknown[]) => {
          const result = (object as unknown as Record<string, (...a: unknown[]) => unknown>)[
            key
          ]!.apply(Array.isArray(object) ? [...object] : object, args);
          if (typeof result === 'string' && result.length > 4000)
            throw new Error('Result too long');
          return result;
        };
      return undefined;
    }
    if (typeof object !== 'object' && typeof object !== 'function') return undefined;
    return Object.hasOwn(object as object, key)
      ? (object as Record<string, unknown>)[key]
      : undefined;
  };

  const primary = (): unknown => {
    tick();
    const t = tokens[pos++];
    if (!t) throw new Error('Unexpected end of expression');
    if (t.k === 'num') return Number(t.v);
    if (t.k === 'str') return t.v;
    if (t.k === 'id') {
      if (t.v === 'true') return true;
      if (t.v === 'false') return false;
      if (t.v === 'null') return null;
      if (t.v === 'this') return scope;
      if (!Object.hasOwn(scope, t.v)) throw new Error(`"${t.v}" is not defined`);
      return scope[t.v];
    }
    if (t.v === '(') {
      const value = ternary();
      expect(')');
      return value;
    }
    if (t.v === '[') {
      const items: unknown[] = [];
      while (!eat(']')) {
        items.push(ternary());
        if (!peek(']')) expect(',');
      }
      return items;
    }
    if (t.v === '!') return !unary();
    if (t.v === '-') return -(unary() as number);
    throw new Error(`Unexpected "${t.v}"`);
  };
  const postfix = (): unknown => {
    let value = primary();
    for (;;) {
      if (eat('.')) {
        const name = tokens[pos++];
        if (name?.k !== 'id') throw new Error('Expected a property name');
        value = read(value, name.v);
      } else if (eat('[')) {
        const key = ternary();
        expect(']');
        value = read(value, String(key));
      } else if (eat('(')) {
        const args: unknown[] = [];
        while (!eat(')')) {
          args.push(ternary());
          if (!peek(')')) expect(',');
        }
        if (typeof value !== 'function') throw new Error('That value is not callable');
        tick();
        value = (value as (...a: unknown[]) => unknown)(...args);
      } else return value;
    }
  };
  const unary = postfix;
  const LEVELS = [
    ['||'],
    ['&&'],
    ['===', '!==', '==', '!='],
    ['<', '>', '<=', '>='],
    ['+', '-'],
    ['*', '/'],
  ];
  const binary = (level: number): unknown => {
    if (level === LEVELS.length) return unary();
    let left = binary(level + 1);
    for (;;) {
      const op = LEVELS[level]!.find((o) => peek(o));
      if (!op) return left;
      pos++;
      tick();
      const right = binary(level + 1);
      const a = left as number;
      const b = right as number;
      left =
        op === '||'
          ? left || right
          : op === '&&'
            ? left && right
            : op === '===' || op === '=='
              ? left === right
              : op === '!==' || op === '!='
                ? left !== right
                : op === '<'
                  ? a < b
                  : op === '>'
                    ? a > b
                    : op === '<='
                      ? a <= b
                      : op === '>='
                        ? a >= b
                        : op === '+'
                          ? a + b
                          : op === '-'
                            ? a - b
                            : op === '*'
                              ? a * b
                              : a / b;
      if (typeof left === 'string' && left.length > 4000) throw new Error('Result too long');
    }
  };
  const ternary = (): unknown => {
    const test = binary(0);
    if (!eat('?')) return test;
    const yes = ternary();
    expect(':');
    const no = ternary();
    return test ? yes : no;
  };

  const result = ternary();
  if (pos !== tokens.length) throw new Error('Unexpected input after expression');
  return result;
}

/** Render `{{ expression }}` placeholders. */
export function render(
  template: string,
  scope: Record<string, unknown>,
  opts: EvalOptions = {},
): string {
  let used = 0;
  return template.slice(0, 2000).replace(/\{\{([\s\S]*?)\}\}/g, (_m, source: string) => {
    if (++used > 12) return '';
    const value = evaluate(source, scope, opts);
    if (typeof value === 'function') return '[function]';
    if (value !== null && typeof value === 'object')
      return '[object with keys: ' + Object.keys(value).join(', ') + ']';
    return String(value ?? '').slice(0, 2000);
  });
}
