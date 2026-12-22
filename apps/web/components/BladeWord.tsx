/** Hand drawn blade lettering: angular blocks, with T and I forged as knives. */
const G: Record<string, [width: number, outline: string, fuller?: string]> = {
  '0': [58, 'M14 0H44L58 14V86L44 100H14L0 86V14ZM17 18V82H41V18Z'],
  '1': [56, 'M8 0H40V82H56L48 100H4L12 82H22V18H0Z'],
  '3': [62, 'M0 0H48L62 14V40L52 50L62 60V86L48 100H0L8 82H44V59H18L26 41H44V18H6Z'],
  '4': [64, 'M34 0H54V56H64L56 74H54V100H36V74H0V58ZM36 30L18 56H36Z'],
  '5': [62, 'M6 0H62L52 18H22V38H48L62 52V86L48 100H0L8 82H44V56H4Z'],
  '6': [62, 'M14 0H58L50 18H18V40H48L62 54V86L48 100H14L0 86V14ZM18 58V82H44V58Z'],
  '7': [62, 'M0 0H62V18L32 100H12L42 18H0Z'],
  '8': [
    62,
    'M14 0H48L62 14V40L52 50L62 60V86L48 100H14L0 86V60L10 50L0 40V14ZM18 18V40H44V18ZM18 59V82H44V59Z',
  ],
  '9': [62, 'M14 0H48L62 14V86L48 100H4L12 82H44V60H14L0 46V14ZM18 18V42H44V18Z'],
  C: [62, 'M14 0H62L52 18H18V82H52L62 100H14L0 86V14Z'],
  D: [62, 'M0 0H44L62 18V82L44 100H0ZM18 18V82H36L44 74V26L36 18Z'],
  G: [62, 'M14 0H62L52 18H18V82H44V62H32L40 46H62V86L48 100H14L0 86V14Z'],
  J: [62, 'M20 0H62V86L48 100H12L0 88V62H18V82H44V18H10Z'],
  M: [68, 'M0 100V0H18L34 30L50 0H68V100H50V34L34 62L18 34V100Z'],
  O: [62, 'M14 0H48L62 14V86L48 100H14L0 86V14ZM18 18V82H44V18Z'],
  Q: [
    68,
    'M14 0H48L62 14V72L54 84L68 100H46L42 96L36 100H14L0 86V14ZM18 18V82H34L24 66H40L44 71V18Z',
  ],
  U: [62, 'M0 0H18V82H44V0H62V86L48 100H14L0 86Z'],
  V: [64, 'M0 0H19L32 66L45 0H64L42 100H22Z'],
  W: [78, 'M0 0H17L22 66L33 24H45L56 66L61 0H78L68 100H52L39 56L26 100H10Z'],
  Z: [62, 'M0 0H62V16L24 82H62L52 100H0V84L38 18H0Z'],
  '?': [62, 'M0 14L14 0H48L62 14V42L40 60V70H22V52L44 36V18H6ZM22 80H40V100H22Z'],
  '&': [
    68,
    'M12 0H44L56 14V32L42 44L48 56L56 46L68 60L58 74L68 100H48L44 96L38 100H12L0 86V62L12 48L4 38V14ZM20 16V30L25 36L38 28V16ZM24 58L18 66V82H33L36 80Z',
  ],
  '-': [36, 'M0 42H36L28 58H0Z'],
  '—': [62, 'M0 44H62L56 56H0Z'],
  ':': [18, 'M0 24H18V42H0ZM0 72H18V90H0Z'],
  '.': [18, 'M0 82H18V100H0Z'],
  ',': [18, 'M0 80H18V100L6 116H0L5 100H0Z'],
  '!': [20, 'M0 0H20L15 66H5ZM1 80H19V100H1Z'],
  "'": [18, 'M0 0H18L10 30H2Z'],
  '/': [52, 'M34 0H52L18 100H0Z'],
  '(': [38, 'M26 0H38L20 24V76L38 100H26L0 76V24Z'],
  ')': [38, 'M12 0H0L18 24V76L0 100H12L38 76V24Z'],
  '+': [58, 'M20 24H38V42H56V60H38V78H20V60H2V42H20Z'],
  A: [62, 'M0 100V18L18 0H46L62 16V100H44V70H18V100ZM18 22V52H44V22Z'],
  B: [62, 'M0 0H46L60 14V38L50 48L62 58V86L48 100H0ZM18 18V40H42V18ZM18 58V82H44V58Z'],
  E: [60, 'M0 0H60L52 18H18V40H48L42 58H18V82H60L48 100H0Z'],
  F: [62, 'M0 0H62L52 18H18V42H48L42 60H18V100H0Z'],
  H: [62, 'M0 0H18V40H44V0H62V100H44V58H18V100H0Z'],
  I: [
    40,
    'M20-16L28-7L20 2L12-7ZM15 2H25V19H15ZM-2 19H42L34 33H6ZM9 35H31V68L20 116L9 68Z',
    'M20 40V92',
  ],
  K: [64, 'M0 0H18V38L42 0H64L38 46L64 100H44L24 58L18 66V100H0Z'],
  L: [58, 'M0 0H18V82H58L46 100H0Z'],
  N: [62, 'M0 100V0H18L44 58V0H62V100H46L18 38V100Z'],
  P: [62, 'M0 0H48L62 14V52L48 64H18V100H0ZM18 18V46H44V18Z'],
  R: [64, 'M0 0H48L62 14V46L48 60L64 100H42L30 62H18V100H0ZM18 18V44H44V18Z'],
  S: [62, 'M14 0H62L54 18H18V40H48L62 54V86L48 100H0L8 82H44V60H14L0 46V14Z'],
  T: [68, 'M-2-6L18 0H50L70-6L60 23H43V72L34 118L25 72V23H8Z', 'M34 30V94'],
  X: [64, 'M0 0H20L32 30L44 0H64L43 49L64 100H44L32 68L20 100H0L21 49Z'],
  Y: [64, 'M0 0H19L32 32L45 0H64L41 54V100H23V54Z'],
  '2': [62, 'M0 0H48L62 14V46L48 60H18V82H60L50 100H0V56L14 42H44V18H6Z'],
};

