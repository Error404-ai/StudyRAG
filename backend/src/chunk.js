/**
 * Split one page of text into overlapping chunks.
 * ~2000 characters is roughly 500 tokens for English text.
 * Overlap keeps a sentence that straddles a boundary retrievable from both sides.
 */
export function chunkText(text, { size = 2000, overlap = 200 } = {}) {
  if (overlap >= size) throw new Error("overlap must be smaller than size");
  const chunks = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + size, text.length);

    // Prefer to cut at a sentence end, then at a space, instead of mid-word.
    if (end < text.length) {
      const window = text.slice(start, end);
      const sentenceEnd = Math.max(
        window.lastIndexOf(". "),
        window.lastIndexOf("? "),
        window.lastIndexOf("! ")
      );
      const lastSpace = window.lastIndexOf(" ");
      if (sentenceEnd > size * 0.5) end = start + sentenceEnd + 1;
      else if (lastSpace > size * 0.5) end = start + lastSpace;
    }

    const piece = text.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= text.length) break;
    start = end - overlap;
  }
  return chunks;
}

/** Turn extracted pages into chunk records with page metadata. */
export function chunkPages(pages, opts) {
  const out = [];
  for (const { page, text } of pages) {
    chunkText(text, opts).forEach((chunk, i) => {
      out.push({ page, chunkIndex: i, text: chunk });
    });
  }
  return out;
}
