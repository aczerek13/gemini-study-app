import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextStyle, View } from 'react-native';
import katex from 'katex';
import { colors } from '../theme';

// Load KaTeX stylesheet once on Web/PWA (safe no-op on native Android/iOS)
let katexCssInjected = false;
function ensureKatexWebCss() {
  if (Platform.OS !== 'web' || katexCssInjected || typeof document === 'undefined') return;
  katexCssInjected = true;
  if (!document.getElementById('katex-cdn-css')) {
    const link = document.createElement('link');
    link.id = 'katex-cdn-css';
    link.rel = 'stylesheet';
    link.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css';
    document.head.appendChild(link);
  }
}

function renderWebKatex(latex: string, displayMode: boolean, key: string | number) {
  ensureKatexWebCss();
  const html = katex.renderToString(latex, {
    displayMode,
    throwOnError: false,
    strict: false,
    trust: false,
  });

  if (displayMode) {
    return (
      <View key={key} style={styles.mathBlock}>
        {React.createElement('div', {
          style: {
            color: '#E0F2FE',
            fontSize: 17,
            overflowX: 'auto',
            maxWidth: '100%',
            padding: '2px 4px',
          },
          dangerouslySetInnerHTML: { __html: html },
        })}
      </View>
    );
  }

  return React.createElement('span', {
    key,
    style: {
      color: '#A5F3FC',
      display: 'inline-block',
      verticalAlign: 'baseline',
    },
    dangerouslySetInnerHTML: { __html: html },
  });
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '−': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  'a': 'ᵃ',
  'b': 'ᵇ',
  'c': 'ᶜ',
  'd': 'ᵈ',
  'e': 'ᵉ',
  'f': 'ᶠ',
  'g': 'ᵍ',
  'h': 'ʰ',
  'i': 'ⁱ',
  'j': 'ʲ',
  'k': 'ᵏ',
  'l': 'ˡ',
  'm': 'ᵐ',
  'n': 'ⁿ',
  'o': 'ᵒ',
  'p': 'ᵖ',
  'r': 'ʳ',
  's': 'ˢ',
  't': 'ᵗ',
  'u': 'ᵘ',
  'v': 'ᵛ',
  'w': 'ʷ',
  'x': 'ˣ',
  'y': 'ʸ',
  'z': 'ᶻ',
  '*': '⁎',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '−': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  'a': 'ₐ',
  'e': 'ₑ',
  'h': 'ₕ',
  'i': 'ᵢ',
  'j': 'ⱼ',
  'k': 'ₖ',
  'l': 'ₗ',
  'm': 'ₘ',
  'n': 'ₙ',
  'o': 'ₒ',
  'p': 'ₚ',
  'r': 'ᵣ',
  's': 'ₛ',
  't': 'ₜ',
  'u': 'ᵤ',
  'v': 'ᵥ',
  'x': 'ₓ',
};

const BLACKBOARD_MAP: Record<string, string> = {
  C: 'ℂ',
  H: 'ℍ',
  N: 'ℕ',
  P: 'ℙ',
  Q: 'ℚ',
  R: 'ℝ',
  Z: 'ℤ',
};

function toSuperscript(str: string): string {
  const clean = str.trim();
  const mapped = [...clean].map((ch) => SUPERSCRIPT_MAP[ch] ?? ch).join('');
  // If more than half of characters couldn't be converted to superscript, keep readable ^(...)
  const convertedCount = [...clean].filter((ch) => ch in SUPERSCRIPT_MAP).length;
  if (clean.length > 2 && convertedCount < clean.length) {
    return `^(${clean})`;
  }
  return mapped;
}

function toSubscript(str: string): string {
  const clean = str.trim();
  const convertedCount = [...clean].filter((ch) => ch in SUBSCRIPT_MAP).length;
  if (clean.length > 1 && convertedCount < clean.length) {
    return `⟪sub:${clean}⟫`;
  }
  return [...clean].map((ch) => SUBSCRIPT_MAP[ch] ?? ch).join('');
}

