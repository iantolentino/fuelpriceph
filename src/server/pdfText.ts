import { getDocumentProxy } from 'unpdf';
import type { PdfTextToken } from '../utils/doePdfParser.js';

/** Every piece of text in the PDF with its position on the page. */
export async function extractPdfTokens(buf: Buffer): Promise<PdfTextToken[][]> {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const pages: PdfTextToken[][] = [];
  for (let n = 1; n <= pdf.numPages; n += 1) {
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    // The viewport transform applies the page's own rotation, so rows always read left to right.
    const viewport = page.getViewport({ scale: 1 });
    const [a, b, c, d, e, f] = viewport.transform;
    const tokens: PdfTextToken[] = [];
    for (const item of items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [, , , , x, y] = item.transform as number[];
      tokens.push({
        col: a * x + c * y + e,
        row: viewport.height - (b * x + d * y + f),
        txt: item.str.trim(),
      });
    }
    pages.push(tokens);
  }
  return pages;
}
