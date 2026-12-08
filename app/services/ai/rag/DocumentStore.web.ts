/**
 * Document Store - Web Stub
 * On web, SQLite is not available via expo-sqlite
 * This provides a no-op implementation for web builds
 */

import { DocumentChunk, DocumentIndex } from "./types";

export class DocumentStore {
  private static instance: DocumentStore;

  private constructor() {}

  static getInstance(): DocumentStore {
    if (!DocumentStore.instance) {
      DocumentStore.instance = new DocumentStore();
    }
    return DocumentStore.instance;
  }

  async initialize(): Promise<void> {
    console.log("📦 DocumentStore: SQLite not available on web");
  }

  async addDocument(
    id: string,
    title: string,
    fileName: string,
    chunks: DocumentChunk[],
  ): Promise<void> {
    console.log("DocumentStore.addDocument is not supported on web");
  }

  async getChunks(documentId: string): Promise<DocumentChunk[]> {
    return [];
  }

  async getAllDocuments(): Promise<DocumentIndex[]> {
    return [];
  }

  async removeDocument(documentId: string): Promise<void> {
    console.log("DocumentStore.removeDocument is not supported on web");
  }

  async clearAll(): Promise<void> {
    console.log("DocumentStore.clearAll is not supported on web");
  }

  async getDocumentCount(): Promise<number> {
    return 0;
  }

  async searchChunks(query: string, limit?: number): Promise<DocumentChunk[]> {
    return [];
  }
}