/** True when every character of the text has a drawn glyph. */
export const canForge = (text: string) => [...text].every((ch) => ch === ' ' || ch in G);

export default function BladeWord({
  text,
  accentIndex,
  slash = false,
  className = '',
}: {
  text: string;
  accentIndex?: number;
  slash?: boolean;
  className?: string;
}) {
  let x = 0;
  let order = 0;
  const letters = [...text].map((ch, n) => {
    const glyph = G[ch];
    if (!glyph) {
      x += 36;
      return null;
    }
    const [width, outline, fuller] = glyph;
    const at = x;
    x += width + 12;
    return (
      <g key={n} transform={`translate(${at} 0)`}>
        <g className="blade-drop" style={{ animationDelay: `${order++ * 55}ms` }}>
          <g className="blade-letter">
            <path
              fillRule="evenodd"
              className={n === accentIndex ? 'blade-accent' : undefined}
              d={outline}
            />
            {fuller ? <path className="blade-cut" d={fuller} /> : null}
          </g>
        </g>
      </g>
    );
  });
  const w = x - 12;
  return (
    <svg
      className={`blade ${className}`}
      aria-hidden="true"
      focusable="false"
      viewBox={`-6 -20 ${w + 42} 142`}
    >
      <g transform="skewX(-12) translate(22 0)">
        {letters}
        {slash ? (
          <>
            <path className="blade-cut" d={`M-20 72L${w + 20} 40`} />
            <path
              className="blade-spark"
              d={`M-30 76L${w * 0.3} 64L${w * 0.34} 50L${w * 0.38} 70L${w * 0.43} 58L${w + 30} 36`}
            />
          </>
        ) : null}
      </g>
    </svg>
  );
}
