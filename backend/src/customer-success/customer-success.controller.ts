import {
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Put,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { CustomerSuccessService } from './customer-success.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/customer-success')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CustomerSuccessController {
  constructor(private readonly csService: CustomerSuccessService) {}

  @Get('summary')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async getSummary(@Req() req: any) {
    return this.csService.getCustomersSummary(req.user.organization_id);
  }

  @Get()
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async listCustomers(@Query() query: any, @Req() req: any) {
    return this.csService.listCustomers(req.user.organization_id, query);
  }

  @Post()
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER, Role.OWNER, Role.WORKSPACE_OWNER)
  async createCustomer(@Body() dto: any, @Req() req: any) {
    return this.csService.createCustomer(req.user.organization_id, dto, req.user.id);
  }

  @Patch(':id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER, Role.OWNER, Role.WORKSPACE_OWNER)
  async updateCustomer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.csService.updateCustomer(req.user.organization_id, id, dto, req.user.id);
  }

  @Delete(':id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  async deleteCustomer(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.csService.deleteCustomer(req.user.organization_id, id);
  }

  // ============================================================
  // Customer Health
  // ============================================================

  @Post('health')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async upsertHealth(@Body() dto: any, @Req() req: any) {
    return this.csService.upsertCustomerHealth(
      req.user.organization_id,
      dto,
      req.user.id,
    );
  }

  @Get('health/:customerId')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async getHealth(
    @Param('customerId') customerId: string,
    @Req() req: any,
  ) {
    return this.csService.getCustomerHealth(req.user.organization_id, customerId);
  }

  @Get('health')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async listHealth(@Query() query: any, @Req() req: any) {
    return this.csService.listCustomerHealth(req.user.organization_id, query);
  }

  // ============================================================
  // Success Tasks
  // ============================================================

  @Post('tasks')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async createTask(@Body() dto: any, @Req() req: any) {
    return this.csService.createTask(req.user.organization_id, dto, req.user.id);
  }

  @Get('tasks')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.VIEWER,
  )
  async listTasks(@Query() query: any, @Req() req: any) {
    return this.csService.listTasks(req.user.organization_id, query);
  }

  @Put('tasks/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async updateTask(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.csService.updateTask(req.user.organization_id, id, dto, req.user.id);
  }

  // ============================================================
  // Health Checks
  // ============================================================

  @Post('health-checks')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async createHealthCheck(@Body() dto: any, @Req() req: any) {
    return this.csService.createHealthCheck(req.user.organization_id, dto, req.user.id);
  }

  @Get('health-checks')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.VIEWER,
  )
  async getHealthChecks(
    @Req() req: any,
    @Query('customerId') customerId?: string,
    @Query('limit') limit?: number,
  ) {
    return this.csService.getHealthChecks(
      req.user.organization_id,
      customerId,
      limit || 50,
    );
  }

  // ============================================================
  // Stats
  // ============================================================

  @Get('stats')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.VIEWER,
  )
  async getStats(@Req() req: any) {
    return this.csService.getCustomerSuccessStats(req.user.organization_id);
  }
}
