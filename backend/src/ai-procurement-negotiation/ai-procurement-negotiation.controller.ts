import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';

import { AiProcurementNegotiationService } from './ai-procurement-negotiation.service';
import { NegotiationSessionManager } from './services/negotiation-session.manager';
import { NegotiationMessageProcessor } from './services/negotiation-message.processor';
import { CounterOfferGenerator } from './services/counter-offer.generator';
import { NegotiationStrategyEngine } from './engines/negotiation-strategy.engine';
import { SupplierBehaviorAnalyzer } from './engines/supplier-behavior.analyzer';
import { PriceOptimizationEngine } from './engines/price-optimization.engine';
import { ContractTermsOptimizer } from './engines/contract-terms.optimizer';

import { NegotiationSession } from './entities/negotiation-session.entity';
import { NegotiationStrategy } from './entities/negotiation-strategy.entity';
import { PriceBenchmark } from './entities/price-benchmark.entity';
import { NegotiationTemplate } from './entities/negotiation-template.entity';
import { SupplierNegotiationProfile } from './entities/supplier-negotiation-profile.entity';

import { NegotiationSessionStatus, NegotiationType, NegotiationMode } from './entities/negotiation-session.entity';
import { MessageType, MessageSender, MessageChannel } from './entities/negotiation-message.entity';
import { StrategyType, ConcessionStrategy, ResponseStrategy, TemplateCategory, BenchmarkSource, RuleType, RuleSeverity } from './entities';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../iam/entities/user.entity';

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user,
);

