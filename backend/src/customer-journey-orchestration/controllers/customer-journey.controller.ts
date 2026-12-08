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
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { CustomerJourneyService } from '../services/customer-journey.service';
import {
  CreateJourneyDto,
  UpdateJourneyDto,
  JourneyFilterDto,
  CreateJourneyStepDto,
  UpdateJourneyStepDto,
  ReorderStepsDto,
  AddParticipantDto,
  BulkAddParticipantsDto,
  ParticipantFilterDto,
  UpdateParticipantDto,
  CreateTemplateDto,
  UpdateTemplateDto,
  TemplateFilterDto,
  CreateSegmentDto,
  UpdateSegmentDto,
  CreateABTestDto,
  UpdateABTestDto,
  CreatePersonalizationRuleDto,
  UpdatePersonalizationRuleDto,
  AnalyticsFilterDto,
} from '../dto/customer-journey.dto';

@ApiTags('Customer Journey Orchestration')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('customer-journey')
export class CustomerJourneyController {
  constructor(private readonly customerJourneyService: CustomerJourneyService) {}

  // ==================== JOURNEYS ====================

  @Post('journeys')
  @ApiOperation({ summary: 'Create a new customer journey' })
  @ApiResponse({ status: 201, description: 'Journey created successfully' })
  async createJourney(
    @Request() req: any,
    @Body() dto: CreateJourneyDto,
  ) {
    return this.customerJourneyService.createJourney(req.user.organizationId, req.user.id, dto);
  }

  @Get('journeys')
  @ApiOperation({ summary: 'Get customer journeys with filters' })
  @ApiResponse({ status: 200, description: 'Journeys retrieved successfully' })
  async getJourneys(
    @Request() req: any,
    @Query() filter: JourneyFilterDto,
  ) {
    return this.customerJourneyService.getJourneys(req.user.organizationId, filter);
  }

