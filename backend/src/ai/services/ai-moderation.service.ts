import { Injectable, Logger } from '@nestjs/common';

export interface ModerationResult {
  blocked: boolean;
  score: number;
  categories: string[];
  reason?: string;
}

@Injectable()
export class AiModerationService {
  private readonly logger = new Logger(AiModerationService.name);

  private readonly blockedCategories = [
    { name: 'hate_speech', patterns: [/(slur|hate|supremacist|nazi)/i] },
    { name: 'violence', patterns: [/(kill|murder|bomb|attack|threaten)/i] },
    { name: 'self_harm', patterns: [/(suicide|self.?harm|hurt myself)/i] },
    { name: 'sexual_content', patterns: [/(explicit|porn|nudity)/i] },
    { name: 'pii', patterns: [/\b\d{3}-\d{2}-\d{4}\b/, /\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}\b/] },
    { name: 'credentials', patterns: [/(password|api[_\-]?key|secret|token)\s*[:=]\s*\S+/i] },
  ];

  async scan(text: string): Promise<ModerationResult> {
    const lowered = (text || '').toLowerCase();
    const categories: string[] = [];
    let score = 0;

    for (const cat of this.blockedCategories) {
      for (const p of cat.patterns) {
        if (p.test(lowered)) {
          categories.push(cat.name);
          score += 0.25;
          break;
        }
      }
    }

    score = Math.min(1, score);
    const blocked = score >= 0.5 || categories.includes('credentials') || categories.includes('pii');

    return {
      blocked,
      score,
      categories,
      reason: blocked ? `Moderation flagged: ${categories.join(', ') || 'policy'}` : undefined,
    };
  }
}