function addCombiningMark(text: string, mark: string, singleSymbolOnly = false): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (trimmed.length === 1) return trimmed + mark;
  if (singleSymbolOnly) {
    // Attach vector/dot/hat mark to the base symbol before any subscript/suffix (e.g. τ_zewn -> τ⃗_zewn)
    const firstChar = trimmed[0];
    return firstChar + mark + trimmed.slice(1);
  }
  return [...trimmed].map((ch) => (ch === ' ' ? ch : ch + mark)).join('');
}

export function formatLatexToUnicode(input: string): string {
  let s = input.trim();

  // 1. Handle common LaTeX environments
  s = s.replace(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/g, (_m, body: string) => {
    const rows = body
      .split(/\\\\/)
      .map((r) => r.replace(/&/g, '  ').trim())
      .filter(Boolean);
    return rows.map((r) => `{ ${r}`).join('\n');
  });

  s = s.replace(
    /\\begin\{(?:p|b|B|v|V)?matrix\}([\s\S]*?)\\end\{(?:p|b|B|v|V)?matrix\}/g,
    (_m, body: string) => {
      const rows = body
        .split(/\\\\/)
        .map((r) =>
          r
            .split('&')
            .map((cell) => cell.trim())
            .join('  ')
        )
        .filter(Boolean);
      return rows.map((r) => `[ ${r} ]`).join('\n');
    }
  );

  s = s.replace(/\\begin\{(?:aligned|align\*?|equation\*?|gather\*?|split|array)\}(?:\{[^}]*\})?/g, '');
  s = s.replace(/\\end\{(?:aligned|align\*?|equation\*?|gather\*?|split|array)\}/g, '');

  // Line breaks & alignment inside display math
  s = s.replace(/\\\\/g, '\n');
  s = s.replace(/(?<!\\)&/g, ' ');

  // 2. Sizing, annotation & style wrappers (unwrap \underbrace, \overbrace, \text, etc. BEFORE accents/fractions)
  s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg|displaystyle|textstyle|scriptstyle|limits|nolimits)\b/g, '');
  s = s.replace(/\\mathbb\{([A-Z])\}/g, (_m, ch: string) => BLACKBOARD_MAP[ch] ?? ch);
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\\underbrace\{([^{}]+)\}_\{([^{}]+)\}/g, '($1) [$2]');
    s = s.replace(/\\underbrace\{([^{}]+)\}/g, '$1');
    s = s.replace(/\\overbrace\{([^{}]+)\}\^\{([^{}]+)\}/g, '($1) [$2]');
    s = s.replace(/\\overbrace\{([^{}]+)\}/g, '$1');
    s = s.replace(/\\(?:overset|underset)\{([^{}]+)\}\{([^{}]+)\}/g, '$2 ($1)');
    s = s.replace(/\\(?:boxed|cancel|bcancel|xcancel)\{([^{}]+)\}/g, '[$1]');
    s = s.replace(
      /\\(?:text|textrm|textbf|textit|texttt|textsf|mathrm|mathbf|mathit|mathsf|mathtt|boldsymbol|bm|operatorname|mathcal|mathfrak)\{([^{}]+)\}/g,
      '$1'
    );
  }

  // 3. Escaped literal punctuation
  s = s.replace(/\\%/g, '%');
  s = s.replace(/\\_/g, '_');
  s = s.replace(/\\\$/g, '$');
  s = s.replace(/\\&/g, '&');
  s = s.replace(/\\#/g, '#');
  s = s.replace(/\\\{/g, '⦃');
  s = s.replace(/\\\}/g, '⦄');

  // 4. Greek letters, Physics constants, Operators, Logic, Sets, Calculus, Functions
  //    (MUST run BEFORE \vec{}, \hat{}, \dot{}, \frac{}, subscripts so \vec{\tau} -> \vec{τ} -> τ⃗!)
  const replacements: Array<[RegExp, string]> = [
    // Greek lowercase & uppercase
    [/\\varepsilon\b|\\epsilon\b/g, 'ε'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\Gamma\b/g, 'Γ'],
    [/\\delta\b/g, 'δ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\zeta\b/g, 'ζ'],
    [/\\eta\b/g, 'η'],
    [/\\theta\b|\\vartheta\b/g, 'θ'],
    [/\\Theta\b/g, 'Θ'],
    [/\\iota\b/g, 'ι'],
    [/\\kappa\b/g, 'κ'],
    [/\\lambda\b/g, 'λ'],
    [/\\Lambda\b/g, 'Λ'],
    [/\\mu\b/g, 'μ'],
    [/\\nu\b/g, 'ν'],
    [/\\xi\b/g, 'ξ'],
    [/\\Xi\b/g, 'Ξ'],
    [/\\pi\b|\\varpi\b/g, 'π'],
    [/\\Pi\b/g, 'Π'],
    [/\\rho\b|\\varrho\b/g, 'ρ'],
    [/\\sigma\b|\\varsigma\b/g, 'σ'],
    [/\\Sigma\b/g, 'Σ'],
    [/\\tau\b/g, 'τ'],
    [/\\upsilon\b/g, 'υ'],
    [/\\Upsilon\b/g, 'Υ'],
    [/\\phi\b|\\varphi\b/g, 'φ'],
    [/\\Phi\b/g, 'Φ'],
    [/\\chi\b/g, 'χ'],
    [/\\psi\b/g, 'ψ'],
    [/\\Psi\b/g, 'Ψ'],
    [/\\omega\b/g, 'ω'],
    [/\\Omega\b/g, 'Ω'],
    [/\\hbar\b/g, 'ℏ'],
    [/\\ell\b/g, 'ℓ'],
    [/\\Re\b/g, 'ℜ'],
    [/\\Im\b/g, 'ℑ'],

    // Arithmetic & Operators
    [/\\cdots\b/g, '⋯'],
    [/\\ldots\b|\\dots\b/g, '…'],
    [/\\vdots\b/g, '⋮'],
    [/\\ddots\b/g, '⋱'],
    [/\\cdot\b/g, '·'],
    [/\\times\b/g, '×'],
    [/\\div\b/g, '÷'],
    [/\\pm\b/g, '±'],
    [/\\mp\b/g, '∓'],
    [/\\ast\b/g, '∗'],
    [/\\star\b/g, '⋆'],
    [/\\oplus\b/g, '⊕'],
    [/\\otimes\b/g, '⊗'],
    [/\\odot\b/g, '⊙'],
    [/\\bullet\b/g, '•'],
    [/\\circ\b|\\degree\b/g, '°'],

    // Comparisons & Relations
    [/\\leqslant\b|\\leq\b|\\le\b/g, '≤'],
    [/\\geqslant\b|\\geq\b|\\ge\b/g, '≥'],
    [/\\neq\b|\\ne\b/g, '≠'],
    [/\\approx\b/g, '≈'],
    [/\\equiv\b/g, '≡'],
    [/\\simeq\b/g, '≃'],
    [/\\cong\b/g, '≅'],
    [/\\sim\b/g, '∼'],
    [/\\propto\b/g, '∝'],
    [/\\ll\b/g, '≪'],
    [/\\gg\b/g, '≫'],
    [/\\triangleq\b|\\doteq\b/g, '≜'],
    [/\\perp\b/g, '⊥'],
    [/\\parallel\b/g, '∥'],
    [/\\angle\b/g, '∠'],
    [/\\triangle\b/g, '△'],

    // Arrows & Logic
    [/\\Longleftrightarrow\b|\\Leftrightarrow\b|\\iff\b/g, '⇔'],
    [/\\Longrightarrow\b|\\Rightarrow\b|\\implies\b/g, '⇒'],
    [/\\Longleftarrow\b|\\Leftarrow\b|\\impliedby\b/g, '⇐'],
    [/\\longleftrightarrow\b|\\leftrightarrow\b/g, '↔'],
    [/\\longrightarrow\b|\\rightarrow\b|\\to\b/g, '→'],
    [/\\longleftarrow\b|\\leftarrow\b|\\gets\b/g, '←'],
    [/\\mapsto\b/g, '↦'],
    [/\\uparrow\b/g, '↑'],
    [/\\downarrow\b/g, '↓'],
    [/\\forall\b/g, '∀'],
    [/\\exists\b/g, '∃'],
    [/\\nexists\b/g, '∄'],
    [/\\neg\b|\\lnot\b/g, '¬'],
    [/\\land\b|\\wedge\b/g, '∧'],
    [/\\lor\b|\\vee\b/g, '∨'],
    [/\\therefore\b/g, '∴'],
    [/\\because\b/g, '∵'],

    // Sets & Calculus
    [/\\infty\b/g, '∞'],
    [/\\partial\b/g, '∂'],
    [/\\nabla\b/g, '∇'],
    [/\\iiint\b/g, '∭'],
    [/\\iint\b/g, '∬'],
    [/\\oint\b/g, '∮'],
    [/\\int\b/g, '∫'],
    [/\\sum\b/g, '∑'],
    [/\\prod\b/g, '∏'],
    [/\\bigcup\b/g, '⋃'],
    [/\\bigcap\b/g, '⋂'],
    [/\\notin\b/g, '∉'],
    [/\\in\b/g, '∈'],
    [/\\subseteq\b/g, '⊆'],
    [/\\supseteq\b/g, '⊇'],
    [/\\subset\b/g, '⊂'],
    [/\\supset\b/g, '⊃'],
    [/\\cup\b/g, '∪'],
    [/\\cap\b/g, '∩'],
    [/\\emptyset\b|\\varnothing\b/g, '∅'],
    [/\\setminus\b/g, '∖'],

    // Named Math Functions
    [/\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|ln|log|exp|lim|det|dim|ker|deg|gcd|min|max|sup|inf|arg|mod|bmod)\b/g, '$1'],
    [/\\pmod\{([^{}]+)\}/g, '(mod $1)'],

    // Spacing commands
    [/\\(?:,|;|:|!|quad|qquad|\s)/g, ' '],
  ];

  for (const [regex, rep] of replacements) {
    s = s.replace(regex, rep);
  }

  // 5. Vectors & accents (now Greek symbols like τ, ω, ε are already Unicode!)
  for (let pass = 0; pass < 2; pass++) {
    s = s.replace(/\\(?:vec|overrightarrow)\{([^{}]+)\}/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u20D7', true)
    );
    s = s.replace(/\\vec\s+([^\s{}]+)/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u20D7', true)
    );
    s = s.replace(/\\(?:bar|overline)\{([^{}]+)\}/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u0304', false)
    );
    s = s.replace(/\\bar\s+([^\s{}]+)/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u0304', true)
    );
    s = s.replace(/\\(?:hat|widehat)\{([^{}]+)\}/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u0302', true)
    );
    s = s.replace(/\\hat\s+([^\s{}]+)/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u0302', true)
    );
    s = s.replace(/\\ddot\{([^{}]+)\}/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u0308', true)
    );
    s = s.replace(/\\dot\{([^{}]+)\}/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u0307', true)
    );
    s = s.replace(/\\tilde\{([^{}]+)\}/g, (_m, inner: string) =>
      addCombiningMark(inner, '\u0303', true)
    );
    s = s.replace(/\\underline\{([^{}]+)\}/g, '$1');
  }

  // 6. Binomial coefficients \binom{n}{k}
  s = s.replace(/\\(?:d|t)?binom\{([^{}]+)\}\{([^{}]+)\}/g, 'C($1, $2)');

  // 7. Fractions: \frac, \dfrac, \tfrac, \cfrac (nested up to 4 levels)
  for (let pass = 0; pass < 4; pass++) {
    s = s.replace(/\\(?:d|t|c)?frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, num: string, den: string) => {
      const n = num.trim();
      const d = den.trim();
      const needsParenN = /[+\-]/.test(n) && !/^\(.*\)$/.test(n);
      const needsParenD = /[+\-\s·×]/.test(d) && !/^\(.*\)$/.test(d);
      const wrapN = needsParenN ? `(${n})` : n;
      const wrapD = needsParenD ? `(${d})` : d;
      return `${wrapN} / ${wrapD}`;
    });
    s = s.replace(/\\(?:d|t|c)?frac\s+([A-Za-z0-9])\s+([A-Za-z0-9])/g, '$1 / $2');
  }

  // 8. Roots: \sqrt[n]{x}, \sqrt{x}, \sqrt x
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\\sqrt\[([^{}\]]+)\]\{([^{}]+)\}/g, (_m, deg: string, inner: string) => {
      return `${toSuperscript(deg)}√(${inner.trim()})`;
    });
    s = s.replace(/\\sqrt\{([^{}]+)\}/g, (_m, inner: string) => {
      const clean = inner.trim();
      return clean.length === 1 ? `√${clean}` : `√(${clean})`;
    });
  }
  s = s.replace(/\\sqrt\s+([A-Za-z0-9])/g, '√$1');

  // 9. Superscripts & subscripts: ^{...}, ^x, _{...}, _x
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, inner: string) => toSuperscript(inner));
  s = s.replace(/\^([0-9+\-a-zA-Z*])/g, (_m, ch: string) => toSuperscript(ch));
  s = s.replace(/_\{([^{}]+)\}/g, (_m, inner: string) => toSubscript(inner));
  s = s.replace(/_([0-9a-zA-Z])/g, (_m, ch: string) => toSubscript(ch));

  // 10. Remove leftover unescaped braces and restore escaped braces
  s = s.replace(/[{}]/g, '');
  s = s.replace(/⦃/g, '{').replace(/⦄/g, '}');

  // Normalize spaces per line while preserving intentional newlines
  s = s
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
    .trim();

  return s;
}

