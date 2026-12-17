import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ExtractedSourcePageImage } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfExtractionResult {
  numPages: number;
  extractedText: string;
  pageImages: ExtractedSourcePageImage[];
  usedOcrImages: boolean;
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export async function inspectPdfPageCount(file: File): Promise<number> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    disableAutoFetch: true,
    disableStream: true,
  });
  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;
  await pdf.cleanup();
  await loadingTask.destroy();
  return numPages;
}

export async function extractPdfRange(
  file: File,
  fromPage: number,
  toPage: number,
  onProgress?: (current: number, total: number) => void
): Promise<PdfExtractionResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    disableAutoFetch: true,
    disableStream: true,
  });
  const pdf = await loadingTask.promise;

  const totalBookPages = pdf.numPages;
  const start = Math.max(1, Math.min(fromPage || 1, totalBookPages));
  const end = Math.max(start, Math.min(toPage || start + 4, totalBookPages, start + 24));
  const count = end - start + 1;

  const textChunks: string[] = [];

  for (let p = start; p <= end; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageStr = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (pageStr) {
      textChunks.push(`--- صفحة ${p} ---\n${pageStr}`);
    }
    onProgress?.(p - start + 1, count);
    await yieldToBrowser();
  }

  const combinedText = textChunks.join('\n\n').trim();
  const pageImages: ExtractedSourcePageImage[] = [];
  let usedOcrImages = false;

  // If PDF pages are scanned images (very little selectable text), render up to 6 pages as compressed JPEGs
  if (combinedText.length < 90) {
    usedOcrImages = true;
    const renderLimit = Math.min(end, start + 5);
    for (let p = start; p <= renderLimit; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1.25 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        pageImages.push({
          pageNumber: p,
          mimeType: 'image/jpeg',
          dataBase64: dataUrl,
        });
      }
      onProgress?.(p - start + 1, renderLimit - start + 1);
      await yieldToBrowser();
    }
  }

  await pdf.cleanup();
  await loadingTask.destroy();

  return {
    numPages: totalBookPages,
    extractedText: combinedText,
    pageImages,
    usedOcrImages,
  };
}

export async function compressImageFile(
  file: File
): Promise<ExtractedSourcePageImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('صيغة الصورة غير مدعومة'));
      img.onload = () => {
        const maxWidth = 1360;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر معالجة الصورة'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.76);
        resolve({
          mimeType: 'image/jpeg',
          dataBase64: dataUrl,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
