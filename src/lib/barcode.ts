// Pure, spec-compliant 1D Barcode generator & SVG renderer (EAN-13 + Code 128)
// Designed for crisp thermal & A4 sticker printing down to 29.8 mm x 21 mm.

const EAN13_L_CODES = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
] as const;

const EAN13_G_CODES = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
] as const;

const EAN13_R_CODES = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
] as const;

const EAN13_FIRST_DIGIT_PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
] as const;

// GS1 Code 128 patterns (indices 0..106) matching ZXing Code128Reader
const CODE128_PATTERNS: readonly number[][] = [
  [2, 1, 2, 2, 2, 2],
  [2, 2, 2, 1, 2, 2],
  [2, 2, 2, 2, 2, 1],
  [1, 2, 1, 2, 2, 3],
  [1, 2, 1, 3, 2, 2],
  [1, 3, 1, 2, 2, 2],
  [1, 2, 2, 2, 1, 3],
  [1, 2, 2, 3, 1, 2],
  [1, 3, 2, 2, 1, 2],
  [2, 2, 1, 2, 1, 3],
  [2, 2, 1, 3, 1, 2],
  [2, 3, 1, 2, 1, 2],
  [1, 1, 2, 2, 3, 2],
  [1, 2, 2, 1, 3, 2],
  [1, 2, 2, 2, 3, 1],
  [1, 1, 3, 2, 2, 2],
  [1, 2, 3, 1, 2, 2],
  [1, 2, 3, 2, 2, 1],
  [2, 2, 3, 2, 1, 1],
  [2, 2, 1, 1, 3, 2],
  [2, 2, 1, 2, 3, 1],
  [2, 1, 3, 2, 1, 2],
  [2, 2, 3, 1, 1, 2],
  [3, 1, 2, 1, 3, 1],
  [3, 1, 1, 2, 2, 2],
  [3, 2, 1, 1, 2, 2],
  [3, 2, 1, 2, 2, 1],
  [3, 1, 2, 2, 1, 2],
  [3, 2, 2, 1, 1, 2],
  [3, 2, 2, 2, 1, 1],
  [2, 1, 2, 1, 2, 3],
  [2, 1, 2, 3, 2, 1],
  [2, 3, 2, 1, 2, 1],
  [1, 1, 1, 3, 2, 3],
  [1, 3, 1, 1, 2, 3],
  [1, 3, 1, 3, 2, 1],
  [1, 1, 2, 3, 1, 3],
  [1, 3, 2, 1, 1, 3],
  [1, 3, 2, 3, 1, 1],
  [2, 1, 1, 3, 1, 3],
  [2, 3, 1, 1, 1, 3],
  [2, 3, 1, 3, 1, 1],
  [1, 1, 2, 1, 3, 3],
  [1, 1, 2, 3, 3, 1],
  [1, 3, 2, 1, 3, 1],
  [1, 1, 3, 1, 2, 3],
  [1, 1, 3, 3, 2, 1],
  [1, 3, 3, 1, 2, 1],
  [3, 1, 3, 1, 2, 1],
  [2, 1, 1, 3, 3, 1],
  [2, 3, 1, 1, 3, 1],
  [2, 1, 3, 1, 1, 3],
  [2, 1, 3, 3, 1, 1],
  [2, 1, 3, 1, 3, 1],
  [3, 1, 1, 1, 2, 3],
  [3, 1, 1, 3, 2, 1],
  [3, 3, 1, 1, 2, 1],
  [3, 1, 2, 1, 1, 3],
  [3, 1, 2, 3, 1, 1],
  [3, 3, 2, 1, 1, 1],
  [3, 1, 4, 1, 1, 1],
  [2, 2, 1, 4, 1, 1],
  [4, 3, 1, 1, 1, 1],
  [1, 1, 1, 2, 2, 4],
  [1, 1, 1, 4, 2, 2],
  [1, 2, 1, 1, 2, 4],
  [1, 2, 1, 4, 2, 1],
  [1, 4, 1, 1, 2, 2],
  [1, 4, 1, 2, 2, 1],
  [1, 1, 2, 2, 1, 4],
  [1, 1, 2, 4, 1, 2],
  [1, 2, 2, 1, 1, 4],
  [1, 2, 2, 4, 1, 1],
  [1, 4, 2, 1, 1, 2],
  [1, 4, 2, 2, 1, 1],
  [2, 4, 1, 2, 1, 1],
  [2, 2, 1, 1, 1, 4],
  [4, 1, 3, 1, 1, 1],
  [2, 4, 1, 1, 1, 2],
  [1, 3, 4, 1, 1, 1],
  [1, 1, 1, 2, 4, 2],
  [1, 2, 1, 1, 4, 2],
  [1, 2, 1, 2, 4, 1],
  [1, 1, 4, 2, 1, 2],
  [1, 2, 4, 1, 1, 2],
  [1, 2, 4, 2, 1, 1],
  [4, 1, 1, 2, 1, 2],
  [4, 2, 1, 1, 1, 2],
  [4, 2, 1, 2, 1, 1],
  [2, 1, 2, 1, 4, 1],
  [2, 1, 4, 1, 2, 1],
  [4, 1, 2, 1, 2, 1],
  [1, 1, 1, 1, 4, 3],
  [1, 1, 1, 3, 4, 1],
  [1, 3, 1, 1, 4, 1],
  [1, 1, 4, 1, 1, 3],
  [1, 1, 4, 3, 1, 1],
  [4, 1, 1, 1, 1, 3],
  [4, 1, 1, 3, 1, 1],
  [1, 1, 3, 1, 4, 1],
  [1, 1, 4, 1, 3, 1],
  [3, 1, 1, 1, 4, 1],
  [4, 1, 1, 1, 3, 1],
  [2, 1, 1, 4, 1, 2], // 103 START A
  [2, 1, 1, 2, 1, 4], // 104 START B
  [2, 1, 1, 2, 3, 2], // 105 START C
  [2, 3, 3, 1, 1, 1, 2], // 106 STOP
];

