import React from 'react';
import { StyleSheet, Text, TextStyle, View } from 'react-native';
import { colors } from '../theme';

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
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  'n': 'ⁿ',
  'i': 'ⁱ',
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
  '=': '₌',
  '(': '₍',
  ')': '₎',
  'a': 'ₐ',
  'e': 'ₑ',
  'i': 'ᵢ',
  'k': 'ₖ',
  'm': 'ₘ',
  'n': 'ₙ',
  'o': 'ₒ',
  'p': 'ₚ',
  'r': 'ᵣ',
  's': 'ₛ',
  't': 'ₜ',
  'x': 'ₓ',
};

function toSuperscript(str: string): string {
  const mapped = [...str].map((ch) => SUPERSCRIPT_MAP[ch] ?? ch).join('');
  return mapped;
}

function toSubscript(str: string): string {
  const mapped = [...str].map((ch) => SUBSCRIPT_MAP[ch] ?? ch).join('');
  return mapped;
}

export function formatLatexToUnicode(input: string): string {
  let s = input.trim();

  // Remove \left and \right sizing directives and \text{...} / \mathrm{...}
  s = s.replace(/\\left\b|\\right\b/g, '');
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^{}]+)\}/g, '$1');

  // Vectors & accents: \vec{F} -> F⃗, \hat{u} -> û, \bar{x} -> x̄
  s = s.replace(/\\vec\{([^{}]+)\}/g, '$1\u20D7');
  s = s.replace(/\\overrightarrow\{([^{}]+)\}/g, '$1\u20D7');
  s = s.replace(/\\bar\{([^{}]+)\}/g, '$1\u0304');
  s = s.replace(/\\hat\{([^{}]+)\}/g, '$1\u0302');
  s = s.replace(/\\dot\{([^{}]+)\}/g, '$1\u0307');

  // Fractions: \frac{a}{b} -> a / b (or (a)/(b) if complex)
  for (let i = 0; i < 3; i++) {
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, num: string, den: string) => {
      const n = num.trim();
      const d = den.trim();
      const wrapN = n.includes(' ') || n.includes('+') || n.includes('-') ? `(${n})` : n;
      const wrapD = d.includes(' ') || d.includes('+') || d.includes('-') ? `(${d})` : d;
      return `${wrapN} / ${wrapD}`;
    });
  }

  // Roots: \sqrt[n]{x} and \sqrt{x}
  s = s.replace(/\\sqrt\[([^{}\]]+)\]\{([^{}]+)\}/g, (_m, deg: string, inner: string) => {
    return `${toSuperscript(deg)}√(${inner.trim()})`;
  });
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, (_m, inner: string) => {
    const clean = inner.trim();
    return clean.length === 1 ? `√${clean}` : `√(${clean})`;
  });

  // Greek letters & math operators
  const replacements: Array<[RegExp, string]> = [
    [/\\varepsilon\b/g, 'ε'],
    [/\\epsilon\b/g, 'ε'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\Gamma\b/g, 'Γ'],
    [/\\delta\b/g, 'δ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\theta\b/g, 'θ'],
    [/\\Theta\b/g, 'Θ'],
    [/\\vartheta\b/g, 'θ'],
    [/\\lambda\b/g, 'λ'],
    [/\\Lambda\b/g, 'Λ'],
    [/\\mu\b/g, 'μ'],
    [/\\nu\b/g, 'ν'],
    [/\\pi\b/g, 'π'],
    [/\\Pi\b/g, 'Π'],
    [/\\rho\b/g, 'ρ'],
    [/\\sigma\b/g, 'σ'],
    [/\\Sigma\b/g, 'Σ'],
    [/\\tau\b/g, 'τ'],
    [/\\phi\b/g, 'φ'],
    [/\\varphi\b/g, 'φ'],
    [/\\Phi\b/g, 'Φ'],
    [/\\psi\b/g, 'ψ'],
    [/\\Psi\b/g, 'Ψ'],
    [/\\omega\b/g, 'ω'],
    [/\\Omega\b/g, 'Ω'],
    [/\\eta\b/g, 'η'],
    [/\\kappa\b/g, 'κ'],
    [/\\zeta\b/g, 'ζ'],
    [/\\cdot\b/g, '·'],
    [/\\times\b/g, '×'],
    [/\\div\b/g, '÷'],
    [/\\pm\b/g, '±'],
    [/\\mp\b/g, '∓'],
    [/\\leq\b|\\le\b/g, '≤'],
    [/\\geq\b|\\ge\b/g, '≥'],
    [/\\neq\b|\\ne\b/g, '≠'],
    [/\\approx\b/g, '≈'],
    [/\\equiv\b/g, '≡'],
    [/\\propto\b/g, '∝'],
    [/\\infty\b/g, '∞'],
    [/\\partial\b/g, '∂'],
    [/\\nabla\b/g, '∇'],
    [/\\sum\b/g, '∑'],
    [/\\prod\b/g, '∏'],
    [/\\int\b/g, '∫'],
    [/\\oint\b/g, '∮'],
    [/\\rightarrow\b|\\to\b/g, '→'],
    [/\\leftarrow\b/g, '←'],
    [/\\Rightarrow\b|\\implies\b/g, '⇒'],
    [/\\Leftrightarrow\b|\\iff\b/g, '⇔'],
    [/\\in\b/g, '∈'],
    [/\\notin\b/g, '∉'],
    [/\\subset\b/g, '⊂'],
    [/\\subseteq\b/g, '⊆'],
    [/\\cup\b/g, '∪'],
    [/\\cap\b/g, '∩'],
    [/\\forall\b/g, '∀'],
    [/\\exists\b/g, '∃'],
    [/\\degree\b|\\circ\b/g, '°'],
    [/\\angle\b/g, '∠'],
    [/\\perp\b/g, '⊥'],
    [/\\parallel\b/g, '∥'],
    [/\\sin\b/g, 'sin'],
    [/\\cos\b/g, 'cos'],
    [/\\tan\b/g, 'tg'],
    [/\\cot\b/g, 'ctg'],
    [/\\ln\b/g, 'ln'],
    [/\\log\b/g, 'log'],
    [/\\exp\b/g, 'exp'],
    [/\\lim\b/g, 'lim'],
    [/\\,/g, ' '],
    [/\\;/g, ' '],
    [/\\:/g, ' '],
    [/\\quad\b|\\qquad\b/g, '  '],
  ];

  for (const [regex, rep] of replacements) {
    s = s.replace(regex, rep);
  }

  // Superscripts & subscripts: ^{...} or ^x, _{...} or _x
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, inner: string) => toSuperscript(inner));
  s = s.replace(/\^([0-9+\-ni])/g, (_m, ch: string) => toSuperscript(ch));
  s = s.replace(/_\{([^{}]+)\}/g, (_m, inner: string) => toSubscript(inner));
  s = s.replace(/_([0-9a-zA-Z])/g, (_m, ch: string) => toSubscript(ch));

  // Clean up leftover braces & extra spaces
  s = s.replace(/[{}]/g, '');
  s = s.replace(/\s{2,}/g, ' ').trim();
  return s;
}