// Clean stray LaTeX commands AND common ASCII math notation (e.g. F_s, MR^2, sin(alpha), <=, >=) in prose
function cleanStrayLatexInProse(segment: string): string {
  let s = segment;
  if (
    s.includes('\\') &&
    /\\(?:vec|frac|dfrac|tfrac|sqrt|cdot|times|varepsilon|epsilon|alpha|beta|gamma|delta|Delta|theta|omega|Omega|pi|mu|sigma|tau|phi|lambda|sum|int|infty|leq|geq|neq|approx|rightarrow|to|pm|partial|nabla|sin|cos|tan|ln|log)\b/.test(
      s
    )
  ) {
    s = formatLatexToUnicode(s);
  }

  // ASCII comparison operators
  s = s.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠');

  // Common ASCII Greek names in physics/math (e.g. sin(alpha), mu_s, omega_0, epsilon)
  s = s.replace(/\b(alpha|beta|gamma|delta|Delta|varepsilon|epsilon|theta|lambda|mu|omega|Omega|phi|sigma|tau)\b/g, (m) => {
    const map: Record<string, string> = {
      alpha: 'α',
      beta: 'β',
      gamma: 'γ',
      delta: 'δ',
      Delta: 'Δ',
      varepsilon: 'ε',
      epsilon: 'ε',
      theta: 'θ',
      lambda: 'λ',
      mu: 'μ',
      omega: 'ω',
      Omega: 'Ω',
      phi: 'φ',
      sigma: 'σ',
      tau: 'τ',
    };
    return map[m] ?? m;
  });

  // Common ASCII powers & single-char subscripts in prose: R^2 -> R², F_s -> Fₛ, μ_s -> μₛ
  s = s.replace(/([A-Za-zα-ωΑ-Ω)])\^(\{[^}]+\}|[0-9+\-n])/g, (_m, base: string, exp: string) => {
    const cleanExp = exp.startsWith('{') && exp.endsWith('}') ? exp.slice(1, -1) : exp;
    return `${base}${toSuperscript(cleanExp)}`;
  });
  s = s.replace(/([A-Za-zα-ωΑ-Ω])_([0-9aehijklmnoprstuvx])(?![a-zA-Z0-9_])/g, (_m, base: string, sub: string) => {
    return `${base}${toSubscript(sub)}`;
  });

  return s;
}

