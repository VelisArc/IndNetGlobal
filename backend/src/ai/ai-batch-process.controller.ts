import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AiBatchProcessService } from './ai-batch-process.service';
import { AiService } from './ai.service';
import { User } from '../iam/entities/user.entity';

const BATCH_ROLES = [
  'owner', 'admin', 'procurement_manager', 'supply_chain_manager',
  'finance_manager', 'data_scientist', 'analyst', 'executive', 'viewer'
];

@ApiTags('AI Batch Processing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/ai/batch')
export class AiBatchProcessController {
  constructor(
    private readonly batchService: AiBatchProcessService,
    private readonly aiService: AiService,
  ) {}

  // ==================== DOCUMENT BATCH PROCESSING ====================

  @Post('documents/process')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Batch process supplier documents for intelligence extraction' })
  @ApiResponse({ status: 200, description: 'Document batch processing results' })
  @HttpCode(HttpStatus.OK)
  async batchProcessDocuments(
    @CurrentUser() user: User,
    @Body() body: {
      document_ids: string[];
      extract_entities?: boolean;
      extract_sentiment?: boolean;
      extract_risks?: boolean;
      extract_opportunities?: boolean;
      batch_size?: number;
    },
  ) {
    if (!body.document_ids || body.document_ids.length === 0) {
      throw new Error('document_ids is required and must not be empty');
    }

    return this.batchService.batchProcessSupplierDocuments(
      user.organization_id,
      user.id,
      body.document_ids,
      {
        extract_entities: body.extract_entities ?? true,
        extract_sentiment: body.extract_sentiment ?? false,
        extract_risks: body.extract_risks ?? true,
        extract_opportunities: body.extract_opportunities ?? true,
        batch_size: body.batch_size,
      },
    );
  }

  // ==================== RFQ BATCH PROCESSING ====================

  @Post('rfqs/process')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Batch process RFQs for automated pricing analysis' })
  @ApiResponse({ status: 200, description: 'RFQ batch processing results' })
  async batchProcessRFQs(
    @CurrentUser() user: User,
    @Body() body: {
      rfq_ids: string[];
      compare_suppliers?: boolean;
      forecast_pricing?: boolean;
      identify_optimal_solutions?: boolean;
    },
  ) {
    if (!body.rfq_ids || body.rfq_ids.length === 0) {
      throw new Error('rfq_ids is required and must not be empty');
    }

    return this.batchService.batchProcessRFQs(
      user.organization_id,
      user.id,
      body.rfq_ids,
      {
        compare_suppliers: body.compare_suppliers ?? true,
        forecast_pricing: body.forecast_pricing ?? false,
        identify_optimal_solutions: body.identify_optimal_solutions ?? false,
      },
    );
  }

  // ==================== SUPPLIER PORTFOLIO ANALYSIS ====================

  @Post('suppliers/analyze')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Batch analyze supplier portfolio for risk and opportunity assessment' })
  @ApiResponse({ status: 200, description: 'Supplier portfolio analysis results' })
  async batchAnalyzeSuppliers(
    @CurrentUser() user: User,
    @Body() body: {
      supplier_ids: string[];
      risk_weight?: number;
      performance_weight?: number;
      financial_health_weight?: number;
    },
  ) {
    if (!body.supplier_ids || body.supplier_ids.length === 0) {
      throw new Error('supplier_ids is required and must not be empty');
    }

    return this.batchService.batchAnalyzeSupplierPortfolio(
      user.organization_id,
      user.id,
      body.supplier_ids,
      {
        risk_weight: body.risk_weight,
        performance_weight: body.performance_weight,
        financial_health_weight: body.financial_health_weight,
      },
    );
  }

  // ==================== PROCUREMENT RECOMMENDATIONS ====================

  @Post('recommendations/generate')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Batch generate procurement recommendations across multiple categories' })
  @ApiResponse({ status: 200, description: 'Generated procurement recommendations' })
  async batchGenerateRecommendations(
    @CurrentUser() user: User,
    @Body() body: {
      category_ids: string[];
      time_horizon?: '30_days' | '90_days' | '1_year';
      include_alternative_sourcing?: boolean;
    },
  ) {
    if (!body.category_ids || body.category_ids.length === 0) {
      throw new Error('category_ids is required and must not be empty');
    }

    return this.batchService.batchGenerateProcurementRecommendations(
      user.organization_id,
      user.id,
      body.category_ids,
      {
        time_horizon: body.time_horizon ?? '90_days',
        include_alternative_sourcing: body.include_alternative_sourcing ?? true,
      },
    );
  }

  // ==================== REAL-TIME TOOLS ENDPOINTS ====================

