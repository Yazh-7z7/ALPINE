import { encoding_for_model } from 'tiktoken';

let encoder: ReturnType<typeof encoding_for_model> | null = null;

function getEncoder() {
    if (!encoder) {
        encoder = encoding_for_model('gpt-4');
    }
    return encoder;
}

export function countTokens(text: string): number {
    const enc = getEncoder();
    const tokens = enc.encode(text);
    return tokens.length;
}

export function truncateToTokens(text: string, maxTokens: number): string {
    const enc = getEncoder();
    const tokens = enc.encode(text);

    if (tokens.length <= maxTokens) {
        return text;
    }

    const truncated = tokens.slice(0, maxTokens);
    return new TextDecoder().decode(enc.decode(truncated));
}

export function splitByParagraphs(text: string): string[] {
    return text.split(/\n\n+/).filter(p => p.trim().length > 0);
}

export function splitRecursively(text: string, maxTokens: number): string[] {
    const tokenCount = countTokens(text);

    if (tokenCount <= maxTokens) {
        return [text];
    }

    const paragraphs = splitByParagraphs(text);

    if (paragraphs.length > 1) {
        const chunks: string[] = [];
        let currentChunk = '';

        for (const para of paragraphs) {
            const testChunk = currentChunk ? `${currentChunk}\n\n${para}` : para;

            if (countTokens(testChunk) <= maxTokens) {
                currentChunk = testChunk;
            } else {
                if (currentChunk) {
                    chunks.push(currentChunk);
                }

                if (countTokens(para) > maxTokens) {
                    chunks.push(...splitRecursively(para, maxTokens));
                    // Already emitted above; don't carry it into the next chunk
                    currentChunk = '';
                } else {
                    currentChunk = para;
                }
            }
        }

        if (currentChunk) {
            chunks.push(currentChunk);
        }

        return chunks;
    }

    // Split near the middle, preferring a sentence end, then whitespace, so
    // words (and Indic combining marks) aren't cut in half
    const mid = findSplitPoint(text);
    const left = text.substring(0, mid);
    const right = text.substring(mid);

    return [
        ...splitRecursively(left, maxTokens),
        ...splitRecursively(right, maxTokens)
    ];
}

function findSplitPoint(text: string): number {
    const mid = Math.floor(text.length / 2);
    const window = Math.floor(text.length / 4);
    const lo = mid - window;
    const hi = mid + window;

    let best = -1;
    // Sentence terminators incl. Devanagari danda (।) and double danda (॥)
    const sentenceEnd = /[.!?।॥]\s+/g;
    let m: RegExpExecArray | null;
    while ((m = sentenceEnd.exec(text)) !== null) {
        const pos = m.index + m[0].length;
        if (pos < lo) continue;
        if (pos > hi) break;
        if (best === -1 || Math.abs(pos - mid) < Math.abs(best - mid)) best = pos;
    }
    if (best > 0 && best < text.length) return best;

    for (let d = 0; d <= window; d++) {
        if (/\s/.test(text[mid + d] ?? '')) return mid + d + 1;
        if (/\s/.test(text[mid - d] ?? '')) return mid - d + 1;
    }

    // No whitespace at all: avoid splitting a UTF-16 surrogate pair
    const code = text.charCodeAt(mid);
    return code >= 0xdc00 && code <= 0xdfff ? mid + 1 : mid;
}