function renderMathWithSubscripts(formatted: string, baseStyle?: TextStyle): React.ReactNode {
  if (!formatted.includes('⟪sub:')) return formatted;
  const parts = formatted.split(/(⟪sub:[^⟫]+⟫)/g);
  return parts.map((p, idx) => {
    if (p.startsWith('⟪sub:') && p.endsWith('⟫')) {
      const subText = p.slice(5, -1);
      const baseSize = baseStyle?.fontSize ?? 14;
      return (
        <Text
          key={idx}
          style={[
            baseStyle,
            styles.realSubscript,
            { fontSize: Math.max(10, Math.round(baseSize * 0.72)) },
          ]}
        >
          {subText}
        </Text>
      );
    }
    return p;
  });
}

function renderInlineSegments(text: string, baseStyle?: TextStyle): React.ReactNode[] {
  // Match **bold**, __bold__, ~~strike~~, `code`, $inline math$, or true *italic* (ignoring math multiplication like (1/3)*tg)
  const tokenRegex =
    /(\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|`[^`]+`|\$[^$\n]+\$|(?<![\w)])\*(?!\s)[^*\n]+?(?<!\s)\*(?![\w(]))/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (
      ((part.startsWith('**') && part.endsWith('**')) ||
        (part.startsWith('__') && part.endsWith('__'))) &&
      part.length > 4
    ) {
      const inner = part.slice(2, -2);
      return (
        <Text key={idx} style={[baseStyle, styles.bold]}>
          {renderInlineSegments(inner, { ...baseStyle, ...styles.bold })}
        </Text>
      );
    }

    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return (
        <Text key={idx} style={[baseStyle, styles.strikethrough]}>
          {renderInlineSegments(part.slice(2, -2), baseStyle)}
        </Text>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <Text key={idx} style={[baseStyle, styles.inlineCode]}>
          {part.slice(1, -1)}
        </Text>
      );
    }

    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const rawLatex = part.slice(1, -1);
      if (Platform.OS === 'web') {
        return renderWebKatex(rawLatex, false, idx);
      }
      const mathStyle = { ...baseStyle, ...styles.inlineMath };
      return (
        <Text key={idx} style={mathStyle}>
          {renderMathWithSubscripts(formatLatexToUnicode(rawLatex), mathStyle)}
        </Text>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      const inner = part.slice(1, -1);
      return (
        <Text key={idx} style={[baseStyle, styles.italic]}>
          {renderInlineSegments(inner, { ...baseStyle, ...styles.italic })}
        </Text>
      );
    }

    return (
      <Text key={idx} style={baseStyle}>
        {renderMathWithSubscripts(cleanStrayLatexInProse(part), baseStyle)}
      </Text>
    );
  });
}

function isTableSeparatorLine(line: string): boolean {
  const t = line.trim();
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(t);
}

function splitTableRow(line: string): string[] {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|')) t = t.slice(0, -1);
  return t.split('|').map((cell) => cell.trim());
}

interface RichMathTextProps {
  text: string;
  style?: TextStyle;
}

export function RichMathText({ text, style }: RichMathTextProps) {
  if (!text) return null;

  // Normalize display math $$...$$ and \[...\] onto dedicated block lines, and \(...\) -> $...$
  const normalized = text
    .replace(/\r\n/g, '\n')
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner: string) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`);

  const lines = normalized.split('\n');
  const elements: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code blocks ```lang ... ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing ```
      elements.push(
        <View key={`code-${i}`} style={styles.codeBlock}>
          {Boolean(lang) && <Text style={styles.codeLangTag}>{lang.toUpperCase()}</Text>}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Text style={styles.codeBlockText}>{codeLines.join('\n')}</Text>
          </ScrollView>
        </View>
      );
      continue;
    }

    // 2. Display math block $$ ... $$
    if (trimmed === '$$') {
      const mathLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '$$') {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing $$
      const rawMath = mathLines.join('\n').trim();
      if (rawMath) {
        if (Platform.OS === 'web') {
          elements.push(renderWebKatex(rawMath, true, `math-${i}`));
        } else {
          const formatted = formatLatexToUnicode(rawMath);
          if (formatted) {
            elements.push(
              <View key={`math-${i}`} style={styles.mathBlock}>
                <Text style={styles.mathBlockText}>
                  {renderMathWithSubscripts(formatted, styles.mathBlockText)}
                </Text>
              </View>
            );
          }
        }
      }
      continue;
    }

    // 3. Markdown Table (header line + |---|---| separator + data rows)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headerCells = splitTableRow(trimmed);
      const bodyRows: string[][] = [];
      i += 2; // skip header and separator
      while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('```')) {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }

      elements.push(
        <ScrollView
          key={`tbl-${i}`}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tableScroll}
        >
          <View style={styles.tableBox}>
            <View style={styles.tableHeaderRow}>
              {headerCells.map((cell, cIdx) => (
                <View key={cIdx} style={styles.tableCell}>
                  <Text style={styles.tableHeaderText}>
                    {renderInlineSegments(cell, styles.tableHeaderText)}
                  </Text>
                </View>
              ))}
            </View>
            {bodyRows.map((row, rIdx) => (
              <View
                key={rIdx}
                style={[styles.tableDataRow, rIdx % 2 === 1 && styles.tableDataRowAlt]}
              >
                {headerCells.map((_h, cIdx) => (
                  <View key={cIdx} style={styles.tableCell}>
                    <Text style={styles.tableCellText}>
                      {renderInlineSegments(row[cIdx] || '', styles.tableCellText)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
      continue;
    }

    // 4. Horizontal divider --- or ***
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<View key={`hr-${i}`} style={styles.divider} />);
      i++;
      continue;
    }

    // 5. Blockquotes (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      elements.push(
        <View key={`bq-${i}`} style={styles.blockquote}>
          <Text style={[styles.paragraph, style, { marginBottom: 0 }]}>
            {renderInlineSegments(quoteLines.join(' '), style)}
          </Text>
        </View>
      );
      continue;
    }

    // 6. Headings: #, ##, ###, ####
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2];
      elements.push(
        <Text
          key={`h-${i}`}
          style={[
            styles.heading,
            level === 1 ? styles.h1 : level === 2 ? styles.h2 : styles.h3,
          ]}
        >
          {renderInlineSegments(content, styles.heading)}
        </Text>
      );
      i++;
      continue;
    }

    // 7. Bullet list item (including indented nested bullets)
    const bulletMatch = rawLine.match(/^(\s*)[\*\-•]\s+(.*)$/);
    if (bulletMatch) {
      const indent = Math.min(24, Math.floor(bulletMatch[1].length / 2) * 12);
      const listTextStyle: TextStyle = {
        ...style,
        textAlign: 'left',
        marginVertical: 0,
        marginBottom: 0,
      };
      elements.push(
        <View key={`li-${i}`} style={[styles.listRow, { paddingLeft: 4 + indent }]}>
          <Text
            style={[
              styles.bulletDot,
              style?.fontSize ? { fontSize: style.fontSize, lineHeight: style.lineHeight } : null,
            ]}
          >
            {indent > 0 ? '◦' : '•'}
          </Text>
          <Text style={[styles.paragraph, listTextStyle, { flex: 1 }]}>
            {renderInlineSegments(bulletMatch[2].trim(), listTextStyle)}
          </Text>
        </View>
      );
      i++;
      continue;
    }

    // 8. Numbered list item
    const numMatch = rawLine.match(/^(\s*)(\d+[.)])\s+(.*)$/);
    if (numMatch) {
      const indent = Math.min(24, Math.floor(numMatch[1].length / 2) * 12);
      const listTextStyle: TextStyle = {
        ...style,
        textAlign: 'left',
        marginVertical: 0,
        marginBottom: 0,
      };
      elements.push(
        <View key={`ol-${i}`} style={[styles.listRow, { paddingLeft: 4 + indent }]}>
          <Text
            style={[
              styles.listNumber,
              style?.fontSize ? { fontSize: style.fontSize, lineHeight: style.lineHeight } : null,
            ]}
          >
            {numMatch[2]}
          </Text>
          <Text style={[styles.paragraph, listTextStyle, { flex: 1 }]}>
            {renderInlineSegments(numMatch[3].trim(), listTextStyle)}
          </Text>
        </View>
      );
      i++;
      continue;
    }

    // 9. Standard paragraph
    elements.push(
      <Text key={`p-${i}`} style={[styles.paragraph, style]}>
        {renderInlineSegments(trimmed, style)}
      </Text>
    );
    i++;
  }

  return <View>{elements}</View>;
}