function renderInlineSegments(text: string, baseStyle?: TextStyle) {
  // Match **bold**, `code`, $inline math$, or *italic*
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\$[^$\n]+\$|\*[^*\n]+\*)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const inner = part.slice(2, -2);
      // Bold text may itself contain inline $math$
      return (
        <Text key={idx} style={[baseStyle, styles.bold]}>
          {renderInlineSegments(inner, { ...baseStyle, ...styles.bold })}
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
      return (
        <Text key={idx} style={[baseStyle, styles.inlineMath]}>
          {formatLatexToUnicode(part.slice(1, -1))}
        </Text>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <Text key={idx} style={[baseStyle, styles.italic]}>
          {part.slice(1, -1)}
        </Text>
      );
    }

    return (
      <Text key={idx} style={baseStyle}>
        {part}
      </Text>
    );
  });
}

interface RichMathTextProps {
  text: string;
  style?: TextStyle;
}

export function RichMathText({ text, style }: RichMathTextProps) {
  if (!text) return null;

  // Normalize display math blocks $$...$$ and \[...\] onto their own lines
  const normalized = text
    .replace(/\r\n/g, '\n')
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `\n$$${inner.trim()}$$\n`)
    .replace(/\\\(([^)]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`);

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

    // Horizontal divider --- or ***
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<View key={`hr-${i}`} style={styles.divider} />);
      i++;
      continue;
    }

    // Single-line display math: $$...$$
    if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
      const formula = formatLatexToUnicode(trimmed.slice(2, -2));
      elements.push(
        <View key={`math-${i}`} style={styles.mathBlock}>
          <Text style={styles.mathBlockText}>{formula}</Text>
        </View>
      );
      i++;
      continue;
    }

    // Multi-line display math: starts with $$
    if (trimmed === '$$') {
      const mathLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '$$') {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing $$
      elements.push(
        <View key={`mmath-${i}`} style={styles.mathBlock}>
          <Text style={styles.mathBlockText}>{formatLatexToUnicode(mathLines.join(' '))}</Text>
        </View>
      );
      continue;
    }

    // Headings: #, ##, ###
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

    // Bullet list item: * item or - item
    const bulletMatch = trimmed.match(/^[\*\-•]\s+(.*)$/);
    if (bulletMatch) {
      elements.push(
        <View key={`li-${i}`} style={styles.listRow}>
          <Text style={styles.bulletDot}>•</Text>
          <Text style={[styles.paragraph, style, { flex: 1, marginBottom: 0 }]}>
            {renderInlineSegments(bulletMatch[1], style)}
          </Text>
        </View>
      );
      i++;
      continue;
    }

    // Numbered list item: 1. item
    const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (numMatch) {
      elements.push(
        <View key={`ol-${i}`} style={styles.listRow}>
          <Text style={styles.listNumber}>{numMatch[1]}</Text>
          <Text style={[styles.paragraph, style, { flex: 1, marginBottom: 0 }]}>
            {renderInlineSegments(numMatch[2], style)}
          </Text>
        </View>
      );
      i++;
      continue;
    }

    // Standard paragraph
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
    textAlign: 'center',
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
    paddingLeft: 4,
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
