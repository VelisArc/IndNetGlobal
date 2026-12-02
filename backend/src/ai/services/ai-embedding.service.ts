import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class AiEmbeddingService {
  private readonly logger = new Logger(AiEmbeddingService.name);
  private readonly dimension = Number(process.env.AI_EMBEDDING_DIMENSION || 1536);

  async embed(text: string): Promise<number[]> {
    const apiKey = process.env.AI_EMBEDDING_API_KEY || process.env.OPENAI_API_KEY;
    const baseUrl = process.env.AI_EMBEDDING_BASE_URL || 'https://api.openai.com/v1';
    const model = process.env.AI_EMBEDDING_MODEL || 'text-embedding-3-small';

    if (!apiKey) {
      return this.deterministicEmbedding(text, this.dimension);
    }

    try {
      const response = await fetch(`${baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          input: text.slice(0, 8000),
          encoding_format: 'float',
        }),
      });

      if (!response.ok) {
        const textError = await response.text().catch(() => '');
        this.logger.warn(`Embedding API returned ${response.status}: ${textError}`);
        return this.deterministicEmbedding(text, this.dimension);
      }

      const data = await response.json();
      const vector = data.data?.[0]?.embedding;
      if (Array.isArray(vector)) return vector as number[];
      return this.deterministicEmbedding(text, this.dimension);
    } catch (error: any) {
      this.logger.warn(`Embedding request failed: ${error?.message || error}`);
      return this.deterministicEmbedding(text, this.dimension);
    }
  }

  async similarity(a: number[], b: number[]): Promise<number> {
    if (!a.length || !b.length || a.length !== b.length) return 0;
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < a.length; i += 1) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    const denom = Math.sqrt(na) * Math.sqrt(nb);
    return denom === 0 ? 0 : dot / denom;
  }

  private deterministicEmbedding(text: string, dimension: number): number[] {
    const vector: number[] = new Array(dimension).fill(0);
    const lowered = text.toLowerCase();
    for (let i = 0; i < lowered.length; i += 1) {
      const code = lowered.charCodeAt(i);
      const idx = (code * 31 + i) % dimension;
      vector[idx] += 1;
    }
    const norm = Math.sqrt(vector.reduce((s, v) => s + v * v, 0)) || 1;
    return vector.map((v) => v / norm);
  }
}