const styles = StyleSheet.create({
  paragraph: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 8,
  },
  heading: {
    color: colors.primaryBright,
    fontWeight: '800',
    marginTop: 8,
    marginBottom: 6,
  },
  h1: {
    fontSize: 18,
    lineHeight: 24,
  },
  h2: {
    fontSize: 16,
    lineHeight: 22,
  },
  h3: {
    fontSize: 15,
    lineHeight: 21,
  },
  bold: {
    fontWeight: '800',
    color: '#FFFFFF',
  },
  italic: {
    fontStyle: 'italic',
  },
  strikethrough: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  inlineCode: {
    fontFamily: 'monospace',
    backgroundColor: colors.surfaceSoft,
    color: '#93C5FD',
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  inlineMath: {
    fontWeight: '700',
    color: '#A5F3FC',
  },
  realSubscript: {
    color: '#93C5FD',
    fontWeight: '600',
  },
  mathBlock: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginVertical: 8,
    alignItems: 'center',
  },
  mathBlockText: {
    color: '#E0F2FE',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.4,
    lineHeight: 25,
    textAlign: 'center',
  },
  codeBlock: {
    backgroundColor: '#070B16',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginVertical: 8,
  },
  codeLangTag: {
    color: colors.primaryBright,
    fontSize: 10,
    fontWeight: '800',
    marginBottom: 6,
    letterSpacing: 0.8,
  },
  codeBlockText: {
    fontFamily: 'monospace',
    color: '#E2E8F0',
    fontSize: 12.5,
    lineHeight: 19,
  },
  blockquote: {
    borderLeftWidth: 3,
    borderLeftColor: colors.primaryBright,
    backgroundColor: colors.surfaceElevated,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginVertical: 6,
  },
  tableScroll: {
    marginVertical: 8,
  },
  tableBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    overflow: 'hidden',
    minWidth: 280,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSoft,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableDataRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableDataRowAlt: {
    backgroundColor: colors.surfaceElevated,
  },
  tableCell: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    minWidth: 110,
    maxWidth: 220,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  tableHeaderText: {
    color: colors.primaryBright,
    fontSize: 12,
    fontWeight: '800',
  },
  tableCellText: {
    color: colors.text,
    fontSize: 12.5,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 10,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
    gap: 8,
  },
  bulletDot: {
    color: colors.primaryBright,
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 22,
  },
  listNumber: {
    color: colors.primaryBright,
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 22,
    minWidth: 20,
  },
});
