/** Strict minimal XML reader that keeps source offsets. No comments, DTDs, entities or CDATA. */
export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
  start: number;
  end: number;
}

export function parseXml(xml: string): XmlNode | null {
  const token = /<\/([A-Za-z]+)>|<([A-Za-z]+)((?:\s+[A-Za-z]+="[^"<&]*")*)\s*>|([^<&]+)/y;
  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  while (token.lastIndex < xml.length) {
    const start = token.lastIndex;
    const m = token.exec(xml);
    if (!m) return null;
    const top = stack[stack.length - 1];
    if (m[2]) {
      if (stack.length > 8 || (!top && root)) return null;
      const attrs: Record<string, string> = {};
      for (const a of m[3]!.matchAll(/([A-Za-z]+)="([^"]*)"/g)) attrs[a[1]!] = a[2]!;
      const node: XmlNode = { name: m[2], attrs, children: [], text: '', start, end: 0 };
      if (top) top.children.push(node);
      else root = node;
      stack.push(node);
    } else if (m[1]) {
      if (!top || top.name !== m[1]) return null;
      top.end = token.lastIndex;
      stack.pop();
    } else if (top) top.text += m[4];
    else if (m[4]!.trim()) return null;
  }
  return stack.length ? null : root;
}

export const walk = (node: XmlNode): XmlNode[] => [node, ...node.children.flatMap(walk)];
