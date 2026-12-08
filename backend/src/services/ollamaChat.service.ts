import axios from "axios";
import { SUPPORTED_LANGUAGES, LanguageCode } from "../config/constants";
import { ChatMessage, SourceCitation } from "../types";
import { RAG_CONSTANTS } from "../config/ragConstants";
import { countTokens } from "../utils/tokenCounter";
import env from "../config/env";

/** Callbacks for token streaming from generateWithMaxOutput */
export interface GenerationStreamHandlers {
  /** Full reasoning text so far (DeepSeek-R1 <think> section) */
  onThinking?: (thinkingSoFar: string) => void;
  /** Newly generated answer text since the last call */
  onText?: (delta: string) => void;
  /** Aborts the Ollama request, e.g. when the HTTP client disconnects */
  signal?: AbortSignal;
}

export class OllamaChatService {
  private baseUrl: string;
  private model: string;

  constructor() {
    this.baseUrl = env.OLLAMA_URL;
    this.model = env.OLLAMA_CHAT_MODEL;
  }

  async checkConnection(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 5001,
      });

      const models = response.data.models || [];
      return models.some(
        (m: any) => m.name === this.model || m.name.startsWith("deepseek-r1"),
      );
    } catch (error) {
      return false;
    }
  }

  async classifyQuery(
    query: string,
    hasDocuments: boolean,
    chatHistory: ChatMessage[],
  ): Promise<{
    type: "GREETING" | "SIMPLE" | "RAG";
    reason: string;
    estimatedOutputTokens: number;
  }> {
    const queryTokens = countTokens(query);
    const trimmed = query.trim().toLowerCase();

    // Quick rejection of gibberish/non-educational queries
    if (this.isGibberish(trimmed)) {
      return {
        type: "SIMPLE",
        reason: "Invalid or gibberish query",
        estimatedOutputTokens: 50,
      };
    }

    if (queryTokens < RAG_CONSTANTS.ROUTER_THRESHOLDS.MIN_TOKENS_FOR_RAG) {
      if (RAG_CONSTANTS.GREETINGS.some((g) => trimmed.startsWith(g))) {
        return {
          type: "GREETING",
          reason: "Short greeting",
          estimatedOutputTokens: 30,
        };
      }
      if (RAG_CONSTANTS.POLITE.some((p) => trimmed.startsWith(p))) {
        return {
          type: "GREETING",
          reason: "Polite phrase",
          estimatedOutputTokens: 30,
        };
      }
    }

    const recentContext = chatHistory
      .slice(-3)
      .map((m) => `${m.role}: ${m.content.substring(0, 100)}`)
      .join("\n");

    const prompt = `You are a query classifier for an educational AI assistant.

TASK: Classify this user query and determine appropriate response length.

USER QUERY: "${query}"

CONTEXT:
- Documents available: ${hasDocuments ? "YES" : "NO"}
${recentContext ? `- Recent conversation:\n${recentContext}\n` : ""}

CLASSIFICATION RULES:

1. GREETING - Simple social interactions (30-50 tokens needed)
   - Examples: "hi", "hello", "thanks", "bye", "thank you"
   - Response: Brief acknowledgment

2. SIMPLE - Non-document queries or invalid content (50-150 tokens needed)
   - Examples: "help me", "how to use", "what can you do"
   - Invalid queries: gibberish, random characters, non-educational
   - Response: Brief help message or rejection

3. RAG - Educational questions requiring document knowledge (1000-15000 tokens)
   - ALWAYS classify as RAG if:
     * Query asks to explain/describe/analyze educational concepts
     * Query contains subject matter (math, science, history, etc.)
     * Query requests detailed information or examples
     * Query is about learning/understanding a topic
   - Token allocation based on complexity:
     * Simple definition/concept: 1000-2000 tokens
     * Moderate explanation with examples: 3000-5000 tokens  
     * Detailed analysis/multiple concepts: 8000-12000 tokens
     * Comprehensive deep-dive: 15000+ tokens

IMPORTANT:
- Educational queries should ALWAYS be RAG type, never SIMPLE
- If query mentions "explain", "understand", "learn", "study" → RAG
- If query contains academic/educational content → RAG
- Only mark as SIMPLE if truly non-educational or invalid

OUTPUT FORMAT (JSON only, no other text):
{"type": "GREETING|SIMPLE|RAG", "reason": "brief explanation", "outputTokens": number}`;

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: this.model,
          prompt,
          stream: false,
          options: {
            temperature: RAG_CONSTANTS.TEMP_ROUTER,
            num_predict: 150,
          },
        },
        { timeout: 15001 },
      );

      const rawResponse = response.data.response || "";
      const jsonMatch = rawResponse.match(/\{[\s\S]*?\}/);

      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          const validTypes = ["GREETING", "SIMPLE", "RAG"];
          const type = validTypes.includes(parsed.type?.toUpperCase())
            ? parsed.type.toUpperCase()
            : "RAG";

          // Use AI's estimated output tokens, with fallback based on query length
          const estimatedTokens =
            parsed.outputTokens || this.estimateOutputTokens(queryTokens, type);

          return {
            type: type as "GREETING" | "SIMPLE" | "RAG",
            reason: parsed.reason || "AI classified",
            estimatedOutputTokens: estimatedTokens,
          };
        } catch (parseError) {}
      }

      return {
        type: "RAG",
        reason: "Default to document search",
        estimatedOutputTokens: this.estimateOutputTokens(queryTokens, "RAG"),
      };
    } catch (error: any) {
      return this.fallbackClassify(query);
    }
  }

  /**
   * Estimate output tokens based on query complexity
   */
  estimateOutputTokens(queryTokens: number, type: string): number {
    if (type === "GREETING") return 30;
    if (type === "SIMPLE") return 100;

    // For RAG queries, scale based on query complexity
    if (queryTokens < 10) return 1000; // Simple: "What is X?"
    if (queryTokens < 25) return 3000; // Medium: "Explain X in detail"
    if (queryTokens < 50) return 8000; // Complex: "Explain X, Y, and Z..."
    return 15000; // Very complex: Long detailed questions
  }

  private fallbackClassify(query: string): {
    type: "GREETING" | "SIMPLE" | "RAG";
    reason: string;
    estimatedOutputTokens: number;
  } {
    const trimmed = query.trim().toLowerCase();
    const queryTokens = countTokens(query);

    for (const g of RAG_CONSTANTS.GREETINGS) {
      if (
        trimmed === g ||
        trimmed.startsWith(g + " ") ||
        trimmed.startsWith(g + "!")
      ) {
        return {
          type: "GREETING",
          reason: "Fallback: greeting",
          estimatedOutputTokens: 30,
        };
      }
    }

    const simplePatterns = [/^who are you/i, /^what can you do/i, /^help$/i];
    if (simplePatterns.some((p) => p.test(trimmed))) {
      return {
        type: "SIMPLE",
        reason: "Fallback: simple",
        estimatedOutputTokens: 100,
      };
    }

    // Default to RAG for any educational-sounding query
    return {
      type: "RAG",
      reason: "Fallback: Treat as educational query",
      estimatedOutputTokens: this.estimateOutputTokens(queryTokens, "RAG"),
    };
  }

  async generateEducationalAnswer(
    documentContext: string,
    chatHistory: ChatMessage[],
    question: string,
    language: LanguageCode,
    sources: SourceCitation[],
  ): Promise<{ answer: string; reasoning?: string; thinking?: string }> {
    const languageName = SUPPORTED_LANGUAGES[language];
    const hasDocuments = documentContext && documentContext.trim().length > 0;

    const recentHistory = chatHistory.slice(-RAG_CONSTANTS.HISTORY_TURNS);
    const chatContextString =
      recentHistory.length > 0
        ? recentHistory
            .map(
              (msg) =>
                `${msg.role === "user" ? "Student" : "MasterJi"}: ${
                  msg.content
                }`,
            )
            .join("\n")
        : "";

    const sourcesString =
      sources.length > 0
        ? sources
            .map(
              (s, idx) =>
                `[Source ${idx + 1}: "${s.pdfName}", Page ${s.pageNo}]`,
            )
            .join("\n")
        : "";

    const prompt = hasDocuments
      ? `You are MasterJi, an expert educational AI assistant.

I have already extracted and provided relevant information from the user's uploaded documents below. This context contains the actual content from their files (PDFs, DOCX, images, etc.).

EXTRACTED DOCUMENT CONTENT:
${documentContext}

DOCUMENT SOURCES (already extracted and available):
${sourcesString}

CONVERSATION HISTORY:
${chatContextString}

STUDENT'S QUESTION: ${question}

CRITICAL INSTRUCTIONS:
1. The context above IS the actual content from the user's documents - you have full access to it
2. Answer the question using ONLY the information provided in the context above
3. Never say "I cannot access documents" - the documents are already processed and extracted above
4. Be thorough, educational, and helpful
5. Use simple, clear language appropriate for students
6. When referencing information, cite sources as [Source X]
7. Respond in ${languageName}
8. If the context doesn't contain relevant information, say "The uploaded documents don't contain information about [topic]"

YOUR ANSWER (in ${languageName}):`
      : `You are MasterJi, an educational AI.

No relevant documents found.

HISTORY:
${chatContextString}

QUESTION: ${question}

Respond in ${languageName} briefly.`;

    const promptTokens = countTokens(prompt);

    // DeepSeek R1 recommended settings for descriptive reasoning
    // num_predict: 8192-16384 for long Chain of Thought explanations
    // num_ctx: 32768 to hold both input and output
    const numPredict = 8192; // Allow for detailed reasoning and explanations
    const numCtx = RAG_CONSTANTS.LLM_CTX; // 32768

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: this.model,
          prompt,
          stream: false,
          options: {
            temperature: RAG_CONSTANTS.TEMP_RAG,
            num_predict: numPredict,
            num_ctx: numCtx,
            top_p: 0.95,
          },
        },
        { timeout: 120000 },
      );

      if (!response.data.response) {
        throw new Error("No response from Ollama");
      }

      const fullResponse = response.data.response.trim();
      const { answer, thinking } = this.parseDeepSeekResponse(fullResponse);

      return { answer, reasoning: thinking, thinking };
    } catch (error: any) {
      if (error.code === "ECONNREFUSED") {
        throw new Error("Ollama is not running. Please start Ollama service.");
      }
      if (error.code === "ETIMEDOUT") {
        throw new Error("Ollama request timed out.");
      }
      throw new Error(`Ollama chat failed: ${error.message}`);
    }
  }

  async handleSimpleQuery(
    query: string,
    language: LanguageCode,
    chatHistory: ChatMessage[],
  ): Promise<string> {
    const trimmed = query.trim().toLowerCase();

    // Only reject truly invalid queries (not educational ones)
    if (this.isGibberish(trimmed)) {
      return "I'm here to help with educational questions. Please ask about a specific topic or subject you'd like to learn about.";
    }

    // Check if it's an educational query that was misclassified
    const educationalIndicators = [
      "explain",
      "what",
      "how",
      "why",
      "when",
      "where",
      "define",
      "describe",
      "analyze",
      "solve",
      "calculate",
      "understand",
      "learn",
      "study",
      "concept",
      "theory",
      "formula",
      "equation",
      "process",
      "principle",
    ];

    if (educationalIndicators.some((word) => trimmed.includes(word))) {
      return "That's a great educational question! However, I need access to relevant documents to provide a detailed answer. Please make sure you've uploaded study materials related to this topic.";
    }

    const quickResponses: Record<string, string> = {
      hi: "Hello! Upload documents and ask me questions!",
      hello: "Hi! I'm ready to help with your documents.",
      thanks: "You're welcome!",
      "thank you": "Happy to help!",
      bye: "Goodbye! Come back anytime you need help with your studies.",
    };

    if (quickResponses[trimmed]) {
      return quickResponses[trimmed];
    }

    const languageName = SUPPORTED_LANGUAGES[language];
    const chatContext = chatHistory
      .slice(-3)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
      .join("\n");

    const prompt = `Brief response (1-2 sentences).
${chatContext ? `Context:\n${chatContext}\n\n` : ""}User: ${query}

Response in ${languageName}:`;

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: this.model,
          prompt,
          stream: false,
          options: {
            temperature: 0.7,
            num_predict: 150,
          },
        },
        { timeout: 15001 },
      );

      const { answer } = this.parseDeepSeekResponse(
        response.data.response || "",
      );
      return answer;
    } catch (error) {
      return "Hello! I'm here to help with your documents.";
    }
  }

  async generateWithMaxOutput(
    prompt: string,
    maxOutputTokens: number,
    stream?: GenerationStreamHandlers,
    /**
     * Ollama structured output: "json" or a JSON Schema object. Decoding is
     * constrained so the reply is always valid JSON (and the model skips its
     * <think> phase, which also makes it much faster). Not used when streaming.
     */
    format?: "json" | Record<string, unknown>,
  ): Promise<{ answer: string; thinking?: string }> {
    const promptTokens = countTokens(prompt);

    const calculatedMaxTokens =
      RAG_CONSTANTS.LLM_CTX - promptTokens - RAG_CONSTANTS.SAFETY_MARGIN;

    // Ensure num_predict is always positive and at least 50 tokens
    const numPredict = Math.max(
      50,
      Math.min(maxOutputTokens, calculatedMaxTokens),
    );

    console.log(
      `🚀 Ollama Request: num_predict=${numPredict}, prompt_tokens=${promptTokens}, max_requested=${maxOutputTokens}, calculated_max=${calculatedMaxTokens}`,
    );

    if (stream) {
      return this.generateStreaming(prompt, numPredict, stream);
    }

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: this.model,
          prompt,
          stream: false,
          ...(format ? { format } : {}),
          options: {
            temperature: RAG_CONSTANTS.TEMP_RAG,
            num_predict: numPredict,
            top_p: 0.95,
          },
        },
        { timeout: 600000 },
      );

      if (!response.data) {
        console.error("❌ Ollama returned no data", {
          status: response.status,
          statusText: response.statusText,
        });
        throw new Error("No data from Ollama");
      }

      // DeepSeek R1 may return content in 'thinking' field instead of 'response'
      // when the reasoning takes up all the tokens
      const responseText = response.data.response?.trim() || "";
      const thinkingText = response.data.thinking?.trim() || "";

      if (!responseText && !thinkingText) {
        console.error(
          "❌ Ollama response missing both 'response' and 'thinking' fields",
          {
            data: response.data,
          },
        );
        throw new Error(
          "No content from Ollama - both response and thinking fields are empty",
        );
      }

      // If response is empty but we have thinking, use the thinking content
      const fullResponse = responseText || thinkingText;
      const { answer, thinking } = this.parseDeepSeekResponse(fullResponse);

      console.log(
        `✅ Ollama Response: generated ${countTokens(answer)} tokens`,
      );

      return { answer, thinking };
    } catch (error: any) {
      console.error("❌ Ollama generateWithMaxOutput error:", {
        message: error.message,
        code: error.code,
        response: error.response?.data,
        status: error.response?.status,
      });

      if (error.code === "ECONNREFUSED") {
        throw new Error("Ollama is not running. Please start Ollama service.");
      }
      if (error.code === "ETIMEDOUT") {
        throw new Error("Ollama request timed out.");
      }
      throw new Error(`Ollama generation failed: ${error.message}`);
    }
  }

  /**
   * Streaming variant of generateWithMaxOutput. Ollama sends NDJSON lines; the
   * reasoning arrives either inline as <think>...</think> in `response` or in
   * a separate `thinking` field, depending on the Ollama version.
   */
  private async generateStreaming(
    prompt: string,
    numPredict: number,
    handlers: GenerationStreamHandlers,
  ): Promise<{ answer: string; thinking?: string }> {
    let raw = ""; // accumulated `response` field
    let thinkingField = ""; // accumulated `thinking` field
    let emittedAnswerLength = 0;
    let lastThinking = "";
    let lastThinkingAt = 0;

    // Split the inline <think> block from the answer as tokens arrive
    const split = (): { thinking: string; answer: string; pending: boolean } => {
      const text = raw.replace(/^\s+/, "");
      if (text.startsWith("<think>")) {
        const end = text.indexOf("</think>");
        if (end === -1) {
          return { thinking: text.slice(7), answer: "", pending: false };
        }
        return {
          thinking: text.slice(7, end),
          answer: text.slice(end + 8).replace(/^\s+/, ""),
          pending: false,
        };
      }
      // Could still become "<think>" once more characters arrive
      if (text.length < 7 && "<think>".startsWith(text)) {
        return { thinking: "", answer: "", pending: true };
      }
      return { thinking: "", answer: text, pending: false };
    };

    // Reasoning is sent as the full text so far, so throttle it (~10/s) to
    // avoid resending a growing string on every token
    const emit = (force = false) => {
      const { thinking, answer, pending } = split();
      if (pending) return;
      const fullThinking = (thinkingField + thinking).trim();
      const now = Date.now();
      if (
        fullThinking &&
        fullThinking !== lastThinking &&
        (force || answer.length > 0 || now - lastThinkingAt >= 100)
      ) {
        lastThinking = fullThinking;
        lastThinkingAt = now;
        handlers.onThinking?.(fullThinking);
      }
      if (answer.length > emittedAnswerLength) {
        handlers.onText?.(answer.slice(emittedAnswerLength));
        emittedAnswerLength = answer.length;
      }
    };

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: this.model,
          prompt,
          stream: true,
          options: {
            temperature: RAG_CONSTANTS.TEMP_RAG,
            num_predict: numPredict,
            top_p: 0.95,
          },
        },
        { timeout: 600000, responseType: "stream", signal: handlers.signal },
      );

      let buffer = "";
      for await (const chunk of response.data as AsyncIterable<Buffer>) {
        buffer += chunk.toString("utf8");
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const data = JSON.parse(line);
          if (data.error) throw new Error(data.error);
          if (data.thinking) thinkingField += data.thinking;
          if (data.response) raw += data.response;
          emit();
        }
      }
      if (buffer.trim()) {
        const data = JSON.parse(buffer);
        if (data.error) throw new Error(data.error);
        if (data.thinking) thinkingField += data.thinking;
        if (data.response) raw += data.response;
      }
      emit(true);

      const final = split();
      let thinking: string | undefined =
        [thinkingField.trim(), final.thinking.trim()].filter(Boolean).join("\n") ||
        undefined;
      let answer = final.pending ? raw.trim() : final.answer.trim();

      // Ran out of tokens while still reasoning: use the reasoning as the
      // answer so the user still gets something (as the non-stream path does)
      if (!answer && thinking) {
        answer = thinking;
        thinking = undefined;
      }
      if (!answer) {
        throw new Error(
          "No content from Ollama - both response and thinking fields are empty",
        );
      }
      if (answer.length > emittedAnswerLength) {
        // Covers the fallbacks above, which were never streamed as answer text
        handlers.onText?.(
          emittedAnswerLength === 0 ? answer : answer.slice(emittedAnswerLength),
        );
      }

      console.log(`✅ Ollama Response (streamed): ${countTokens(answer)} tokens`);
      return { answer, thinking };
    } catch (error: any) {
      if (axios.isCancel(error) || error.name === "CanceledError") {
        throw new Error("Generation cancelled: client disconnected");
      }
      if (error.code === "ECONNREFUSED") {
        throw new Error("Ollama is not running. Please start Ollama service.");
      }
      if (error.code === "ETIMEDOUT") {
        throw new Error("Ollama request timed out.");
      }
      throw new Error(`Ollama generation failed: ${error.message}`);
    }
  }

  private parseDeepSeekResponse(response: string): {
    answer: string;
    thinking?: string;
  } {
    const thinkMatch = response.match(/<think>([\s\S]*?)<\/think>/);

    if (thinkMatch) {
      const thinking = thinkMatch[1].trim();
      const answer = response.replace(/<think>[\s\S]*?<\/think>/, "").trim();
      return { answer, thinking };
    }

    return { answer: response.trim() };
  }

  async extractKeywords(query: string): Promise<string[]> {
    try {
      const prompt = `Extract keywords from: "${query}"
Return comma-separated list (3-5 words max). If none, return "NONE".

Keywords:`;

      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: this.model,
          prompt,
          stream: false,
          options: {
            temperature: 0.1,
            num_predict: 50,
          },
        },
        { timeout: 15001 },
      );

      const extractedText = response.data.response?.trim() || "NONE";

      if (extractedText === "NONE" || extractedText.toLowerCase() === "none") {
        return [];
      }

      return extractedText
        .split(",")
        .map((k: string) => k.trim().toLowerCase())
        .filter((k: string) => k.length > 0);
    } catch (error: any) {
      return [];
    }
  }

  /**
   * Check if query is obvious gibberish (keyboard mashing, lone symbols).
   * Deliberately conservative: false positives silently refuse real questions.
   * Latin-only heuristics (vowels, keyboard rows) are skipped for Indic and
   * other non-Latin scripts, which are first-class input for this app.
   */
  private isGibberish(query: string): boolean {
    const trimmed = query.trim();

    // Too short (less than 2 chars)
    if (trimmed.length < 2) return true;

    // Only one repeated character (e.g., "aaaa", "!!!!")
    if (/^(.)\1+$/u.test(trimmed)) return true;

    // No letters and no digits at all (e.g., "?!?!", "...")
    if (!/[\p{L}\p{N}]/u.test(trimmed)) return true;

    // Remaining checks only make sense for Latin-script text
    if (/[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(trimmed)) return false;

    // Several long consonant clusters (e.g., "sdfghjkl qwrtzxcv bnmlkjh")
    const consonantClusters = trimmed.match(/[bcdfghjklmnpqrstvwxz]{6,}/gi);
    if (consonantClusters && consonantClusters.length > 2) return true;

    // A single short "word" with no vowels at all (e.g., "xkcdq"), but keep
    // acronyms/units like "pH", "html", "DNA"
    if (/^[a-z]{5,10}$/i.test(trimmed) && !/[aeiouy]/i.test(trimmed)) {
      return true;
    }

    // Mashing along one keyboard row
    const keyboardRows = [/^[qwerty]{5,}$/i, /^[asdfgh]{5,}$/i, /^[zxcvbn]{5,}$/i];
    return keyboardRows.some((pattern) => pattern.test(trimmed));
  }
}

export const ollamaChatService = new OllamaChatService();
