/**
 * Zero-dependency ISO/IEC 18004 QR Code encoder (Versions 1–5, Byte Mode, ECC Level L).
 * Produces a scannable `boolean[][]` module matrix (`true` = dark module, `false` = light module).
 */

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  alignmentCenters: readonly number[];
}

/** ISO/IEC 18004 Table 9 — ECC Level L (single Reed-Solomon block for Versions 1–5). */
const QR_SPECS: readonly QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, alignmentCenters: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, alignmentCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, alignmentCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, alignmentCenters: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecCodewords: 26, alignmentCenters: [6, 30] },
];

// GF(256) lookup tables with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]!;
      next[j + 1] ^= gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const coef = data[i]! ^ rem[0]!;
    for (let j = 0; j < ecCount - 1; j++) {
      rem[j] = rem[j + 1]!;
    }
    rem[ecCount - 1] = 0;
    if (coef !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1]!, coef);
      }
    }
  }
  return rem;
}

function selectSpec(byteLen: number): QrVersionSpec {
  // Byte mode overhead: 4-bit mode + 8-bit length = 12 bits (2 bytes header)
  for (const spec of QR_SPECS) {
    if (byteLen <= spec.dataCodewords - 2) return spec;
  }
  throw new Error(
    `QR payload too long (${byteLen} bytes); maximum supported is ${QR_SPECS[QR_SPECS.length - 1]!.dataCodewords - 2} bytes.`,
  );
}

function buildCodewords(bytes: Uint8Array, spec: QrVersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator: Byte mode (0100)
  pushBits(0b0100, 4);
  // Character count indicator (8 bits for versions 1–9)
  pushBits(bytes.length, 8);
  // Payload bytes
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i]!, 8);
  }

  const maxDataBits = spec.dataCodewords * 8;
  // Terminator (up to 4 zero bits)
  const terminatorLen = Math.min(4, maxDataBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) bits.push(0);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(spec.dataCodewords);
  const byteCount = bits.length / 8;
  for (let i = 0; i < byteCount; i++) {
    let b = 0;
    for (let bit = 0; bit < 8; bit++) {
      b = (b << 1) | bits[i * 8 + bit]!;
    }
    data[i] = b;
  }
  // Alternate pad codewords 0xEC and 0x11
  let padToggle = true;
  for (let i = byteCount; i < spec.dataCodewords; i++) {
    data[i] = padToggle ? 0xec : 0x11;
    padToggle = !padToggle;
  }

  const ec = rsEncode(data, spec.ecCodewords);
  const all = new Uint8Array(data.length + ec.length);
  all.set(data, 0);
  all.set(ec, data.length);
  return all;
}

function formatBitsForMask(mask: number): number {
  // ECC Level L indicator is 0b01
  const data = (0b01 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function applyMaskBit(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function placeFormatInfo(grid: boolean[][], mask: number): void {
  const size = grid.length;
  const bits = formatBitsForMask(mask);
  const bitAt = (idx: number) => ((bits >>> idx) & 1) === 1;

  // Around top-left finder
  const topLeftRowCols = [0, 1, 2, 3, 4, 5, 7, 8];
  for (let i = 0; i < 8; i++) {
    grid[8]![topLeftRowCols[i]!] = bitAt(14 - i);
  }
  const topLeftColRows = [7, 5, 4, 3, 2, 1, 0];
  for (let i = 0; i < 7; i++) {
    grid[topLeftColRows[i]!]![8] = bitAt(6 - i);
  }

  // Bottom-left strip (bits 14..8) & top-right strip (bits 7..0)
  for (let i = 0; i < 7; i++) {
    grid[size - 1 - i]![8] = bitAt(14 - i);
  }
  for (let i = 0; i < 8; i++) {
    grid[8]![size - 8 + i] = bitAt(7 - i);
  }
}

function penaltyScore(grid: boolean[][]): number {
  const n = grid.length;
  let score = 0;

  // Rule 1: runs of 5+ same-colored modules in rows and columns
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r]![c] === grid[r]![c - 1]) {
        run += 1;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r]![c] === grid[r - 1]![c]) {
        run += 1;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }

  // Rule 2: 2x2 blocks of identical color
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r]![c];
      if (v === grid[r]![c + 1] && v === grid[r + 1]![c] && v === grid[r + 1]![c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 4: balance of dark modules
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r]![c]) dark += 1;
    }
  }
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;

  return score;
}

/**
 * Encode a UTF-8 string (e.g. a certificate verification URL) into a scannable QR Code boolean matrix.
 * Returns `matrix[row][col]` where `true` is a dark module and `false` is a light module.
 */
export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = selectSpec(bytes.length);
  const size = spec.size;

  const base: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    base[r]![c] = dark;
    reserved[r]![c] = true;
  };

  // 1. Finder patterns (7x7) + 1-module white separator
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (isBorder || isCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // 2. Alignment patterns (5x5) for version >= 2
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cr = centers[i]!;
      const cc = centers[j]!;
      // Skip corners overlapping the 3 finder patterns
      if ((cr <= 8 && cc <= 8) || (cr <= 8 && cc >= size - 9) || (cr >= size - 9 && cc <= 8)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist === 2 || dist === 0);
        }
      }
    }
  }

  // 3. Timing patterns (row 6 and col 6)
  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6]![i]) setFunc(6, i, i % 2 === 0);
    if (!reserved[i]![6]) setFunc(i, 6, i % 2 === 0);
  }

  // 4. Dark module & format info reservation
  setFunc(4 * spec.version + 9, 8, true);
  for (let i = 0; i <= 8; i++) {
    if (!reserved[8]![i]) reserved[8]![i] = true;
    if (!reserved[i]![8]) reserved[i]![8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8]![size - 8 + i] = true;
  }
  for (let i = 0; i < 7; i++) {
    reserved[size - 7 + i]![8] = true;
  }

  // 5. Place data + Reed-Solomon EC bits in standard zigzag order
  const codewords = buildCodewords(bytes, spec);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = rightCol - dx;
        if (reserved[r]![c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          const byte = codewords[bitIdx >>> 3]!;
          dark = ((byte >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        base[r]![c] = dark;
      }
    }
    upward = !upward;
  }

  // 6. Pick optimal mask (0–7) and write format info
  let bestGrid: boolean[][] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row, r) =>
      row.map((val, c) => (reserved[r]![c] ? val : applyMaskBit(mask, r, c) ? !val : val)),
    );
    placeFormatInfo(candidate, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = candidate;
    }
  }

  return bestGrid!;
}
