import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

/**
 * Extract text page by page so every chunk can carry a page number
 * (needed later for citations).
 * @param {Buffer} buffer
 * @returns {Promise<{page: number, text: string}[]>}
 */
export async function extractPages(buffer) {
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  }).promise;

  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => item.str)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) pages.push({ page: i, text });
  }
  return pages;
}
