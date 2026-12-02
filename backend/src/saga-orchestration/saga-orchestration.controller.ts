import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { SagaOrchestrationService } from './saga-orchestration.service';
import { SagaDefinitionRegistry } from './saga-definition.registry';
import type {
  CreateSagaDto,
  SagaQuery,
  SagaStepCompleteDto,
  SagaStepFailDto,
  CompensateSagaDto,
  RetryStepDto,
} from './dto/saga.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Saga Orchestration')
@Controller('api/v1/private/saga-orchestration')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SagaOrchestrationController {
  constructor(
    private readonly service: SagaOrchestrationService,
    private readonly registry: SagaDefinitionRegistry,
  ) {}

  @Post('definitions')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  registerDefinition(@Body() body: any) {
    this.service.registerDefinition(body);
    return { registered: true, key: body.key };
  }

  @Get('definitions')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  listDefinitions() {
    return { definitions: this.registry.list() };
  }

  @Get('definitions/:key')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  getDefinition(@Param('key') key: string) {
    return this.service.getDefinition(key);
  }

  @Post()
  @Roles('owner', 'admin', 'procurement_manager', 'operations_manager')
  @ApiResponse({ status: 201 })
  async createSaga(@CurrentUser() user: User, @Body() dto: CreateSagaDto) {
    return this.service.createSaga(user.organization_id, { ...dto, created_by: user.id });
  }

  @Post(':id/run')
  @Roles('owner', 'admin', 'procurement_manager', 'operations_manager')
  @ApiResponse({ status: 200 })
  async runSaga(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.runSaga(id, user.organization_id, user.id);
  }

  @Get()
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'definition_key', required: false })
  @ApiQuery({ name: 'entity_type', required: false })
  @ApiQuery({ name: 'entity_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSagas(@CurrentUser() user: User, @Query() query: SagaQuery) {
    return this.service.listSagas(user.organization_id, query);
  }

  @Get(':id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async getSaga(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getSaga(id, user.organization_id);
  }

  @Get('summary')
  @Roles('owner', 'admin', 'member', 'viewer', 'executive')
  @ApiResponse({ status: 200 })
  async summary(@CurrentUser() user: User) {
    return this.service.getSummary(user.organization_id);
  }

  @Post('steps/complete')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiResponse({ status: 200 })
  async completeStep(@CurrentUser() user: User, @Body() dto: SagaStepCompleteDto) {
    return this.service.completeStep(dto.saga_id, user.organization_id, dto, user.id);
  }

  @Post('steps/fail')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiResponse({ status: 200 })
  async failStep(@CurrentUser() user: User, @Body() dto: SagaStepFailDto) {
    return this.service.failStep(dto.saga_id, user.organization_id, dto, user.id);
  }

  @Post('steps/retry')
  @Roles('owner', 'admin', 'operations_manager')
  @ApiResponse({ status: 200 })
  async retryStep(@CurrentUser() user: User, @Body() dto: RetryStepDto) {
    return this.service.retryStep(dto, user.organization_id, user.id);
  }

  @Post('compensate')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async compensate(@CurrentUser() user: User, @Body() dto: CompensateSagaDto) {
    return this.service.compensateSaga(dto.saga_id, user.organization_id, dto.from_step, user.id, dto.reason);
  }
}