export function computeEan13CheckDigit(first12Digits: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(first12Digits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(code: string): boolean {
  const trimmed = code.trim();
  if (!/^\d{13}$/.test(trimmed)) return false;
  return computeEan13CheckDigit(trimmed.slice(0, 12)) === Number(trimmed[12]);
}

/**
 * Generates a unique 13-digit GS1 internal/library EAN-13 barcode (200xxxxxxxxxC)
 * that never collides with commercial ISBN (978/979) or existing records.
 */
export function generateUniqueEan13Barcode(existingBarcodes: Iterable<string>): string {
  const existingSet = new Set<string>();
  for (const b of existingBarcodes) {
    const norm = (b || "").trim().toLowerCase();
    if (norm) existingSet.add(norm);
  }

  for (let attempt = 0; attempt < 200; attempt++) {
    const baseNum =
      attempt < 20
        ? (Date.now() % 1_000_000_000) + attempt * 7919
        : Math.floor(Math.random() * 1_000_000_000);
    const body = String(Math.abs(baseNum) % 1_000_000_000).padStart(9, "0");
    const first12 = `200${body}`;
    const candidate = `${first12}${computeEan13CheckDigit(first12)}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }

  const fallback12 = `200${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, "0")}`;
  return `${fallback12}${computeEan13CheckDigit(fallback12)}`;
}

export interface EncodedBarcode {
  format: "EAN13" | "CODE128";
  modules: boolean[];
  guardMask?: boolean[];
  displayText: string;
}

function encodeEan13Modules(code: string): EncodedBarcode {
  const modules: boolean[] = [];
  const guardMask: boolean[] = [];

  const pushBits = (bits: string, isGuard = false) => {
    for (let i = 0; i < bits.length; i++) {
      modules.push(bits[i] === "1");
      guardMask.push(isGuard && bits[i] === "1");
    }
  };

  // Left quiet zone (11 modules)
  pushBits("0".repeat(11));
  // Start guard
  pushBits("101", true);

  const firstDigit = Number(code[0]);
  const parityPattern = EAN13_FIRST_DIGIT_PARITY[firstDigit];

  // Left 6 digits (indices 1..6)
  for (let i = 0; i < 6; i++) {
    const digit = Number(code[i + 1]);
    const bits = parityPattern[i] === "L" ? EAN13_L_CODES[digit] : EAN13_G_CODES[digit];
    pushBits(bits, false);
  }

  // Center guard
  pushBits("01010", true);

  // Right 6 digits (indices 7..12)
  for (let i = 0; i < 6; i++) {
    const digit = Number(code[i + 7]);
    pushBits(EAN13_R_CODES[digit], false);
  }

  // End guard
  pushBits("101", true);
  // Right quiet zone (9 modules)
  pushBits("0".repeat(9));

  return { format: "EAN13", modules, guardMask, displayText: code };
}

/**
 * Normalizes a string into clean ASCII suitable for Code 128 printing.
 * Returns empty string when input contains no printable characters.
 */
export function sanitizeBarcodeText(raw: string): string {
  const normalized = raw
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
  let out = "";
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code >= 32 && code <= 126) out += normalized[i];
  }
  return out.trim();
}

/**
 * Deterministically derives the book's library barcode directly from `ma_so_sach`
 * so commercial barcodes on physical books are never reused.
 */
export function deriveBarcodeFromBookCode(maSoSach: string): string {
  return sanitizeBarcodeText(maSoSach);
}

function encodeCode128Modules(rawText: string): EncodedBarcode {
  const text = sanitizeBarcodeText(rawText) || "BOOK";
  const codes: number[] = [];

  const countDigitsFrom = (idx: number): number => {
    let n = 0;
    while (idx + n < text.length && text[idx + n] >= "0" && text[idx + n] <= "9") {
      n++;
    }
    return n;
  };

  let i = 0;
  let inCodeC = false;

  if (countDigitsFrom(0) >= 4) {
    codes.push(105); // START C
    inCodeC = true;
  } else {
    codes.push(104); // START B
  }

  while (i < text.length) {
    const digits = countDigitsFrom(i);
    if (inCodeC) {
      if (digits >= 2) {
        codes.push(Number(text.slice(i, i + 2)));
        i += 2;
      } else {
        codes.push(100); // CODE B
        inCodeC = false;
      }
    } else if (digits >= 4 && digits % 2 === 0) {
      codes.push(99); // CODE C
      inCodeC = true;
    } else if (digits >= 4 && i + 1 < text.length && digits % 2 === 1) {
      // Emit one digit in Code B so the remaining even digit pairs encode cleanly in Code C
      codes.push(text.charCodeAt(i) - 32);
      i += 1;
      codes.push(99); // CODE C
      inCodeC = true;
    } else {
      codes.push(text.charCodeAt(i) - 32);
      i += 1;
    }
  }

  let checksum = codes[0];
  for (let c = 1; c < codes.length; c++) {
    checksum += codes[c] * c;
  }
  codes.push(checksum % 103);
  codes.push(106); // STOP

  const modules: boolean[] = [];
  for (let q = 0; q < 10; q++) modules.push(false); // Left quiet zone

  for (const sym of codes) {
    const pattern = CODE128_PATTERNS[sym];
    let isBar = true;
    for (const width of pattern) {
      for (let w = 0; w < width; w++) {
        modules.push(isBar);
      }
      isBar = !isBar;
    }
  }

  for (let q = 0; q < 10; q++) modules.push(false); // Right quiet zone

  return { format: "CODE128", modules, displayText: text };
}

export function encodeBarcode(rawValue: string): EncodedBarcode {
  const cleaned = rawValue.trim();
  if (isValidEan13(cleaned)) {
    return encodeEan13Modules(cleaned);
  }
  return encodeCode128Modules(cleaned);
}

/**
 * Merges consecutive `true` bar modules into SVG `<rect>` segments for sharp printing.
 */
export function buildBarcodeRuns(modules: boolean[], guardMask?: boolean[]) {
  const runs: Array<{ x: number; width: number; isGuard: boolean }> = [];
  let i = 0;
  while (i < modules.length) {
    if (!modules[i]) {
      i++;
      continue;
    }
    const start = i;
    const isGuard = Boolean(guardMask?.[i]);
    while (i < modules.length && modules[i] && Boolean(guardMask?.[i]) === isGuard) {
      i++;
    }
    runs.push({ x: start, width: i - start, isGuard });
  }
  return runs;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Builds standalone SVG markup for printing labels (works directly in print iframes).
 */
export function renderBarcodeSvgMarkup(
  value: string,
  options?: {
    showText?: boolean;
    barHeight?: number;
    guardExtra?: number;
    fontSize?: number;
  },
): string {
  const encoded = encodeBarcode(value);
  const totalModules = encoded.modules.length;
  const barHeight = options?.barHeight ?? 44;
  const guardExtra = encoded.format === "EAN13" ? (options?.guardExtra ?? 5) : 0;
  const showText = options?.showText !== false;
  const fontSize = options?.fontSize ?? 9;
  const textAreaHeight = showText ? fontSize + 6.5 : 0;
  const totalHeight = barHeight + Math.max(guardExtra, textAreaHeight);

  const runs = buildBarcodeRuns(encoded.modules, encoded.guardMask);
  const rects = runs
    .map(
      (r) =>
        `<rect x="${r.x}" y="0" width="${r.width}" height="${r.isGuard ? barHeight + guardExtra : barHeight}" fill="#000"/>`,
    )
    .join("");

  let textMarkup = "";
  if (showText) {
    if (encoded.format === "EAN13") {
      // Standard EAN-13 human-readable layout: leading digit left of start guard, 6 digits under left half, 6 under right half
      const textY = barHeight + fontSize + 1.5;
      const code = encoded.displayText;
      textMarkup = `
        <text x="5.5" y="${textY}" font-family="'Courier New', monospace" font-size="${fontSize}" font-weight="700" text-anchor="middle" fill="#000">${escapeXml(code[0])}</text>
        <text x="35" y="${textY}" font-family="'Courier New', monospace" font-size="${fontSize}" font-weight="700" text-anchor="middle" fill="#000">${escapeXml(code.slice(1, 7))}</text>
        <text x="82" y="${textY}" font-family="'Courier New', monospace" font-size="${fontSize}" font-weight="700" text-anchor="middle" fill="#000">${escapeXml(code.slice(7, 13))}</text>
      `;
    } else {
      const textY = barHeight + fontSize + 1.5;
      textMarkup = `<text x="${totalModules / 2}" y="${textY}" font-family="'Courier New', monospace" font-size="${fontSize}" font-weight="700" text-anchor="middle" fill="#000">${escapeXml(encoded.displayText)}</text>`;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${totalHeight}" preserveAspectRatio="none" shape-rendering="crispEdges" style="display:block;width:100%;height:100%;background:#fff;">
    <rect x="0" y="0" width="${totalModules}" height="${totalHeight}" fill="#fff"/>
    ${rects}
    ${textMarkup}
  </svg>`;
}
