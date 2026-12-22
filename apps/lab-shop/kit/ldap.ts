/** A tiny RFC 4515 style filter evaluator: (&..) (|..) (!..) and (attr=value*) items. */
type Entry = Record<string, string>;
type Node = (e: Entry) => boolean;

/** Returns the matching entries, or null when the filter is not well formed. */
export function ldapSearch<T extends Entry>(entries: T[], filter: string): T[] | null {
  let at = 0;
  const parse = (depth: number): Node | null => {
    if (depth > 8 || filter[at++] !== '(') return null;
    const op = filter[at];
    if (op === '&' || op === '|' || op === '!') {
      at++;
      const parts: Node[] = [];
      while (filter[at] === '(') {
        const part = parse(depth + 1);
        if (!part) return null;
        parts.push(part);
      }
      if (filter[at++] !== ')' || !parts.length || (op === '!' && parts.length !== 1)) return null;
      if (op === '!') return (e) => !parts[0]!(e);
      return op === '&' ? (e) => parts.every((p) => p(e)) : (e) => parts.some((p) => p(e));
    }
    const end = filter.indexOf(')', at);
    const item = end < 0 ? null : /^([A-Za-z]+)=([^()]*)$/.exec(filter.slice(at, end));
    if (!item) return null;
    at = end + 1;
    const [, attr, value] = item as unknown as [string, string, string];
    const pieces = value.toLowerCase().split('*');
    return (e) => {
      const key = Object.keys(e).find((k) => k.toLowerCase() === attr.toLowerCase());
      if (!key) return false;
      const text = e[key]!.toLowerCase();
      if (pieces.length === 1) return text === pieces[0];
      let pos = pieces[0]!.length;
      if (!text.startsWith(pieces[0]!)) return false;
      for (const piece of pieces.slice(1, -1)) {
        const found = text.indexOf(piece, pos);
        if (found < 0) return false;
        pos = found + piece.length;
      }
      const last = pieces[pieces.length - 1]!;
      return text.length - last.length >= pos && text.endsWith(last);
    };
  };
  const root = parse(0);
  return root && at === filter.length ? entries.filter(root) : null;
}