  @Get('journeys/:id')
  @ApiOperation({ summary: 'Get a customer journey by ID' })
  @ApiResponse({ status: 200, description: 'Journey retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  async getJourneyById(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.getJourneyById(id, req.user.organizationId);
  }

  @Put('journeys/:id')
  @ApiOperation({ summary: 'Update a customer journey' })
  @ApiResponse({ status: 200, description: 'Journey updated successfully' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  @ApiResponse({ status: 400, description: 'Cannot update completed/archived journey' })
  async updateJourney(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateJourneyDto,
  ) {
    return this.customerJourneyService.updateJourney(id, req.user.organizationId, dto);
  }

  @Post('journeys/:id/activate')
  @ApiOperation({ summary: 'Activate a journey' })
  @ApiResponse({ status: 200, description: 'Journey activated successfully' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  async activateJourney(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.activateJourney(id, req.user.organizationId);
  }

  @Post('journeys/:id/pause')
  @ApiOperation({ summary: 'Pause a journey' })
  @ApiResponse({ status: 200, description: 'Journey paused successfully' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  async pauseJourney(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.pauseJourney(id, req.user.organizationId);
  }

  @Post('journeys/:id/archive')
  @ApiOperation({ summary: 'Archive a journey' })
  @ApiResponse({ status: 200, description: 'Journey archived successfully' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  async archiveJourney(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.archiveJourney(id, req.user.organizationId);
  }

  @Post('journeys/:id/duplicate')
  @ApiOperation({ summary: 'Duplicate a journey' })
  @ApiResponse({ status: 201, description: 'Journey duplicated successfully' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  async duplicateJourney(
    @Request() req: any,
    @Param('id') id: string,
    @Body('name') name?: string,
  ) {
    return this.customerJourneyService.duplicateJourney(id, req.user.organizationId, req.user.id, name);
  }

  @Delete('journeys/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a customer journey' })
  @ApiResponse({ status: 204, description: 'Journey deleted successfully' })
  @ApiResponse({ status: 400, description: 'Cannot delete active journey' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  async deleteJourney(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.deleteJourney(id, req.user.organizationId);
  }

  // ==================== JOURNEY STEPS ====================

  @Post('journeys/:journeyId/steps')
  @ApiOperation({ summary: 'Add a step to a journey' })
  @ApiResponse({ status: 201, description: 'Step added successfully' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  async addStep(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
    @Body() dto: CreateJourneyStepDto,
  ) {
    return this.customerJourneyService.addStep(journeyId, req.user.organizationId, dto);
  }

  @Get('journeys/:journeyId/steps')
  @ApiOperation({ summary: 'Get all steps for a journey' })
  @ApiResponse({ status: 200, description: 'Steps retrieved successfully' })
  async getSteps(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
  ) {
    return this.customerJourneyService.getSteps(journeyId, req.user.organizationId);
  }

  @Get('steps/:stepId')
  @ApiOperation({ summary: 'Get a step by ID' })
  @ApiResponse({ status: 200, description: 'Step retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Step not found' })
  async getStepById(
    @Request() req: any,
    @Param('stepId') stepId: string,
  ) {
    return this.customerJourneyService.getStepById(stepId, req.user.organizationId);
  }

  @Put('steps/:stepId')
  @ApiOperation({ summary: 'Update a step' })
  @ApiResponse({ status: 200, description: 'Step updated successfully' })
  @ApiResponse({ status: 404, description: 'Step not found' })
  async updateStep(
    @Request() req: any,
    @Param('stepId') stepId: string,
    @Body() dto: UpdateJourneyStepDto,
  ) {
    return this.customerJourneyService.updateStep(stepId, req.user.organizationId, dto);
  }

  @Put('journeys/:journeyId/steps/reorder')
  @ApiOperation({ summary: 'Reorder journey steps' })
  @ApiResponse({ status: 200, description: 'Steps reordered successfully' })
  async reorderSteps(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
    @Body() dto: ReorderStepsDto,
  ) {
    return this.customerJourneyService.reorderSteps(journeyId, req.user.organizationId, dto);
  }

  @Delete('steps/:stepId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a step' })
  @ApiResponse({ status: 204, description: 'Step deleted successfully' })
  @ApiResponse({ status: 404, description: 'Step not found' })
  async deleteStep(
    @Request() req: any,
    @Param('stepId') stepId: string,
  ) {
    return this.customerJourneyService.deleteStep(stepId, req.user.organizationId);
  }

  // ==================== PARTICIPANTS ====================

  @Post('journeys/:journeyId/participants')
  @ApiOperation({ summary: 'Add a participant to a journey' })
  @ApiResponse({ status: 201, description: 'Participant added successfully' })
  @ApiResponse({ status: 400, description: 'Journey not active or participant exists' })
  @ApiResponse({ status: 404, description: 'Journey not found' })
  async addParticipant(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
    @Body() dto: AddParticipantDto,
  ) {
    return this.customerJourneyService.addParticipant(journeyId, req.user.organizationId, dto);
  }

  @Post('journeys/:journeyId/participants/bulk')
  @ApiOperation({ summary: 'Add multiple participants to a journey' })
  @ApiResponse({ status: 201, description: 'Participants added successfully' })
  async bulkAddParticipants(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
    @Body() dto: BulkAddParticipantsDto,
  ) {
    return this.customerJourneyService.bulkAddParticipants(journeyId, req.user.organizationId, dto);
  }

  @Get('journeys/:journeyId/participants')
  @ApiOperation({ summary: 'Get participants for a journey' })
  @ApiResponse({ status: 200, description: 'Participants retrieved successfully' })
  async getParticipants(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
    @Query() filter: ParticipantFilterDto,
  ) {
    return this.customerJourneyService.getParticipants(journeyId, req.user.organizationId, filter);
  }

  @Get('participants/:participantId')
  @ApiOperation({ summary: 'Get a participant by ID' })
  @ApiResponse({ status: 200, description: 'Participant retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Participant not found' })
  async getParticipantById(
    @Request() req: any,
    @Param('participantId') participantId: string,
  ) {
    return this.customerJourneyService.getParticipantById(participantId, req.user.organizationId);
  }

  @Put('participants/:participantId')
  @ApiOperation({ summary: 'Update a participant' })
  @ApiResponse({ status: 200, description: 'Participant updated successfully' })
  @ApiResponse({ status: 404, description: 'Participant not found' })
  async updateParticipant(
    @Request() req: any,
    @Param('participantId') participantId: string,
    @Body() dto: UpdateParticipantDto,
  ) {
    return this.customerJourneyService.updateParticipant(participantId, req.user.organizationId, dto);
  }

  @Post('participants/:participantId/advance')
  @ApiOperation({ summary: 'Advance a participant to the next step' })
  @ApiResponse({ status: 200, description: 'Participant advanced successfully' })
  @ApiResponse({ status: 400, description: 'Participant not active or step not found' })
  @ApiResponse({ status: 404, description: 'Participant not found' })
  async advanceParticipant(
    @Request() req: any,
    @Param('participantId') participantId: string,
    @Body('nextStepId') nextStepId: string,
  ) {
    return this.customerJourneyService.advanceParticipant(participantId, req.user.organizationId, nextStepId);
  }

  @Delete('participants/:participantId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a participant from a journey' })
  @ApiResponse({ status: 204, description: 'Participant removed successfully' })
  @ApiResponse({ status: 404, description: 'Participant not found' })
  async removeParticipant(
    @Request() req: any,
    @Param('participantId') participantId: string,
  ) {
    return this.customerJourneyService.removeParticipant(participantId, req.user.organizationId);
  }

  // ==================== TEMPLATES ====================

  @Post('templates')
  @ApiOperation({ summary: 'Create a new journey template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async createTemplate(
    @Request() req: any,
    @Body() dto: CreateTemplateDto,
  ) {
    return this.customerJourneyService.createTemplate(req.user.organizationId, req.user.id, dto);
  }

  @Get('templates')
  @ApiOperation({ summary: 'Get journey templates with filters' })
  @ApiResponse({ status: 200, description: 'Templates retrieved successfully' })
  async getTemplates(
    @Request() req: any,
    @Query() filter: TemplateFilterDto,
  ) {
    return this.customerJourneyService.getTemplates(req.user.organizationId, filter);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get a template by ID' })
  @ApiResponse({ status: 200, description: 'Template retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async getTemplateById(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.getTemplateById(id, req.user.organizationId);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update a template' })
  @ApiResponse({ status: 200, description: 'Template updated successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async updateTemplate(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.customerJourneyService.updateTemplate(id, req.user.organizationId, dto);
  }

  @Post('templates/:id/create-journey')
  @ApiOperation({ summary: 'Create a journey from a template' })
  @ApiResponse({ status: 201, description: 'Journey created from template successfully' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  @ApiResponse({ status: 400, description: 'Template not active' })
  async createJourneyFromTemplate(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { name: string; parameters: Record<string, any> },
  ) {
    return this.customerJourneyService.createJourneyFromTemplate(
      id,
      req.user.organizationId,
      req.user.id,
      body.name,
      body.parameters,
    );
  }

  // ==================== SEGMENTS ====================

  @Post('segments')
  @ApiOperation({ summary: 'Create a new segment' })
  @ApiResponse({ status: 201, description: 'Segment created successfully' })
  async createSegment(
    @Request() req: any,
    @Body() dto: CreateSegmentDto,
  ) {
    return this.customerJourneyService.createSegment(req.user.organizationId, req.user.id, dto);
  }

  @Get('segments')
  @ApiOperation({ summary: 'Get all segments' })
  @ApiResponse({ status: 200, description: 'Segments retrieved successfully' })
  async getSegments(@Request() req: any) {
    return this.customerJourneyService.getSegments(req.user.organizationId);
  }

  @Get('segments/:id')
  @ApiOperation({ summary: 'Get a segment by ID' })
  @ApiResponse({ status: 200, description: 'Segment retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Segment not found' })
  async getSegmentById(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.getSegmentById(id, req.user.organizationId);
  }

  @Put('segments/:id')
  @ApiOperation({ summary: 'Update a segment' })
  @ApiResponse({ status: 200, description: 'Segment updated successfully' })
  @ApiResponse({ status: 404, description: 'Segment not found' })
  async updateSegment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateSegmentDto,
  ) {
    return this.customerJourneyService.updateSegment(id, req.user.organizationId, dto);
  }

  @Post('segments/:id/calculate')
  @ApiOperation({ summary: 'Calculate segment size' })
  @ApiResponse({ status: 200, description: 'Segment size calculated' })
  async calculateSegmentSize(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    const size = await this.customerJourneyService.calculateSegmentSize(id, req.user.organizationId);
    return { estimatedSize: size };
  }

  @Delete('segments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a segment' })
  @ApiResponse({ status: 204, description: 'Segment deleted successfully' })
  @ApiResponse({ status: 404, description: 'Segment not found' })
  async deleteSegment(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.deleteSegment(id, req.user.organizationId);
  }

  // ==================== A/B TESTS ====================

  @Post('ab-tests')
  @ApiOperation({ summary: 'Create a new A/B test' })
  @ApiResponse({ status: 201, description: 'A/B test created successfully' })
  async createABTest(
    @Request() req: any,
    @Body() dto: CreateABTestDto,
  ) {
    return this.customerJourneyService.createABTest(req.user.organizationId, req.user.id, dto);
  }

  @Get('ab-tests')
  @ApiOperation({ summary: 'Get A/B tests' })
  @ApiQuery({ name: 'journeyId', required: false, type: String })
  @ApiResponse({ status: 200, description: 'A/B tests retrieved successfully' })
  async getABTests(
    @Request() req: any,
    @Query('journeyId') journeyId?: string,
  ) {
    return this.customerJourneyService.getABTests(req.user.organizationId, journeyId);
  }

  @Get('ab-tests/:id')
  @ApiOperation({ summary: 'Get an A/B test by ID' })
  @ApiResponse({ status: 200, description: 'A/B test retrieved successfully' })
  @ApiResponse({ status: 404, description: 'A/B test not found' })
  async getABTestById(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.getABTestById(id, req.user.organizationId);
  }

  @Post('ab-tests/:id/start')
  @ApiOperation({ summary: 'Start an A/B test' })
  @ApiResponse({ status: 200, description: 'A/B test started successfully' })
  async startABTest(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.startABTest(id, req.user.organizationId);
  }

  @Post('ab-tests/:id/stop')
  @ApiOperation({ summary: 'Stop an A/B test' })
  @ApiResponse({ status: 200, description: 'A/B test stopped successfully' })
  async stopABTest(@Request() req: any, @Param('id') id: string) {
    return this.customerJourneyService.stopABTest(id, req.user.organizationId);
  }

  // ==================== PERSONALIZATION ====================

  @Post('journeys/:journeyId/personalization')
  @ApiOperation({ summary: 'Create a personalization rule' })
  @ApiResponse({ status: 201, description: 'Personalization rule created successfully' })
  async createPersonalizationRule(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
    @Body() dto: CreatePersonalizationRuleDto,
  ) {
    return this.customerJourneyService.createPersonalizationRule(req.user.organizationId, {
      ...dto,
      journeyId,
    });
  }

  @Get('journeys/:journeyId/personalization')
  @ApiOperation({ summary: 'Get personalization rules for a journey' })
  @ApiResponse({ status: 200, description: 'Personalization rules retrieved successfully' })
  async getPersonalizationRules(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
  ) {
    return this.customerJourneyService.getPersonalizationRules(journeyId, req.user.organizationId);
  }

  @Put('personalization/:id')
  @ApiOperation({ summary: 'Update a personalization rule' })
  @ApiResponse({ status: 200, description: 'Personalization rule updated successfully' })
  @ApiResponse({ status: 404, description: 'Personalization rule not found' })
  async updatePersonalizationRule(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdatePersonalizationRuleDto,
  ) {
    return this.customerJourneyService.updatePersonalizationRule(id, req.user.organizationId, dto);
  }

  @Delete('personalization/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a personalization rule' })
  @ApiResponse({ status: 204, description: 'Personalization rule deleted successfully' })
  @ApiResponse({ status: 404, description: 'Personalization rule not found' })
  async deletePersonalizationRule(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.customerJourneyService.deletePersonalizationRule(id, req.user.organizationId);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @ApiOperation({ summary: 'Get journey analytics' })
  @ApiResponse({ status: 200, description: 'Analytics retrieved successfully' })
  async getAnalytics(
    @Request() req: any,
    @Query() filter: AnalyticsFilterDto,
  ) {
    return this.customerJourneyService.getJourneyAnalytics(req.user.organizationId, filter);
  }

  @Get('journeys/:journeyId/step-analytics')
  @ApiOperation({ summary: 'Get step analytics for a journey' })
  @ApiQuery({ name: 'startDate', required: false, type: Date })
  @ApiQuery({ name: 'endDate', required: false, type: Date })
  @ApiResponse({ status: 200, description: 'Step analytics retrieved successfully' })
  async getStepAnalytics(
    @Request() req: any,
    @Param('journeyId') journeyId: string,
    @Query('startDate') startDate?: Date,
    @Query('endDate') endDate?: Date,
  ) {
    return this.customerJourneyService.getStepAnalytics(
      journeyId,
      req.user.organizationId,
      startDate,
      endDate,
    );
  }
}