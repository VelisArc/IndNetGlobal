import { Injectable, Logger } from '@nestjs/common';

export type AiClassificationLabel = 'spam' | 'ham' | 'lead' | 'support' | 'complaint' | 'inquiry' | 'fraud' | 'safe';
export type AiClassificationModel = 'rule' | 'ml' | 'llm';

export interface ClassificationResult {
  label: AiClassificationLabel;
  confidence: number;
  model: AiClassificationModel;
  features?: Record<string, any>;
  reason?: string;
}

@Injectable()
export class AiClassificationService {
  private readonly logger = new Logger(AiClassificationService.name);

  private readonly spamSignals = [
    /win.*(prize|cash|money)/i,
    /(urgent|immediately|act now)/i,
    /(bitcoin|crypto|wire transfer)/i,
    /(lottery|inheritance|prince)/i,
    /click here.*(claim|win)/i,
  ];

  private readonly leadSignals = [
    /(quote|quotation|price|pricing|cost)/i,
    /(bulk|wholesale|quantity|MOQ)/i,
    /(supplier|vendor|manufacturer)/i,
    /(RFQ|request for quotation)/i,
    /(catalog|product list)/i,
  ];

  private readonly supportSignals = [
    /(not working|broken|issue|problem|error)/i,
    /(help|support|assistance|refund|return)/i,
    /(bug|defect|malfunction)/i,
  ];

  private readonly complaintSignals = [
    /(complaint|dissatisfied|unhappy|poor|terrible)/i,
    /(refund|money back|compensation)/i,
    /(late|delayed|undelivered)/i,
  ];

  async classify(
    organizationId: string,
    sourceType: string,
    sourceId: string,
    text: string,
  ): Promise<ClassificationResult> {
    const lowered = (text || '').toLowerCase();

    const fraudScore = this.signalScore(lowered, [
      /(stolen|fraud|fake|counterfeit|scam)/i,
      /(money laundering|illegal|unauthorized)/i,
    ]);
    if (fraudScore > 0.5) {
      return { label: 'fraud', confidence: 0.9, model: 'rule', reason: 'Fraud signals detected' };
    }

    const spamScore = this.signalScore(lowered, this.spamSignals);
    if (spamScore > 0.6) {
      return { label: 'spam', confidence: Math.min(0.95, spamScore), model: 'rule', reason: 'Spam signals detected' };
    }

    const complaintScore = this.signalScore(lowered, this.complaintSignals);
    if (complaintScore > 0.5) {
      return { label: 'complaint', confidence: Math.min(0.9, complaintScore), model: 'rule', reason: 'Complaint signals detected' };
    }

    const supportScore = this.signalScore(lowered, this.supportSignals);
    if (supportScore > 0.4) {
      return { label: 'support', confidence: Math.min(0.85, supportScore), model: 'rule', reason: 'Support signals detected' };
    }

    const leadScore = this.signalScore(lowered, this.leadSignals);
    if (leadScore > 0.4) {
      return { label: 'lead', confidence: Math.min(0.9, leadScore), model: 'rule', reason: 'Procurement/lead signals detected' };
    }

    return { label: 'inquiry', confidence: 0.6, model: 'rule', reason: 'General inquiry' };
  }

  async classifyDocument(
    documentId: string,
    organizationId: string,
    actorId: string | null,
  ): Promise<any> {
    throw new Error('Use the document service with text content');
  }

  private signalScore(text: string, patterns: RegExp[]): number {
    let hits = 0;
    for (const p of patterns) {
      if (p.test(text)) hits += 1;
    }
    return hits / patterns.length;
  }
}
