import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../iam/entities/user.entity';
import { LLMModel, MessageRole } from './entities/llm-conversation.entity';
import { LLMService } from './services/llm.service';

export interface ContractRiskAnalysis {
  riskScore: number;
  keyRisks: string[];
  missingClauses: string[];
  complianceGaps: string[];
  summary: string;
  modelVersion: string;
}

@Injectable()
export class AiMlService {
  constructor(
    private readonly llmService: LLMService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async analyzeContract(input: {
    contractId?: string;
    contractText?: string;
    contractType?: string;
    contractValue?: number;
    documentId?: string;
    organizationId?: string;
    userId?: string;
  }): Promise<ContractRiskAnalysis> {
    const organizationId = input.organizationId;
    if (!organizationId) {
      throw new BadRequestException('organizationId is required for contract analysis');
    }

    let text = input.contractText?.trim();
    if (!text && input.documentId) {
      throw new BadRequestException(
        'Contract text must be extracted before analysis; pass the OCR text with the document id.',
      );
    }
    if (!text) {
      throw new BadRequestException('Contract text is required for analysis');
    }

    const userId =
      input.userId ??
      (await this.userRepository.findOne({
        where: { organization_id: organizationId },
        select: ['id'],
      }))?.id;
    if (!userId) {
      throw new BadRequestException(
        'A user in the organization is required to record the AI analysis conversation.',
      );
    }

    const request = await this.llmService.chatCompletion({
      organization_id: organizationId,
      user_id: userId,
      model: LLMModel.GPT_4O_MINI,
      temperature: 0.1,
      max_tokens: 1800,
      messages: [
        {
          role: MessageRole.SYSTEM,
          content:
            'You analyze procurement contracts. Return only valid JSON with riskScore (0-100), keyRisks (string array), missingClauses (string array), complianceGaps (string array), and summary (string). Use evidence from the supplied contract and never invent terms.',
        },
        {
          role: MessageRole.USER,
          content: JSON.stringify({
            contract_id: input.contractId ?? input.documentId,
            contract_type: input.contractType,
            contract_value: input.contractValue,
            contract_text: text.slice(0, 16000),
          }),
        },
      ],
    });

    const raw = request.message?.content?.trim();
    if (!raw) throw new BadRequestException('AI provider returned an empty analysis');
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    let result: Partial<ContractRiskAnalysis>;
    try {
      result = JSON.parse(cleaned);
    } catch {
      throw new BadRequestException('AI provider returned invalid contract analysis JSON');
    }

    const score = Number(result.riskScore);
    return {
      riskScore: Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0,
      keyRisks: Array.isArray(result.keyRisks) ? result.keyRisks.map(String) : [],
      missingClauses: Array.isArray(result.missingClauses)
        ? result.missingClauses.map(String)
        : [],
      complianceGaps: Array.isArray(result.complianceGaps)
        ? result.complianceGaps.map(String)
        : [],
      summary: typeof result.summary === 'string' ? result.summary : '',
      modelVersion: LLMModel.GPT_4O_MINI,
    };
  }

  async analyzeContractDocument(input: {
    text: string;
    contractType?: string;
    organizationId: string;
    userId?: string;
    documentId?: string;
  }): Promise<ContractRiskAnalysis> {
    return this.analyzeContract({
      contractText: input.text,
      contractType: input.contractType,
      organizationId: input.organizationId,
      userId: input.userId,
      documentId: input.documentId,
    });
  }
}