  @Post('tools/extract-entities')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Extract structured entities from text using AI' })
  @ApiResponse({ status: 200, description: 'Extracted entities' })
  async extractEntities(
    @CurrentUser() user: User,
    @Body() body: {
      text: string;
      document_id?: string;
      entity_types?: string[];
    },
  ) {
    return this.aiService.extractEntities(
      user.organization_id,
      body.document_id,
      body.text,
      body.entity_types,
    );
  }

  @Post('tools/analyze-sentiment')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Analyze sentiment of text using AI' })
  @ApiResponse({ status: 200, description: 'Sentiment analysis results' })
  async analyzeSentiment(
    @CurrentUser() user: User,
    @Body() body: { text: string; document_id?: string },
  ) {
    return this.aiService.analyzeSentiment(user.organization_id, body.text);
  }

  @Post('tools/identify-risks')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Identify potential risks in text using AI' })
  @ApiResponse({ status: 200, description: 'Identified risks' })
  async identifyRisks(
    @CurrentUser() user: User,
    @Body() body: { text: string; document_id?: string; risk_types?: string[] },
  ) {
    return this.aiService.identifyRisks(user.organization_id, body.text);
  }

  @Post('tools/identify-opportunities')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Identify business opportunities in text using AI' })
  @ApiResponse({ status: 200, description: 'Identified opportunities' })
  async identifyOpportunities(
    @CurrentUser() user: User,
    @Body() body: { text: string; document_id?: string },
  ) {
    return this.aiService.identifyOpportunities(user.organization_id, body.text);
  }

  @Post('tools/analyze-category')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Analyze a procurement category using AI' })
  @ApiResponse({ status: 200, description: 'Category analysis results' })
  async analyzeCategory(
    @CurrentUser() user: User,
    @Body() body: { category_id: string },
  ) {
    return this.aiService.analyzeCategory(body.category_id);
  }

  @Post('tools/analyze-supplier-health')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Analyze supplier health using AI' })
  @ApiResponse({ status: 200, description: 'Supplier health analysis' })
  async analyzeSupplierHealth(
    @CurrentUser() user: User,
    @Body() body: { supplier_id: string },
  ) {
    return this.aiService.analyzeSupplierHealth(user.organization_id, body.supplier_id);
  }

  @Post('tools/analyze-rfq-comparison')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Analyze RFQ supplier comparison using AI' })
  @ApiResponse({ status: 200, description: 'RFQ comparison analysis' })
  async analyzeRFQComparison(
    @CurrentUser() user: User,
    @Body() body: { rfq_id: string },
  ) {
    return this.aiService.analyzeRFQComparison(user.organization_id, body.rfq_id);
  }

  @Post('tools/forecast-pricing')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Forecast pricing for an RFQ using AI' })
  @ApiResponse({ status: 200, description: 'Price forecast' })
  async forecastPricing(
    @CurrentUser() user: User,
    @Body() body: { rfq_id: string },
  ) {
    return this.aiService.forecastPricing(user.organization_id, body.rfq_id);
  }

  @Post('tools/optimize-supplier-selection')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Optimize supplier selection using AI' })
  @ApiResponse({ status: 200, description: 'Supplier optimization results' })
  async optimizeSupplierSelection(
    @CurrentUser() user: User,
    @Body() body: {
      rfq_id: string;
      optimization_criteria?: Record<string, any>;
    },
  ) {
    return this.aiService.optimizeSupplierSelection(
      user.organization_id,
      body.rfq_id,
      body.optimization_criteria,
    );
  }

  // ==================== BULK OPERATIONS ====================

  @Post('jobs')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Create a new batch processing job' })
  @ApiResponse({ status: 201, description: 'Batch job created' })
  async createBatchJob(
    @CurrentUser() user: User,
    @Body() body: {
      job_type: 'document_processing' | 'rfq_analysis' | 'supplier_analysis' | 'recommendation_generation';
      input_ids: string[];
      parameters?: Record<string, any>;
      priority?: 'high' | 'medium' | 'low';
    },
  ) {
    return this.aiService.createBatchJob(user.organization_id, user.id, body);
  }

  @Get('jobs')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'List batch processing jobs' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'running', 'completed', 'failed'] })
  @ApiQuery({ name: 'job_type', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listBatchJobs(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('job_type') jobType?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.aiService.listBatchJobs(
      user.organization_id,
      user.id,
      { status, job_type: jobType, page, limit },
    );
  }

  @Get('jobs/:id')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Get batch processing job details' })
  @ApiResponse({ status: 200, description: 'Batch job details' })
  async getBatchJob(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aiService.getBatchJob(user.organization_id, id);
  }

  @Post('jobs/:id/cancel')
  @Roles(...BATCH_ROLES)
  @ApiOperation({ summary: 'Cancel a batch processing job' })
  async cancelBatchJob(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aiService.cancelBatchJob(user.organization_id, id, user.id);
  }
}