export interface PdfExtractionResult {
  ok: true;
  text: string;
  pageCount: number;
}

export interface PdfExtractionError {
  ok: false;
  error: string;
}

export async function extractTextFromPdf(
  file: File
): Promise<PdfExtractionResult | PdfExtractionError> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdfjs = await import("pdfjs-dist");

    // Configure worker using CDN matching installed version, falling back cleanly if blocked
    if (!pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;
    }

    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    const pages: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const strings = textContent.items
        .map((item) => ("str" in item ? item.str : ""))
        .filter((s) => s.length > 0);
      pages.push(strings.join(" "));
    }

    const combined = pages.join("\n\n").trim();
    if (!combined) {
      return {
        ok: false,
        error:
          "No selectable text was found in this PDF (it may be scanned or image-based). Please paste the document text manually.",
      };
    }

    return {
      ok: true,
      text: combined,
      pageCount: pdf.numPages,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown PDF parsing error";
    return {
      ok: false,
      error: `Failed to extract text from PDF (${message}). Please copy and paste the content manually.`,
    };
  }
}
