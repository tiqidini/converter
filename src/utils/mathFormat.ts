export interface MathToken {
  type: 'text' | 'sub' | 'sup';
  content: string;
}

const UNICODE_SUP_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁻': '−',
  '⁺': '+',
  '⁽': '(',
  '⁾': ')',
};

const UNICODE_SUB_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  'ᵢ': 'i',
  'ₙ': 'n',
  '₋': '−',
  '₊': '+',
};

const SUP_CHARS = Object.keys(UNICODE_SUP_MAP).join('');
const SUB_CHARS = Object.keys(UNICODE_SUB_MAP).join('');

function normalizeAsciiMinus(str: string): string {
  return str.replace(/-/g, '−');
}

function pushToken(tokens: MathToken[], type: MathToken['type'], content: string) {
  if (!content) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === type) {
    last.content += content;
  } else {
    tokens.push({ type, content });
  }
}

/**
 * Parses engineering/metrology notation into structured text / subscript / superscript tokens:
 *  - Scientific notation: `1,000e-6`, `5.01e+7` -> `1,000 × 10` + sup(`−6`)
 *  - Grouped superscript: `^{...}` or `10^(...)` -> sup(`...`)
 *  - Simple superscript: `^2`, `^-23`, `^+3` -> sup(`2`), sup(`−23`)
 *  - Grouped subscript: `_{...}` -> sub(`...`)
 *  - Simple subscript after a letter/symbol: `u_c`, `t_r`, `U_СКЗ`, `G_диполь`, `Γ_G` -> sub(`...`)
 *  - Unicode superscripts/subscripts (`²`, `⁴`, `⁻²³`, `₀`, `₁`, `ᵢ`) -> crisp HTML `sup`/`sub`
 */
export function parseMathTokens(input: string): MathToken[] {
  if (!input) return [];

  // Normalize common reversed order like `U²_СКЗ` -> `U_{СКЗ}^2` so subscript precedes exponent cleanly
  const normalizedInput = input.replace(
    /([A-Za-zА-Яа-яЁёІіЇїЄєҐґΓΔΘΛΣΦΨΩαβγδεζηθλμνπρστυφχψωµ])([²³⁴])_([A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9]+)/gu,
    (_, base: string, supChar: string, subText: string) =>
      `${base}_{${subText}}^${UNICODE_SUP_MAP[supChar] ?? supChar}`
  );

  const tokens: MathToken[] = [];
  let i = 0;
  const len = normalizedInput.length;

  const isBaseChar = (ch: string) =>
    /[A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9)|\]}ΓΔΘΛΣΦΨΩαβγδεζηθλμνπρστυφχψωµ]/.test(ch);

  while (i < len) {
    const rest = normalizedInput.slice(i);

    // 1. Scientific notation e.g. 1,000e-6 or 5.12e+8 (must follow a digit)
    if (i > 0 && /[0-9]/.test(normalizedInput[i - 1])) {
      const sciMatch = rest.match(/^[eE]([+-]?)(\d+)/);
      if (sciMatch) {
        const sign = sciMatch[1] === '-' ? '−' : '';
        const expNum = String(Number(sciMatch[2]));
        pushToken(tokens, 'text', ' × 10');
        pushToken(tokens, 'sup', `${sign}${expNum}`);
        i += sciMatch[0].length;
        continue;
      }
    }

    // 2. Explicit superscript: ^{...}, ^(...), or ^[+-−]?[0-9a-zA-Z]+
    if (normalizedInput[i] === '^' && i > 0 && isBaseChar(normalizedInput[i - 1])) {
      if (normalizedInput[i + 1] === '{') {
        const closeIdx = normalizedInput.indexOf('}', i + 2);
        if (closeIdx !== -1) {
          pushToken(tokens, 'sup', normalizeAsciiMinus(normalizedInput.slice(i + 2, closeIdx)));
          i = closeIdx + 1;
          continue;
        }
      }
      if (normalizedInput[i + 1] === '(') {
        // Match balanced parentheses for expressions like 10^((P(дБм) − 30) / 10)
        let depth = 0;
        let closeIdx = -1;
        for (let j = i + 1; j < len; j++) {
          if (normalizedInput[j] === '(') depth++;
          else if (normalizedInput[j] === ')') {
            depth--;
            if (depth === 0) {
              closeIdx = j;
              break;
            }
          }
        }
        if (closeIdx !== -1) {
          const inner = normalizedInput.slice(i + 2, closeIdx);
          pushToken(tokens, 'sup', normalizeAsciiMinus(inner));
          i = closeIdx + 1;
          continue;
        }
      }
      const simpleSup = rest.match(/^\^([+\-−]?\d+|[A-Za-z])/);
      if (simpleSup) {
        pushToken(tokens, 'sup', normalizeAsciiMinus(simpleSup[1]));
        i += simpleSup[0].length;
        continue;
      }
    }

    // 3. Explicit subscript: _{...} or _word when preceded by a symbol/letter
    if (normalizedInput[i] === '_' && i > 0 && isBaseChar(normalizedInput[i - 1])) {
      if (normalizedInput[i + 1] === '{') {
        const closeIdx = normalizedInput.indexOf('}', i + 2);
        if (closeIdx !== -1) {
          pushToken(tokens, 'sub', normalizedInput.slice(i + 2, closeIdx));
          i = closeIdx + 1;
          continue;
        }
      }
      const simpleSub = rest.match(/^_([A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9−\-]+)/u);
      if (simpleSub) {
        pushToken(tokens, 'sub', normalizeAsciiMinus(simpleSub[1]));
        i += simpleSub[0].length;
        continue;
      }
    }

    // 4. Consecutive Unicode superscripts (e.g. ⁻²³, ², ³, ⁴, ⁶)
    if (SUP_CHARS.includes(normalizedInput[i])) {
      let supStr = '';
      while (i < len && SUP_CHARS.includes(normalizedInput[i])) {
        supStr += UNICODE_SUP_MAP[normalizedInput[i]];
        i++;
      }
      pushToken(tokens, 'sup', supStr);
      continue;
    }

    // 5. Consecutive Unicode subscripts (e.g. ₀, ₁₁, ᵢ, ₙ)
    if (SUB_CHARS.includes(normalizedInput[i])) {
      let subStr = '';
      while (i < len && SUB_CHARS.includes(normalizedInput[i])) {
        subStr += UNICODE_SUB_MAP[normalizedInput[i]];
        i++;
      }
      pushToken(tokens, 'sub', subStr);
      continue;
    }

    // 6. Regular character
    pushToken(tokens, 'text', normalizedInput[i]);
    i++;
  }

  return tokens;
}

/**
 * Produces clean plain-text string for aria-labels or clipboard copy (strips braces).
 */
export function mathToPlainText(input: string): string {
  return input
    .replace(/\{([^}]*)\}/g, '$1')
    .replace(/_/g, ' ');
}
