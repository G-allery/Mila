// Graceful Browser OCR Helper for uploaded WhatsApp screenshots
// - Uses native Chromium TextDetector API when available in the browser.
// - Never fabricates text or silently discards screenshots!
// - If unsupported or incomplete, returns `manual_review_required` so the original
//   screenshot is preserved and the admin can review/correct messages manually.

import type { OcrStatus } from '../types/expansion';

export interface OcrExtractionResult {
  status: OcrStatus;
  rawText: string;
  note: string;
}

interface TextDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue: string }>>;
}

export async function attemptScreenshotOcr(file: File): Promise<OcrExtractionResult> {
  try {
    const win = window as unknown as {
      TextDetector?: new () => TextDetectorLike;
    };
    if (!win.TextDetector) {
      return {
        status: 'manual_review_required',
        rawText: '',
        note: 'Automatic browser OCR is not available on this browser. The original screenshot is safely preserved — you can keep it as an original screenshot or type/paste messages below to recreate it.',
      };
    }

    const bitmap = await createImageBitmap(file);
    const detector = new win.TextDetector();
    const results = await detector.detect(bitmap);
    if ('close' in bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }

    const lines = results
      .map((r) => (r.rawValue || '').trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return {
        status: 'manual_review_required',
        rawText: '',
        note: 'No readable text was detected automatically. The original screenshot is preserved for direct display or manual entry.',
      };
    }

    return {
      status: 'completed',
      rawText: lines.join('\n'),
      note: `Extracted ${lines.length} text line(s). Please review and correct sender/timestamps before publishing.`,
    };
  } catch {
    return {
      status: 'failed',
      rawText: '',
      note: 'OCR extraction could not complete. The original screenshot is safely preserved and ready to display or transcribe manually.',
    };
  }
}
