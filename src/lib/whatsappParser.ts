// Real WhatsApp Export & Copy/Paste Parser
// Supports:
//   - [5/8/2024, 11:42 PM] Mark: Hey
//   - [05/08/2024, 23:42:10] Milly: Hello
//   - 5/8/24, 11:42 PM - Mark: Hey
//   - 2024-08-05, 23:42 - Mark: Hey
//   - Arabic, English, Franco Arabic, emojis, RTL marks (\u200e, \u202f), multiline messages
//   - Unrecognized sender lines & media placeholders (<Media omitted>, image omitted)
//   - Deterministic dedupe hash so re-imports never duplicate messages!

import type { SenderSide } from '../types/expansion';

export interface ParsedWhatsAppMessage {
  tempId: string;
  dateGroup: string;
  timeLabel: string;
  sender: string;
  senderSide: SenderSide;
  body: string;
  sentTimestamp: string | null;
  dedupeHash: string;
  isSystem?: boolean;
  isMediaPlaceholder?: boolean;
}

const BIDI_CLEAN_RE = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const NARROW_NBSP_RE = /\u202f|\u00a0/g;

// Match WhatsApp bracketed & dashed header formats
const BRACKET_RE =
  /^\[(\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APMapm]{2})?)\]\s*(.*)$/;
const DASH_RE =
  /^(\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APMapm]{2})?)\s*[-–—]\s*(.*)$/;

const MEDIA_PLACEHOLDER_RE =
  /^(?:<media omitted>|image omitted|video omitted|audio omitted|sticker omitted|gif omitted|document omitted|‎?image omitted|تم حذف الوسائط)$/i;

function normalizeLine(raw: string): string {
  return raw.replace(BIDI_CLEAN_RE, '').replace(NARROW_NBSP_RE, ' ').replace(/\r$/, '');
}

export function inferSenderSide(
  sender: string,
  partnerAName = 'Mark',
  partnerBName = 'Milly'
): SenderSide {
  const s = sender.trim().toLowerCase();
  if (!s || s === 'system') return 'system';
  const a = partnerAName.trim().toLowerCase();
  const b = partnerBName.trim().toLowerCase();
  if (s === a || s.includes(a) || s === 'mark' || s === 'me' || s === 'you') return 'mark';
  if (s === b || s.includes(b) || s === 'milly' || s === 'mila') return 'milly';
  return 'milly';
}

export function computeDedupeHash(dateGroup: string, timeLabel: string, sender: string, body: string): string {
  const str = `${dateGroup.trim()}|${timeLabel.trim()}|${sender.trim().toLowerCase()}|${body.trim()}`;
  let h1 = 5381;
  let h2 = 52711;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = ((h1 * 33) ^ ch) >>> 0;
    h2 = ((h2 * 65599) ^ ch) >>> 0;
  }
  return `wa_${h1.toString(16)}_${h2.toString(16)}`;
}

function tryBuildIso(dateStr: string, timeStr: string): string | null {
  try {
    const parts = dateStr.split(/[\/.\-]/).map((p) => Number(p));
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
    let y = 0;
    let m = 0;
    let d = 0;
    if (parts[0] > 1900) {
      [y, m, d] = parts;
    } else {
      // Heuristic: if second > 12 it's MM/DD, otherwise assume DD/MM (common in Egypt/Europe)
      if (parts[1] > 12) {
        m = parts[0];
        d = parts[1];
      } else {
        d = parts[0];
        m = parts[1];
      }
      y = parts[2] < 100 ? 2000 + parts[2] : parts[2];
    }
    const tm = timeStr.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
    if (!tm) return null;
    let hh = Number(tm[1]);
    const mm = Number(tm[2]);
    const ss = Number(tm[3] || 0);
    const ap = tm[4]?.toUpperCase();
    if (ap === 'PM' && hh < 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    const dt = new Date(y, m - 1, d, hh, mm, ss);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  } catch {
    return null;
  }
}

export function parseWhatsAppText(
  rawText: string,
  options: { defaultSender?: string; partnerA?: string; partnerB?: string } = {}
): ParsedWhatsAppMessage[] {
  const defaultSender = (options.defaultSender || 'Milly').trim();
  const partnerA = options.partnerA || 'Mark';
  const partnerB = options.partnerB || 'Milly';
  const lines = rawText.split('\n').map(normalizeLine);
  const out: ParsedWhatsAppMessage[] = [];
  let seq = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    const match = line.match(BRACKET_RE) || line.match(DASH_RE);

    if (match) {
      const [, dateGroup, timeLabel, rest] = match;
      const colonIdx = rest.indexOf(':');
      if (colonIdx > 0 && colonIdx < 48) {
        const sender = rest.slice(0, colonIdx).trim();
        const body = rest.slice(colonIdx + 1).trim();
        const isMedia = MEDIA_PLACEHOLDER_RE.test(body);
        out.push({
          tempId: `tmp_${Date.now()}_${seq++}`,
          dateGroup: dateGroup.trim(),
          timeLabel: timeLabel.trim(),
          sender,
          senderSide: inferSenderSide(sender, partnerA, partnerB),
          body,
          sentTimestamp: tryBuildIso(dateGroup.trim(), timeLabel.trim()),
          dedupeHash: computeDedupeHash(dateGroup, timeLabel, sender, body),
          isMediaPlaceholder: isMedia,
        });
      } else {
        // System notice (e.g. "Messages are end-to-end encrypted")
        const body = rest.trim();
        if (!body) continue;
        out.push({
          tempId: `tmp_${Date.now()}_${seq++}`,
          dateGroup: dateGroup.trim(),
          timeLabel: timeLabel.trim(),
          sender: 'System',
          senderSide: 'system',
          body,
          sentTimestamp: tryBuildIso(dateGroup.trim(), timeLabel.trim()),
          dedupeHash: computeDedupeHash(dateGroup, timeLabel, 'System', body),
          isSystem: true,
        });
      }
    } else if (out.length > 0 && line.length > 0) {
      // Multiline continuation of the previous message
      const last = out[out.length - 1];
      last.body = `${last.body}\n${line.trimEnd()}`;
      last.dedupeHash = computeDedupeHash(last.dateGroup, last.timeLabel, last.sender, last.body);
    } else if (trimmed.length > 0) {
      // Free-form line without timestamp header -> assign default sender safely
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0 && colonIdx < 28 && !/^https?:/i.test(trimmed)) {
        const sender = trimmed.slice(0, colonIdx).trim();
        const body = trimmed.slice(colonIdx + 1).trim();
        out.push({
          tempId: `tmp_${Date.now()}_${seq++}`,
          dateGroup: '',
          timeLabel: '',
          sender,
          senderSide: inferSenderSide(sender, partnerA, partnerB),
          body,
          sentTimestamp: null,
          dedupeHash: computeDedupeHash('', '', sender, body),
        });
      } else {
        out.push({
          tempId: `tmp_${Date.now()}_${seq++}`,
          dateGroup: '',
          timeLabel: '',
          sender: defaultSender,
          senderSide: inferSenderSide(defaultSender, partnerA, partnerB),
          body: trimmed,
          sentTimestamp: null,
          dedupeHash: computeDedupeHash('', '', defaultSender, trimmed),
        });
      }
    }
  }

  return out;
}
