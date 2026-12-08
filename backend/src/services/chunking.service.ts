import { v4 as uuidv4 } from "uuid";
import { Chunk, ChunkMetadata } from "../types";
import { RAG_CONSTANTS } from "../config/ragConstants";
import { languageService } from "./language.service";
import { countTokens, splitRecursively } from "../utils/tokenCounter";

export class ChunkingService {
  async createChunks(
    text: string,
    fileName: string,
    fileId: string,
    pageNumber: number,
    userId?: string
  ): Promise<Chunk[]> {
    const languageDetection = languageService.detectLanguage(text);

    // Reserve room for the overlap prefix so final chunks stay within CHUNK_TOK
    const textChunks = splitRecursively(
      text,
      RAG_CONSTANTS.CHUNK_TOK - RAG_CONSTANTS.OVERLAP_TOK
    );

    const chunks: Chunk[] = [];

    for (let i = 0; i < textChunks.length; i++) {
      const content = textChunks[i].trim();

      if (content.length === 0) continue;

      // Overlap: trailing words of the previous chunk, capped by tokens (not
      // words) since Indic scripts use many more tokens per word than English
      let overlapContent = '';
      if (i > 0) {
        const words = textChunks[i - 1].trim().split(/\s+/);
        let overlapWords = words.slice(-Math.floor(RAG_CONSTANTS.OVERLAP_TOK / 2));
        while (
          overlapWords.length > 0 &&
          countTokens(overlapWords.join(' ')) > RAG_CONSTANTS.OVERLAP_TOK
        ) {
          overlapWords = overlapWords.slice(1);
        }
        overlapContent = overlapWords.join(' ');
      }

      const finalContent = overlapContent ? `${overlapContent} ${content}` : content;

      const metadata: ChunkMetadata = {
        fileName,
        fileId,
        page: pageNumber,
        chunkIndex: i,
        timestamp: new Date().toISOString(),
        userId,
        language: languageDetection.languageCode,
        languageConfidence: languageDetection.confidence,
      };

      chunks.push({
        id: uuidv4(),
        content: finalContent,
        metadata,
      });
    }

    // No size filter: chunks are bounded above, and dropping one would silently
    // remove that text from the index
    return chunks;
  }
}

export const chunkingService = new ChunkingService();
