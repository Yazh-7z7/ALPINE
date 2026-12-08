/**
 * PDF OCR Fallback Component - Web Version
 *
 * On web, PDFOCRFallback is not supported (native module).
 * This is a no-op stub for web builds.
 */


interface PDFOCRFallbackProps {
  pdfUri: string;
  maxPages?: number;
  onComplete: (result: {
    success: boolean;
    text: string;
    pageCount: number;
    error: string | null;
  }) => void;
  onStatus?: (status: string) => void;
  debug?: boolean;
}

/**
 * Web stub - does nothing on web platform
 */
export function PDFOCRFallback({
  pdfUri,
  maxPages = 10,
  onComplete,
  onStatus,
  debug = false,
}: PDFOCRFallbackProps) {
  // On web, OCR fallback is not supported
  // This component renders nothing
  return null;
}

export default PDFOCRFallback;
