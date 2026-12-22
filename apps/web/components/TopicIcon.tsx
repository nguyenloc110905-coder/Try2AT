/** One blade-cut icon per topic family. */
const ICONS = {
  data: [
    'M6 8c0-6 22-6 22 0v4c0 6-22 6-22 0ZM6 16c3 4 19 4 22 0v5c-3 4-19 4-22 0Z',
    'M33 14L20 28l-2 6 7-3Z',
  ],
  swords: [
    'M3 3l8 3 18 19-4 4L6 11ZM3 29l4-4 4 4-4 4ZM23 29l4-4 4 4-4 4Z',
    'M31 3l-8 3L5 25l4 4 19-18Z',
  ],
  key: ['M11 2l9 9-9 9-9-9Zm0 6-3 3 3 3 3-3Z', 'M15 17l3-3 15 15-2 5-5-1-1-4-4-1Z'],
  logic: ['M17 2l15 9v12l-15 9-15-9V11Zm0 8-7 4v7l7 4 7-4v-7Z', 'M33 1L4 34l-2-2L28 2Z'],
  race: ['M2 9h18V3l13 9-13 9v-6H2Z', 'M32 23H18v-4L5 26l13 8v-5h14Z'],
  mind: ['M1 17L17 5l16 12-16 12Zm9 0 7 7 7-7-7-7Z', 'M17 10l3 7-3 7-3-7Z'],
  shield: ['M17 1l14 5v12L17 33 3 18V6Zm0 6L9 10v7l8 9 8-9v-7Z', 'M15 10h4v10l-2 5-2-5Z'],
  code: [
    'M11 3L1 17l10 14 3-3-7-11 7-11ZM23 3l10 14-10 14-3-3 7-11-7-11Z',
    'M21 6L17 28l-4 4 3-22Z',
  ],
} as const;

const RULES: [RegExp, keyof typeof ICONS][] = [
  [/sql|nosql|path|upload|xxe/, 'data'],
  [/xss|dom|clickjack|csrf|cors|prototype/, 'swords'],
  [/auth|jwt|crypto/, 'key'],
  [/business|information/, 'logic'],
  [/race|cache|smuggl|socket|ssrf|host/, 'race'],
  [/llm|mcp/, 'mind'],
  [/access|oauth/, 'shield'],
];

export default function TopicIcon({ slug, className }: { slug: string; className?: string }) {
  const [base, edge] = ICONS[RULES.find(([re]) => re.test(slug))?.[1] ?? 'code'];
  return (
    <svg
      className={`topic-icon ${className ?? ''}`}
      viewBox="0 0 34 34"
      aria-hidden="true"
      focusable="false"
    >
      <path d={base} />
      <path d={edge} className="blade-accent" />
    </svg>
  );
}
