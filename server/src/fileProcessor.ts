import fs from 'fs';
import path from 'path';
import mammoth from 'mammoth';
import { Part } from '@google/genai';

const NATIVE_MULTIMODAL_PREFIXES = ['image/', 'audio/', 'video/'];
const NATIVE_EXACT_MIMES = new Set([
  'application/pdf',
]);

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.xml',
  '.html',
  '.htm',
  '.yaml',
  '.yml',
  '.tex',
  '.py',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.java',
  '.c',
  '.cpp',
  '.cs',
  '.go',
  '.rs',
  '.sql',
  '.sh',
  '.ps1',
  '.r',
  '.ipynb',
  '.log',
  '.ini',
  '.env',
]);

function inferMimeType(filePath: string, providedMime: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (providedMime && providedMime !== 'application/octet-stream') {
    return providedMime;
  }
  switch (ext) {
    case '.pdf':
      return 'application/pdf';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.heic':
      return 'image/heic';
    case '.gif':
      return 'image/gif';
    case '.mp3':
      return 'audio/mp3';
    case '.wav':
      return 'audio/wav';
    case '.m4a':
      return 'audio/mp4';
    case '.mp4':
      return 'video/mp4';
    case '.docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    default:
      if (TEXT_EXTENSIONS.has(ext)) {
        return 'text/plain';
      }
      return providedMime || 'application/octet-stream';
  }
}

function isLikelyTextBuffer(buf: Buffer): boolean {
  const sampleLength = Math.min(buf.length, 2048);
  if (sampleLength === 0) return true;
  let zeroBytes = 0;
  for (let i = 0; i < sampleLength; i++) {
    if (buf[i] === 0) zeroBytes++;
  }
  return zeroBytes === 0;
}

export async function buildGeminiPartFromFile(
  filePath: string,
  originalName: string,
  providedMimeType: string
): Promise<Part> {
  const ext = path.extname(originalName || filePath).toLowerCase();
  const mimeType = inferMimeType(originalName || filePath, providedMimeType);
  const buffer = fs.readFileSync(filePath);

  // 1. Native Gemini Multimodal types (Images, PDFs, Audio, Video)
  const isNativeMultimodal =
    NATIVE_EXACT_MIMES.has(mimeType) ||
    NATIVE_MULTIMODAL_PREFIXES.some((prefix) => mimeType.startsWith(prefix));

  if (isNativeMultimodal) {
    return {
      inlineData: {
        mimeType,
        data: buffer.toString('base64'),
      },
    };
  }

  // 2. Word .docx extraction via Mammoth
  if (
    ext === '.docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    const extracted = result.value.trim();
    return {
      text: `[Zawartość pliku DOCX: "${originalName}"]\n\n${
        extracted || '(Plik DOCX nie zawierał tekstu możliwego do odczytania)'
      }`,
    };
  }

  // 3. Text, code, CSV, Markdown, JSON, LaTeX, notebooks, or any readable text file
  if (mimeType.startsWith('text/') || TEXT_EXTENSIONS.has(ext) || isLikelyTextBuffer(buffer)) {
    const textContent = buffer.toString('utf-8').slice(0, 250_000);
    return {
      text: `[Zawartość pliku "${originalName}" (${mimeType})]\n\n${textContent}`,
    };
  }

  // 4. Fallback for arbitrary binary formats: attempt printable ASCII/UTF-8 string extraction
  const printableMatches = buffer
    .toString('utf-8')
    .replace(/[^\p{L}\p{N}\p{P}\p{Z}\n\r\t]/gu, ' ')
    .replace(/\s{3,}/g, ' ')
    .trim()
    .slice(0, 80_000);

  return {
    text: `[Plik binarny "${originalName}" (${mimeType}, ${buffer.length} bajtów). Wyodrębnione fragmenty tekstowe:]\n\n${
      printableMatches || 'Brak czytelnych ciągów tekstowych w pliku binarnym.'
    }`,
  };
}
