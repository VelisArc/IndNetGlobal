import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { GenerativeAiService } from './generative-ai.service';
import { CreateAiTemplateDto } from './dto/create-ai-template.dto';
import { GenerateContentDto, ExecuteChainDto, CreateChainDto } from './dto/generate-content.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationScopeGuard } from '../guards/org-scope.guard';

@ApiTags('Generative AI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrganizationScopeGuard, RolesGuard)
@Controller('api/v1/private/generative-ai')
export class GenerativeAiController {
  constructor(private readonly service: GenerativeAiService) {}

  // ==================== TEMPLATES ====================

  @Post('templates')
  @Roles('admin', 'manager', 'content_manager')
  @ApiOperation({ summary: 'Create a new AI template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async createTemplate(@Body() dto: CreateAiTemplateDto, @Request() req: any) {
    return this.service.createTemplate(dto, req.user.id);
  }

  @Get('templates')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'List AI templates' })
  @ApiResponse({ status: 200, description: 'List of templates' })
  async listTemplates(@Query() query: any, @Request() req: any) {
    return this.service.listTemplates(query, req.user.organization_id);
  }

  @Get('templates/system')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'Get system templates' })
  @ApiResponse({ status: 200, description: 'System templates' })
  async getSystemTemplates() {
    return this.service.getSystemTemplates();
  }

  @Get('templates/:id')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'Get template details' })
  @ApiResponse({ status: 200, description: 'Template details' })
  async getTemplate(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getTemplate(id, req.user.organization_id);
  }

  @Put('templates/:id')
  @Roles('admin', 'manager', 'content_manager')
  @ApiOperation({ summary: 'Update a template' })
  @ApiResponse({ status: 200, description: 'Template updated successfully' })
  async updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreateAiTemplateDto>,
    @Request() req: any,
  ) {
    return this.service.updateTemplate(id, dto, req.user.id, req.user.organization_id);
  }

  @Delete('templates/:id')
  @Roles('admin', 'manager', 'content_manager')
  @ApiOperation({ summary: 'Delete a template' })
  @ApiResponse({ status: 204, description: 'Template deleted successfully' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteTemplate(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.deleteTemplate(id, req.user.organization_id);
  }

  // ==================== CONTENT GENERATION ====================

  @Post('generate')
  @Roles('admin', 'manager', 'content_manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Generate content using AI' })
  @ApiResponse({ status: 201, description: 'Content generated successfully' })
  async generateContent(@Body() dto: GenerateContentDto, @Request() req: any) {
    return this.service.generateContent(dto, req.user.id, req.user.organization_id);
  }

  @Get('generations')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'List generations' })
  @ApiResponse({ status: 200, description: 'List of generations' })
  async listGenerations(@Query() query: any, @Request() req: any) {
    return this.service.listGenerations(query, req.user.organization_id);
  }

  @Get('generations/:id')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'Get generation details' })
  @ApiResponse({ status: 200, description: 'Generation details' })
  async getGeneration(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getGeneration(id, req.user.organization_id);
  }

  // ==================== PROMPT CHAINS ====================

  @Post('chains')
  @Roles('admin', 'manager', 'content_manager')
  @ApiOperation({ summary: 'Create a new prompt chain' })
  @ApiResponse({ status: 201, description: 'Chain created successfully' })
  async createChain(@Body() dto: CreateChainDto, @Request() req: any) {
    return this.service.createChain(dto, req.user.id);
  }

  @Get('chains')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'List prompt chains' })
  @ApiResponse({ status: 200, description: 'List of chains' })
  async listChains(@Query() query: any, @Request() req: any) {
    return this.service.listChains(query, req.user.organization_id);
  }

  @Get('chains/:id')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'Get chain details' })
  @ApiResponse({ status: 200, description: 'Chain details with steps' })
  async getChain(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getChain(id, req.user.organization_id);
  }

  @Put('chains/:id')
  @Roles('admin', 'manager', 'content_manager')
  @ApiOperation({ summary: 'Update a prompt chain' })
  @ApiResponse({ status: 200, description: 'Chain updated successfully' })
  async updateChain(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreateChainDto>,
    @Request() req: any,
  ) {
    return this.service.updateChain(id, dto, req.user.id, req.user.organization_id);
  }

  @Delete('chains/:id')
  @Roles('admin', 'manager', 'content_manager')
  @ApiOperation({ summary: 'Delete a prompt chain' })
  @ApiResponse({ status: 204, description: 'Chain deleted successfully' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteChain(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.deleteChain(id, req.user.organization_id);
  }

  @Post('chains/execute')
  @Roles('admin', 'manager', 'content_manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Execute a prompt chain' })
  @ApiResponse({ status: 201, description: 'Chain execution started' })
  async executeChain(@Body() dto: ExecuteChainDto, @Request() req: any) {
    return this.service.executeChain(dto, req.user.id, req.user.organization_id);
  }

  @Get('chains/executions')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'List chain executions' })
  @ApiResponse({ status: 200, description: 'List of executions' })
  async listExecutions(@Query() query: any, @Request() req: any) {
    return this.service.listExecutions(query, req.user.organization_id);
  }

  @Get('chains/executions/:id')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'Get execution details' })
  @ApiResponse({ status: 200, description: 'Execution details with step results' })
  async getExecution(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getExecution(id, req.user.organization_id);
  }

  // ==================== MODELS ====================

  @Post('models')
  @Roles('admin', 'platform_admin')
  @ApiOperation({ summary: 'Register a new AI model' })
  @ApiResponse({ status: 201, description: 'Model registered successfully' })
  async registerModel(@Body() data: any, @Request() req: any) {
    return this.service.registerModel(data, req.user.id);
  }

  @Get('models')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'List available AI models' })
  @ApiResponse({ status: 200, description: 'List of models' })
  async getModels(@Request() req: any) {
    return this.service.getModels(req.user.organization_id);
  }

  @Get('models/default/:modelType')
  @Roles('admin', 'manager', 'content_manager', 'viewer')
  @ApiOperation({ summary: 'Get default model for type' })
  @ApiResponse({ status: 200, description: 'Default model' })
  async getDefaultModel(@Param('modelType') modelType: string, @Request() req: any) {
    return this.service.getDefaultModel(modelType, req.user.organization_id);
  }

  // ==================== CREDENTIALS ====================

  @Post('credentials')
  @Roles('admin', 'platform_admin')
  @ApiOperation({ summary: 'Store AI model credentials' })
  @ApiResponse({ status: 201, description: 'Credentials stored successfully' })
  async storeCredentials(@Body() data: any, @Request() req: any) {
    return this.service.storeCredentials(data, req.user.id);
  }

  @Get('credentials')
  @Roles('admin', 'platform_admin')
  @ApiOperation({ summary: 'List stored credentials' })
  @ApiResponse({ status: 200, description: 'List of credentials' })
  async getCredentials(@Query('provider') provider: string, @Request() req: any) {
    return this.service.getCredentials(req.user.organization_id, provider);
  }
}