@ApiTags('AI Procurement Negotiation')
@ApiBearerAuth()
@Controller('api/v1/private/negotiation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiProcurementNegotiationController {
  constructor(
    private readonly negotiationService: AiProcurementNegotiationService,
    private readonly sessionManager: NegotiationSessionManager,
    private readonly messageProcessor: NegotiationMessageProcessor,
    private readonly counterOfferGenerator: CounterOfferGenerator,
    private readonly strategyEngine: NegotiationStrategyEngine,
    private readonly supplierBehaviorAnalyzer: SupplierBehaviorAnalyzer,
    private readonly priceOptimizationEngine: PriceOptimizationEngine,
    private readonly contractTermsOptimizer: ContractTermsOptimizer,
  ) {}

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get negotiation dashboard with stats, opportunities and alerts' })
  async getDashboard(@Req() req: any, @CurrentUser() user: User) {
    return this.negotiationService.getDashboard(req.orgId, user.id);
  }

  // ==================== SESSION ENDPOINTS ====================

  @Post('sessions')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Create a negotiation session' })
  @ApiResponse({ status: 201, type: NegotiationSession })
  async createSession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      supplier_id: string;
      type: NegotiationType;
      mode?: NegotiationMode;
      context?: any;
      objectives?: any;
      ai_configuration?: any;
      template_id?: string;
      strategy_id?: string;
      purchase_order_id?: string;
      requisition_id?: string;
      assigned_to?: string;
      expires_at?: Date;
    }
  ) {
    return this.sessionManager.createSession(req.orgId, user.id, body);
  }

  @Get('sessions')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List negotiation sessions with filters' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSessions(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('status') status?: NegotiationSessionStatus | 'all',
    @Query('type') type?: NegotiationType,
    @Query('supplier_id') supplierId?: string,
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number
  ) {
    return this.sessionManager.listSessions(req.orgId, user.id, {
      status,
      type,
      supplier_id: supplierId,
      search,
      page,
      limit,
    });
  }

  @Get('sessions/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get negotiation session details' })
  async getSession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.sessionManager.getSession(req.orgId, id, user.id);
  }

  @Get('sessions/:id/messages')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get session with message history' })
  async getSessionMessages(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit?: number
  ) {
    return this.sessionManager.getSessionWithMessages(req.orgId, id, user.id, limit);
  }

  @Put('sessions/:id')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update negotiation session' })
  async updateSession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<NegotiationSession>
  ) {
    return this.sessionManager.updateSession(req.orgId, id, user.id, body);
  }

  @Post('sessions/:id/start')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Start negotiation session' })
  async startSession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.sessionManager.startSession(req.orgId, id, user.id);
  }

  @Post('sessions/:id/offer')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Submit an offer' })
  async submitOffer(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { offer: any; is_counter_offer?: boolean }
  ) {
    return this.sessionManager.submitOffer(
      req.orgId,
      id,
      user.id,
      body.offer,
      body.is_counter_offer
    );
  }

  @Post('sessions/:id/concede')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Make a concession' })
  async makeConcession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      description: string;
      value_given: any;
      value_received?: any;
      issue: string;
    }
  ) {
    return this.sessionManager.makeConcession(req.orgId, id, user.id, body);
  }

  @Post('sessions/:id/pause')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Pause session' })
  async pauseSession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string }
  ) {
    return this.sessionManager.pauseSession(req.orgId, id, user.id, body.reason);
  }

  @Post('sessions/:id/resume')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Resume paused session' })
  async resumeSession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.sessionManager.resumeSession(req.orgId, id, user.id);
  }

  @Post('sessions/:id/cancel')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Cancel session' })
  async cancelSession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string }
  ) {
    return this.sessionManager.cancelSession(req.orgId, id, user.id, body.reason);
  }

  @Post('sessions/:id/complete')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Complete session with outcome' })
  async completeSession(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any
  ) {
    return this.sessionManager.completeSession(req.orgId, id, user.id, body);
  }

  @Get('sessions/summary')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get session summary statistics' })
  async getSessionSummary(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('date_from') dateFrom?: Date,
    @Query('date_to') dateTo?: Date
  ) {
    return this.sessionManager.getSessionSummary(req.orgId, user.id, dateFrom, dateTo);
  }

  // ==================== MESSAGE ENDPOINTS ====================

  @Post('sessions/:id/messages')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Send a negotiation message' })
  async sendMessage(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      type: MessageType;
      content: string;
      structured_data?: any;
      channel?: MessageChannel;
      attachments?: any[];
      reply_to_message_id?: string;
    }
  ) {
    // Implementation would create message
    return { message: 'Message endpoint - use offer/concede endpoints for structured negotiation' };
  }

  @Post('sessions/:id/supplier-response')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Record supplier response' })
  async receiveSupplierResponse(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      type: MessageType;
      content: string;
      structured_data?: any;
      sender_user_id?: string;
      channel?: MessageChannel;
    }
  ) {
    return this.sessionManager.receiveSupplierResponse(req.orgId, id, body);
  }

  @Get('sessions/:id/thread')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get message thread analytics' })
  async getMessageThread(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.messageProcessor.getMessageThread(req.orgId, id);
  }

  @Post('messages/:messageId/process')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Process message with AI analysis' })
  async processMessage(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('messageId', ParseUUIDPipe) messageId: string
  ) {
    return this.messageProcessor.processMessage(req.orgId, messageId);
  }

  // ==================== AI COUNTER-OFFER ENDPOINTS ====================

  @Post('sessions/:id/generate-counter')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Generate AI counter-offer for supplier offer' })
  async generateCounterOffer(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      items?: any[];
      subtotal: number;
      total_amount: number;
      currency: string;
      payment_terms?: any;
      delivery_terms?: any;
      conditions?: string[];
    }
  ) {
    return this.counterOfferGenerator.generateCounterOffer(req.orgId, id, body, user.id);
  }

  @Post('sessions/:id/package-offer')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Generate multi-issue package offer' })
  async generatePackageOffer(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      supplierOffer: any;
      issues: Array<{
        id: string;
        name: string;
        currentValue: any;
        targetValue: any;
        walkAwayValue: any;
        priority: 'critical' | 'high' | 'medium' | 'low';
        negotiable: boolean;
      }>;
    }
  ) {
    return this.counterOfferGenerator.generatePackageOffer(
      req.orgId,
      id,
      body.supplierOffer,
      body.issues,
      user.id
    );
  }

  @Get('sessions/:id/analysis')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get negotiation context analysis' })
  async analyzeNegotiationContext(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.strategyEngine.analyzeNegotiationContext(req.orgId, id, user.id);
  }

  // ==================== AUTONOMOUS NEGOTIATION ====================

  @Post('autonomous')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create autonomous AI negotiation' })
  async createAutonomousNegotiation(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      supplier_id: string;
      type: NegotiationType;
      purchase_order_id?: string;
      requisition_id?: string;
      target_savings_percentage?: number;
      autonomy_level?: number;
      max_rounds?: number;
      expiry_days?: number;
    }
  ) {
    return this.negotiationService.createAutonomousNegotiation(req.orgId, user.id, body);
  }

  @Post('sessions/:id/autonomous-step')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Process next step in autonomous negotiation' })
  async processNegotiationStep(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.negotiationService.processNegotiationStep(req.orgId, id, user.id);
  }

  @Post('sessions/:id/autonomous-execute')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Execute autonomous negotiation action' })
  async executeNegotiationAction(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { action: string; data: any }
  ) {
    return this.negotiationService.executeNegotiationAction(
      req.orgId,
      id,
      body.action,
      body.data,
      user.id
    );
  }

  // ==================== SUPPLIER BEHAVIOR ENDPOINTS ====================

  @Post('suppliers/:supplierId/analyze')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Analyze supplier negotiation behavior' })
  async analyzeSupplierBehavior(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string
  ) {
    return this.supplierBehaviorAnalyzer.analyzeSupplierBehavior(
      req.orgId,
      supplierId,
      user.id
    );
  }

  @Get('suppliers/:supplierId/profile')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get supplier negotiation profile' })
  async getSupplierProfile(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string
  ) {
    return this.supplierBehaviorAnalyzer.getSupplierProfile(req.orgId, supplierId);
  }

  @Post('suppliers/:supplierId/predict')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Predict supplier behavior for upcoming negotiation' })
  async predictSupplierBehavior(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Body() body: {
      category?: string;
      estimatedValue?: number;
      negotiationType?: string;
    }
  ) {
    return this.supplierBehaviorAnalyzer.predictSupplierBehavior(
      req.orgId,
      supplierId,
      body
    );
  }

  @Post('suppliers/batch-analyze')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Batch analyze multiple suppliers' })
  async batchAnalyzeSuppliers(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: { supplier_ids: string[] }
  ) {
    return this.supplierBehaviorAnalyzer.batchAnalyzeSuppliers(
      req.orgId,
      body.supplier_ids,
      user.id
    );
  }

  // ==================== PRICE OPTIMIZATION ENDPOINTS ====================

  @Post('products/:productId/optimize')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Optimize price for product-supplier combination' })
  async optimizeProductPrice(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query('supplier_id', ParseUUIDPipe) supplierId: string
  ) {
    return this.priceOptimizationEngine.optimizeProductPrice(
      req.orgId,
      productId,
      supplierId,
      user.id
    );
  }

  @Get('categories/:category/optimize')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Optimize prices across a category' })
  async optimizeCategoryPrices(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('category') category: string,
    @Query('subcategory') subcategory?: string
  ) {
    return this.priceOptimizationEngine.optimizeCategoryPrices(
      req.orgId,
      category,
      subcategory,
      user.id
    );
  }

  @Get('price-anomalies')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Detect price anomalies across organization' })
  async detectPriceAnomalies(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('threshold', new DefaultValuePipe(2.0), ParseIntPipe) threshold?: number
  ) {
    return this.priceOptimizationEngine.detectPriceAnomalies(req.orgId, threshold);
  }

  @Post('products/:productId/negotiation-strategy')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Generate negotiation strategy for product' })
  async generateNegotiationStrategy(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query('supplier_id', ParseUUIDPipe) supplierId: string,
    @Body() body: { target_savings_percentage?: number }
  ) {
    return this.priceOptimizationEngine.generateNegotiationStrategy(
      req.orgId,
      productId,
      supplierId,
      body.target_savings_percentage || 10
    );
  }

  // ==================== CONTRACT TERMS OPTIMIZATION ====================

  @Post('sessions/:id/optimize-terms')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Optimize contract terms for negotiation' })
  async optimizeContractTerms(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.contractTermsOptimizer.optimizeContractTerms(req.orgId, id, user.id);
  }

  @Get('standard-terms')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get standard term library' })
  async getStandardTerms(
    @Query('category') category?: string
  ) {
    return this.contractTermsOptimizer.getStandardTerms(category);
  }

  @Get('term-patterns')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Analyze contract term patterns' })
  async analyzeTermPatterns(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('category') category?: string
  ) {
    return this.contractTermsOptimizer.analyzeTermPatterns(req.orgId, category);
  }

  // ==================== STRATEGY ENDPOINTS ====================

  @Post('strategies')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create negotiation strategy' })
  async createStrategy(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: any
  ) {
    return this.strategyEngine.createStrategy(req.orgId, user.id, body);
  }

  @Get('strategies/analytics')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get strategy performance analytics' })
  async getStrategyAnalytics(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('strategy_id', ParseUUIDPipe) strategyId?: string
  ) {
    return this.strategyEngine.getStrategyAnalytics(req.orgId, strategyId);
  }

  // ==================== TEMPLATE ENDPOINTS ====================

  @Get('templates')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List negotiation templates' })
  async listTemplates(@Query('category') category?: string) {
    // This would query templates
    return { templates: [] };
  }

  // ==================== ENUM ENDPOINTS ====================

  @Get('enums/session-status')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get session status enum values' })
  getSessionStatuses(): Array<{ value: string; label: string; description: string }> {
    return [
      { value: 'draft', label: 'Draft', description: 'Session created but not started' },
      { value: 'pending_supplier', label: 'Pending Supplier', description: 'Awaiting supplier participation' },
      { value: 'in_progress', label: 'In Progress', description: 'Active negotiation ongoing' },
      { value: 'paused', label: 'Paused', description: 'Temporarily paused' },
      { value: 'completed', label: 'Completed', description: 'Successfully concluded' },
      { value: 'failed', label: 'Failed', description: 'No agreement reached' },
      { value: 'cancelled', label: 'Cancelled', description: 'Cancelled by user' },
      { value: 'expired', label: 'Expired', description: 'Session expired' },
    ];
  }

  @Get('enums/negotiation-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get negotiation type enum values' })
  getNegotiationTypes(): Array<{ value: string; label: string; description: string }> {
    return [
      { value: 'price', label: 'Price', description: 'Price-focused negotiation' },
      { value: 'volume_discount', label: 'Volume Discount', description: 'Volume-based discount negotiation' },
      { value: 'payment_terms', label: 'Payment Terms', description: 'Payment terms negotiation' },
      { value: 'delivery_terms', label: 'Delivery Terms', description: 'Delivery and logistics terms' },
      { value: 'contract_renewal', label: 'Contract Renewal', description: 'Existing contract renewal' },
      { value: 'new_contract', label: 'New Contract', description: 'New supplier contract' },
      { value: 'dispute_resolution', label: 'Dispute Resolution', description: 'Dispute settlement' },
      { value: 'service_level', label: 'Service Level', description: 'SLA negotiation' },
      { value: 'warranty_terms', label: 'Warranty Terms', description: 'Warranty and support terms' },
      { value: 'custom', label: 'Custom', description: 'Custom negotiation type' },
    ];
  }

  @Get('enums/strategy-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get strategy type enum values' })
  getStrategyTypes(): Array<{ value: string; label: string; description: string }> {
    return [
      { value: 'competitive', label: 'Competitive', description: 'Aggressive win-focused approach' },
      { value: 'collaborative', label: 'Collaborative', description: 'Joint-problem-solving approach' },
      { value: 'principled', label: 'Principled', description: 'Objective criteria-based negotiation' },
      { value: 'data_driven', label: 'Data Driven', description: 'Analytics and benchmarks-led' },
      { value: 'relationship', label: 'Relationship', description: 'Long-term partnership focus' },
      { value: 'time_based', label: 'Time Based', description: 'Leverages time pressure' },
      { value: 'anchoring', label: 'Anchoring', description: 'Uses strategic anchors' },
      { value: 'good_cop_bad_cop', label: 'Good Cop/Bad Cop', description: 'Dual-role tactic' },
      { value: 'nibble', label: 'Nibble', description: 'Incremental concessions' },
      { value: 'bogie', label: 'Bogie', description: 'False priority to distract' },
      { value: 'custom', label: 'Custom', description: 'Custom strategy' },
    ];
  }

  @Get('enums/message-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get message type enum values' })
  getMessageTypes(): Array<{ value: string; label: string }> {
    return Object.values(MessageType).map(v => ({
      value: v,
      label: v.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
    }));
  }

  @Get('enums/agent-personas')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get agent persona enum values' })
  getAgentPersonas(): Array<{ value: string; label: string; description: string }> {
    return [
      { value: 'aggressive', label: 'Aggressive', description: 'Maximizes buyer advantage, higher risk' },
      { value: 'collaborative', label: 'Collaborative', description: 'Seeks mutual gains, preserves relationship' },
      { value: 'balanced', label: 'Balanced', description: 'Balances value and relationship' },
      { value: 'data_driven', label: 'Data Driven', description: 'Relies on benchmarks and analytics' },
      { value: 'relationship_focused', label: 'Relationship Focused', description: 'Prioritizes long-term partnership' },
    ];
  }
}