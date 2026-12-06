export interface ItineraryDay {
  /** Null when the source has activities but no day heading. */
  number: number | null;
  /** Original heading line, without a bullet or markdown markers. */
  heading: string;
  items: string[];
}

export interface ItineraryPlan {
  intro: string[];
  days: ItineraryDay[];
  highlightsTitle: string;
  highlights: string[];
}

const ORDINALS: Record<string, number> = {
  الأول: 1,
  الاول: 1,
  الأولى: 1,
  الاولى: 1,
  الثاني: 2,
  الثانى: 2,
  الثانية: 2,
  الثالث: 3,
  الثالثة: 3,
  الرابع: 4,
  الرابعة: 4,
  الخامس: 5,
  الخامسة: 5,
  السادس: 6,
  السادسة: 6,
  السابع: 7,
  السابعة: 7,
  الثامن: 8,
  الثامنة: 8,
  التاسع: 9,
  التاسعة: 9,
  العاشر: 10,
  العاشرة: 10,
  'الحادي عشر': 11,
  'الثاني عشر': 12,
};

const DAY_LABEL = Object.keys(ORDINALS).sort((a, b) => b.length - a.length).join('|');
const DAY_PATTERN = new RegExp(
  `^(?:day|(?:ال)?يوم)\\s+(${DAY_LABEL}|[0-9٠-٩۰-۹]+)\\s*[:.\\-–—]?\\s*(.*)$`,
  'i',
);
const HIGHLIGHT_PATTERN =
  /^(?:tour\s+highlights|highlights|أهم\s+معالم\s+الرحلة|أهم\s+المعالم|أبرز\s+المعالم|أبرز\s+ما\s+في\s+الرحلة)\s*[:：]?\s*(.*)$/i;

export function parseItinerary(value: string | null | undefined): ItineraryPlan {
  const plan: ItineraryPlan = { intro: [], days: [], highlightsTitle: '', highlights: [] };
  const lines = toLines(value ?? '');
  let day: ItineraryDay | null = null;
  let highlights = false;

  const pushDay = () => {
    if (day && (day.heading || day.items.length)) {
      plan.days.push(day);
    }
    day = null;
  };

  for (const line of lines) {
    const cleaned = cleanLine(line);
    if (!cleaned) {
      continue;
    }
    const highlight = HIGHLIGHT_PATTERN.exec(cleaned);
    if (highlight && isHeadingLine(cleaned, highlight[1] ?? '')) {
      pushDay();
      highlights = true;
      plan.highlightsTitle = cleaned.replace(/\s*[:：]\s*$/, '').trim();
      const rest = (highlight[1] ?? '').trim();
      if (rest) {
        plan.highlights.push(rest);
      }
      continue;
    }
    const matchedDay = matchDay(cleaned);
    if (matchedDay) {
      pushDay();
      highlights = false;
      day = { number: matchedDay.number, heading: cleaned, items: [] };
      continue;
    }
    const items = activitiesFrom(line, cleaned);
    if (highlights) {
      plan.highlights.push(...items);
    } else if (day) {
      day.items.push(...items);
    } else if (wasBullet(line)) {
      plan.intro.push(...items);
    } else {
      plan.intro.push(cleaned);
    }
  }
  pushDay();

  if (!plan.days.length && plan.intro.length) {
    plan.days.push({ number: null, heading: '', items: plan.intro });
    plan.intro = [];
  }
  return plan;
}

export function itineraryDirection(value: string | null | undefined): 'rtl' | 'ltr' {
  const text = value ?? '';
  const arabic = text.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  return arabic > latin ? 'rtl' : 'ltr';
}

export function activityIsTimed(value: string): boolean {
  return /^(?:[0-9٠-٩]{1,2}[:.][0-9٠-٩]{2}|[0-9٠-٩]{1,2}\s*(?:am|pm|[ap]\.m\.))/i.test(value.trim());
}

function matchDay(line: string): { number: number } | null {
  const match = DAY_PATTERN.exec(line);
  if (!match) {
    return null;
  }
  const token = toWesternDigits(match[1] ?? '').trim();
  const numeric = Number(token);
  if (Number.isInteger(numeric) && numeric > 0) {
    return { number: numeric };
  }
  const ordinal = ORDINALS[token];
  return ordinal ? { number: ordinal } : null;
}

function isHeadingLine(line: string, remainder: string): boolean {
  const extra = remainder.trim();
  if (!extra) {
    return true;
  }
  return extra.length < 80 && !/[.!?؟۔]/.test(extra);
}

function activitiesFrom(original: string, cleaned: string): string[] {
  const pieces = explodeBullets(cleaned);
  if (wasBullet(original) || activityIsTimed(cleaned)) {
    return pieces.length ? pieces : [cleaned];
  }
  return pieces.flatMap((piece) => splitSentences(piece));
}

function explodeBullets(line: string): string[] {
  const parts = line
    .split(/\s*[•●▪◦·]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [line];
}

function splitSentences(text: string): string[] {
  if (activityIsTimed(text)) {
    return [text];
  }
  const chars = Array.from(text);
  const parts: string[] = [];
  let current = '';
  for (let index = 0; index < chars.length; index += 1) {
    const mark = chars[index] ?? '';
    current += mark;
    if (!'.!?؟۔'.includes(mark)) {
      continue;
    }
    const previous = chars[index - 1] ?? '';
    if (/[\dA-Z]/.test(previous)) {
      continue;
    }
    let nextIndex = index + 1;
    while (chars[nextIndex] === ' ') {
      nextIndex += 1;
    }
    const next = chars[nextIndex] ?? '';
    if (!next || /[A-Z\u0600-\u06FF]/.test(next)) {
      const sentence = current.trim();
      if (sentence) {
        parts.push(sentence);
      }
      current = '';
      index = nextIndex - 1;
    }
  }
  const rest = current.trim();
  if (rest) {
    parts.push(rest);
  }
  return parts.length ? parts : [text];
}

function wasBullet(line: string): boolean {
  return /^(?:[•●▪◦·]\s*|\*\s+|[-–—]\s+|\d+[.)]\s+)/.test(line.trim());
}

function cleanLine(line: string): string {
  return line
    .replace(/^(?:[•●▪◦·]\s*|\*\s+|[-–—]\s+|\d+[.)]\s+)/, '')
    .replace(/^\*\*\s*/, '')
    .replace(/\s*\*\*$/, '')
    .trim();
}

function toLines(value: string): string[] {
  return value
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function toWesternDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}
