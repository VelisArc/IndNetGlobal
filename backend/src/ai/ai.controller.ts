import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { AiService } from './ai.service';
import { AiDocumentService } from './services/ai-document.service';
import { AiClassificationService } from './services/ai-classification.service';
import { parseBoundedInt, parsePagination } from '../utils/validation.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/ai')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly documentService: AiDocumentService,
    private readonly classificationService: AiClassificationService,
  ) {}

  @Post('chat')
  @Roles(...WRITE_ROLES)
  async chat(
    @Req() req: any,
    @Body()
    body: {
      message: string;
      conversation_id?: string;
      use_rag?: boolean;
      top_k?: number;
      temperature?: number;
      stream?: boolean;
      metadata?: Record<string, any>;
    },
  ) {
    return this.aiService.chat(req.user, {
      message: body.message,
      conversationId: body.conversation_id,
      useRag: body.use_rag ?? true,
      topK: body.top_k ?? undefined,
      temperature: body.temperature ?? undefined,
      stream: body.stream ?? false,
      metadata: body.metadata,
    });
  }

  @Get('conversations')
  @Roles(...READ_ROLES)
  listConversations(
    @Req() req: any,
    @Query('limit') limit?: string,
  ) {
    return this.aiService.listConversations(
      req.user.organization_id,
      req.user.id,
      limit ? Number(limit) : 20,
    );
  }

  @Get('conversations/:id')
  @Roles(...READ_ROLES)
  getConversation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aiService.getConversation(req.user.organization_id, id, req.user.id);
  }

  @Delete('conversations/:id')
  @Roles(...WRITE_ROLES)
  deleteConversation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aiService.deleteConversation(req.user.organization_id, id);
  }

  @Post('classify')
  @Roles(...WRITE_ROLES)
  async classify(
    @Req() req: any,
    @Body()
    body: {
      source_type: string;
      source_id: string;
      text: string;
    },
  ) {
    return this.aiService.classify(
      req.user.organization_id,
      req.user.id,
      body.source_type,
      body.source_id,
      body.text,
    );
  }

  @Get('usage')
  @Roles(...READ_ROLES)
  getUsage(
    @Req() req: any,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
  ) {
    return this.aiService.getUsage(req.user.organization_id, startDate, endDate);
  }

  @Get('documents')
  @Roles(...READ_ROLES)
  listDocuments(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.documentService.listDocuments(req.user.organization_id, pagination.page, pagination.limit);
  }

  @Post('documents')
  @Roles(...WRITE_ROLES)
  async createDocument(
    @Req() req: any,
    @Body()
    body: {
      title: string;
      kind?: string;
      description?: string;
      content: string;
      is_public?: boolean;
    },
  ) {
    return this.documentService.createDocument(req.user, {
      title: body.title,
      kind: body.kind,
      description: body.description,
      content: body.content,
      is_public: body.is_public ?? false,
    });
  }

  @Post('documents/:id/classify')
  @Roles(...WRITE_ROLES)
  async classifyDocument(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.classificationService.classifyDocument(id, req.user.organization_id, req.user.id);
  }

  @Get('health')
  @Roles(...READ_ROLES)
  health() {
    const configured = !!(
      process.env.AI_LLM_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.ANTHROPIC_API_KEY
    );
    return {
      ai_enabled: configured,
      default_model: process.env.AI_DEFAULT_MODEL || 'gpt-4o-mini',
      embedding_provider: process.env.AI_EMBEDDING_PROVIDER || 'local',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('tools/query-procurement')
  @Roles(...READ_ROLES)
  toolQueryProcurement(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'query-procurement', body);
  }

  @Post('tools/query-suppliers')
  @Roles(...READ_ROLES)
  toolQuerySuppliers(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'query-suppliers', body);
  }

  @Post('tools/query-inventory')
  @Roles(...READ_ROLES)
  toolQueryInventory(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'query-inventory', body);
  }

  @Post('tools/query-analytics')
  @Roles(...READ_ROLES)
  toolQueryAnalytics(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'query-analytics', body);
  }

  @Post('tools/generate-forecast')
  @Roles(...WRITE_ROLES)
  toolGenerateForecast(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'generate-forecast', body);
  }

  @Post('tools/optimize-inventory')
  @Roles(...WRITE_ROLES)
  toolOptimizeInventory(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'optimize-inventory', body);
  }

  @Post('tools/analyze-contracts')
  @Roles(...READ_ROLES)
  toolAnalyzeContracts(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'analyze-contracts', body);
  }

  @Post('tools/assess-supplier-risk')
  @Roles(...READ_ROLES)
  toolAssessSupplierRisk(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'assess-supplier-risk', body);
  }

  @Post('tools/create-workflow')
  @Roles(...WRITE_ROLES)
  toolCreateWorkflow(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'create-workflow', body);
  }

  @Post('tools/run-sourcing-optimization')
  @Roles(...WRITE_ROLES)
  toolRunSourcingOptimization(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'run-sourcing-optimization', body);
  }

  @Post('tools/generate-esg-report')
  @Roles(...WRITE_ROLES)
  toolGenerateEsgReport(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'generate-esg-report', body);
  }

  @Post('tools/export')
  @Roles(...READ_ROLES)
  toolExport(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'export', body);
  }

  // ==================== Advanced AI Tools ====================

  @Post('tools/extract-entities')
  @Roles(...READ_ROLES)
  toolExtractEntities(@Req() req: any, @Body() body: { text: string; entity_types?: string[] }) {
    return this.aiService.extractEntities(req.user.organization_id, null, body.text, body.entity_types);
  }

  @Post('tools/analyze-sentiment')
  @Roles(...READ_ROLES)
  toolAnalyzeSentiment(@Req() req: any, @Body() body: { text: string }) {
    return this.aiService.analyzeSentiment(req.user.organization_id, body.text);
  }

  @Post('tools/identify-risks')
  @Roles(...READ_ROLES)
  toolIdentifyRisks(@Req() req: any, @Body() body: { text: string; risk_types?: string[] }) {
    return this.aiService.identifyRisks(req.user.organization_id, body.text);
  }

  @Post('tools/identify-opportunities')
  @Roles(...WRITE_ROLES)
  toolIdentifyOpportunities(@Req() req: any, @Body() body: { text: string }) {
    return this.aiService.identifyOpportunities(req.user.organization_id, body.text);
  }

  @Post('tools/analyze-category')
  @Roles(...READ_ROLES)
  toolAnalyzeCategory(@Req() req: any, @Body() body: { category_id: string }) {
    return this.aiService.analyzeCategory(body.category_id);
  }

  @Post('tools/analyze-supplier-health')
  @Roles(...READ_ROLES)
  toolAnalyzeSupplierHealth(@Req() req: any, @Body() body: { supplier_id: string }) {
    return this.aiService.analyzeSupplierHealth(req.user.organization_id, body.supplier_id);
  }

  @Post('tools/analyze-rfq-comparison')
  @Roles(...READ_ROLES)
  toolAnalyzeRFQComparison(@Req() req: any, @Body() body: { rfq_id: string }) {
    return this.aiService.analyzeRFQComparison(req.user.organization_id, body.rfq_id);
  }

  @Post('tools/forecast-pricing')
  @Roles(...READ_ROLES)
  toolForecastPricing(@Req() req: any, @Body() body: { rfq_id: string }) {
    return this.aiService.forecastPricing(req.user.organization_id, body.rfq_id);
  }

  @Post('tools/optimize-supplier-selection')
  @Roles(...WRITE_ROLES)
  toolOptimizeSupplierSelection(
    @Req() req: any,
    @Body() body: { rfq_id: string; optimization_criteria?: Record<string, any> }
  ) {
    return this.aiService.optimizeSupplierSelection(
      req.user.organization_id,
      body.rfq_id,
      body.optimization_criteria
    );
  }

  @Post('tools/generate-procurement-insights')
  @Roles(...READ_ROLES)
  toolGenerateProcurementInsights(@Req() req: any, @Body() body: Record<string, any>) {
    return this.aiService.executeTool(req.user.organization_id, req.user.id, 'generate-procurement-insights', body);
  }

  @Post('tools/predict-supplier-failure')
  @Roles(...READ_ROLES)
  toolPredictSupplierFailure(@Req() req: any, @Body() body: { supplier_id: string }) {
    return this.aiService.predictSupplierFailure(req.user.organization_id, body.supplier_id);
  }

  @Post('tools/generate-contract-analysis')
  @Roles(...READ_ROLES)
  toolGenerateContractAnalysis(@Req() req: any, @Body() body: { contract_id: string }) {
    return this.aiService.generateContractAnalysis(req.user.organization_id, body.contract_id);
  }
}
