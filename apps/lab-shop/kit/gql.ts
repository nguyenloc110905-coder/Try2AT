/** Just enough GraphQL to read a query: fields, aliases, scalar arguments and nesting. */
export interface Field {
  name: string;
  alias: string;
  args: Record<string, string>;
  fields: Field[];
}

export function parseQuery(source: string): Field[] {
  const tokens =
    source.slice(0, 4000).match(/"(?:[^"\\]|\\.)*"|[{}():]|[A-Za-z_]\w*|-?\d+|\$\w+/g) ?? [];
  let pos = 0;
  let count = 0;
  const selection = (depth: number): Field[] => {
    if (depth > 6 || tokens[pos++] !== '{') throw new Error('Syntax error: expected "{"');
    const out: Field[] = [];
    while (tokens[pos] !== '}') {
      let name = tokens[pos++];
      if (!name || !/^[A-Za-z_]\w*$/.test(name) || ++count > 60)
        throw new Error('Syntax error in selection');
      const alias = name;
      if (tokens[pos] === ':') {
        pos++;
        name = tokens[pos++]!;
      }
      const args: Record<string, string> = {};
      if (tokens[pos] === '(') {
        pos++;
        while (tokens[pos] !== ')') {
          const key = tokens[pos++];
          if (!key || tokens[pos++] !== ':') throw new Error('Syntax error in arguments');
          args[key] = String(tokens[pos++] ?? '').replace(/^"|"$/g, '');
        }
        pos++;
      }
      out.push({ name, alias, args, fields: tokens[pos] === '{' ? selection(depth + 1) : [] });
    }
    pos++;
    return out;
  };
  while (tokens[pos] && tokens[pos] !== '{') pos++;
  return selection(0);
}
