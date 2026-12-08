/**
 * PDF Q&A Service - Web Stub
 * On web, native PDF processing is not available
 * This provides a no-op implementation for web builds
 */

import {
  PDFAnswer,
  PDFDocument,
  PDFQuestionParams,
} from "../../types/ai.types";

class PDFQAService {
  private static instance: PDFQAService;

  private constructor() {}

  static getInstance(): PDFQAService {
    if (!PDFQAService.instance) {
      PDFQAService.instance = new PDFQAService();
    }
    return PDFQAService.instance;
  }

  async processPDF(uri: string, documentId?: string): Promise<PDFDocument> {
    console.log("PDFQAService: PDF processing not available on web");
    return {
      id: documentId || "web-stub",
      name: "web-stub.pdf",
      path: uri,
      pageCount: 0,
      size: 0,
      processedAt: new Date().toISOString(),
      index: {
        keywords: {},
        concepts: {},
        entities: {},
      },
    };
  }

  async answerQuestion(params: PDFQuestionParams): Promise<PDFAnswer> {
    console.log("PDFQAService: Question answering not available on web");
    return {
      answer: "PDF Q&A is not available on web",
      sources: [],
      confidence: 0,
      processingTime: 0,
    };
  }

  async unloadDocument(documentId: string): Promise<void> {
    console.log("PDFQAService: Unload not available on web");
  }

  getLoadedDocuments(): PDFDocument[] {
    return [];
  }

  clearCache(): void {
    console.log("PDFQAService: Clear cache not available on web");
  }

  getDocumentCount(): number {
    return 0;
  }
}

export default PDFQAService.getInstance();
