import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { UPLOADS_DIR } from './storage';
import { UploadedFileInfo } from './types';

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  ) {
    return true;
  }
  return false;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function extractReadableTextFromHtml(html: string, sourceUrl: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : sourceUrl;

  const metaDescMatch = html.match(
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i
  );
  const metaDesc = metaDescMatch ? decodeHtmlEntities(metaDescMatch[1]).trim() : '';

  // Remove non-content elements
  let cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  // Preserve paragraph/heading breaks
  cleaned = cleaned
    .replace(/<\/(p|div|section|article|h[1-6]|li|tr|br)\s*>/gi, '\n')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  cleaned = decodeHtmlEntities(cleaned)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim()
    .slice(0, 180_000);

  const combined = [
    `Źródło (URL): ${sourceUrl}`,
    `Tytuł strony: ${rawTitle}`,
    metaDesc ? `Opis: ${metaDesc}` : '',
    '',
    '--- TREŚĆ STRONY ---',
    cleaned,
  ]
    .filter(Boolean)
    .join('\n');

  return { title: rawTitle, text: combined };
}

export async function fetchUrlAsUploadedFile(rawUrl: string): Promise<UploadedFileInfo> {
  const trimmed = rawUrl.trim();
  const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalizedUrl);
  } catch {
    throw new Error('Podaj poprawny adres URL (np. https://pl.wikipedia.org/wiki/...).');
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('Obsługiwane są wyłącznie linki http:// oraz https://.');
  }

  if (isBlockedHost(parsedUrl.hostname)) {
    throw new Error('Ten adres URL nie może zostać pobrany ze względów bezpieczeństwa.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18_000);

  let res: Response;
  try {
    res = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; GeminiAkademiaAI/1.0; +https://gemini-study-app-mobile.vercel.app)',
        Accept: 'text/html,application/pdf,text/plain,image/*,*/*;q=0.8',
        'Accept-Language': 'pl-PL,pl;q=0.9,en;q=0.8',
      },
    });
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Przekroczono czas oczekiwania na odpowiedź ze strony (18 s).');
    }
    throw new Error('Nie udało się połączyć z podanym adresem URL. Sprawdź czy link działa.');
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    throw new Error(`Strona zwróciła błąd HTTP ${res.status}. Sprawdź, czy link jest publicznie dostępny.`);
  }

  const contentType = (res.headers.get('content-type') || 'text/html').split(';')[0].trim().toLowerCase();

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  // Case 1: Direct PDF or Image link -> save raw binary so Gemini reads it natively!
  if (contentType === 'application/pdf' || contentType.startsWith('image/')) {
    const arrBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrBuf);
    if (buf.length > 25 * 1024 * 1024) {
      throw new Error('Plik pod linkiem przekracza maksymalny rozmiar 25 MB.');
    }
    const ext =
      contentType === 'application/pdf'
        ? '.pdf'
        : contentType === 'image/png'
        ? '.png'
        : contentType === 'image/webp'
        ? '.webp'
        : '.jpg';
    const storedFileName = `${uuidv4()}${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, storedFileName), buf);
    const urlPathName = decodeURIComponent(path.basename(parsedUrl.pathname) || `link${ext}`);
    return {
      originalName: urlPathName,
      mimeType: contentType,
      sizeBytes: buf.length,
      storedFileName,
    };
  }

  // Case 2: HTML / Text / Markdown / JSON webpage -> extract clean readable content
  const rawBody = await res.text();
  if (!rawBody || rawBody.trim().length < 20) {
    throw new Error('Strona pod tym linkiem nie zawiera czytelnej treści tekstowej.');
  }

  let finalText = rawBody;
  let displayName = parsedUrl.hostname + (parsedUrl.pathname !== '/' ? parsedUrl.pathname.slice(0, 40) : '');

  if (contentType.includes('html') || rawBody.trim().startsWith('<')) {
    const extracted = extractReadableTextFromHtml(rawBody, parsedUrl.toString());
    finalText = extracted.text;
    displayName = extracted.title.slice(0, 80) || displayName;
  } else {
    finalText = `Źródło (URL): ${parsedUrl.toString()}\n\n${rawBody.slice(0, 180_000)}`;
  }

  const buf = Buffer.from(finalText, 'utf-8');
  const storedFileName = `${uuidv4()}.txt`;
  fs.writeFileSync(path.join(UPLOADS_DIR, storedFileName), buf);

  return {
    originalName: `🔗 ${displayName}`,
    mimeType: 'text/plain',
    sizeBytes: buf.length,
    storedFileName,
  };
}
