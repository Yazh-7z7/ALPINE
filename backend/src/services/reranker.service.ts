import { RAG_CONSTANTS } from "../config/ragConstants";

interface RankedChunk {
  content: string;
  metadata: any;
  score: number;
  distance: number;
}

export class RerankerService {
  /**
   * @param space distance metric of the Chroma collection the distances came from
   */
  rerank(
    chunks: Array<{ content: string; metadata: any; distance: number }>,
    topK: number = 3,
    space: "l2" | "cosine" | "ip" = "cosine"
  ): RankedChunk[] {
    if (chunks.length === 0) return [];

    const scored = chunks.map((chunk) => ({
      ...chunk,
      score: this.distanceToSimilarity(chunk.distance, space),
    }));

    const sorted = scored.sort((a, b) => b.score - a.score);

    const result = sorted.slice(0, topK);

    // Increased threshold to 0.3 (from 0.1) to filter out irrelevant chunks
    // Only return chunks with good relevance scores
    const minAcceptableScore = 0.3;
    const filtered = result.filter(
      (chunk) => chunk.score >= minAcceptableScore
    );

    // Don't force low-quality chunks - return empty if none are relevant
    return filtered;
  }

  /**
   * Convert a Chroma distance to a cosine-like similarity in [-1, 1].
   * cosine: d = 1 - cos.  ip: d = 1 - dot (= cos for unit vectors).
   * l2: Chroma returns squared L2; for unit vectors d = 2 - 2cos.
   */
  private distanceToSimilarity(distance: number, space: "l2" | "cosine" | "ip"): number {
    if (space === "l2") return 1 - distance / 2;
    return 1 - distance;
  }

  computeCosineSimilarity(queryEmbed: number[], chunkEmbed: number[]): number {
    let dotProduct = 0;
    let queryMag = 0;
    let chunkMag = 0;

    for (let i = 0; i < queryEmbed.length; i++) {
      dotProduct += queryEmbed[i] * chunkEmbed[i];
      queryMag += queryEmbed[i] * queryEmbed[i];
      chunkMag += chunkEmbed[i] * chunkEmbed[i];
    }

    const magnitude = Math.sqrt(queryMag) * Math.sqrt(chunkMag);
    return magnitude > 0 ? dotProduct / magnitude : 0;
  }
}

export const rerankerService = new RerankerService();
