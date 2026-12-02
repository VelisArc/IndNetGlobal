import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpStatus,
} from '@nestjs/common';
import { CustomerDataPlatformService } from './customer-data-platform.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/cdp')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CustomerDataPlatformController {
  constructor(private readonly cdpService: CustomerDataPlatformService) {}

  // ============================================================
  // Customer Profiles
  // ============================================================

  @Post('customers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async createCustomer(@Body() dto: any, @Req() req: any) {
    return this.cdpService.createCustomerProfile(
      req.user.organization_id,
      dto,
      req.user.id,
    );
  }

  @Get('customers')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async listCustomers(@Query() query: any, @Req() req: any) {
    return this.cdpService.listCustomerProfiles(req.user.organization_id, query);
  }

  @Get('customers/:id')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async getCustomer(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.cdpService.getCustomerProfile(req.user.organization_id, id);
  }

  @Get('customers/code/:code')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async getCustomerByCode(
    @Param('code') code: string,
    @Req() req: any,
  ) {
    return this.cdpService.getCustomerProfileByCode(
      req.user.organization_id,
      code,
    );
  }

  @Put('customers/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async updateCustomer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.cdpService.updateCustomerProfile(
      req.user.organization_id,
      id,
      dto,
      req.user.id,
    );
  }

  @Delete('customers/:id')
  @Roles(Role.ORG_ADMIN)
  async deleteCustomer(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.cdpService.deleteCustomerProfile(
      req.user.organization_id,
      id,
      req.user.id,
    );
    return { success: true };
  }

  // ============================================================
  // Event Tracking
  // ============================================================

  @Post('customers/:customerId/events')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async trackEvent(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.cdpService.trackEvent(
      req.user.organization_id,
      { ...dto, customer_profile_id: customerId },
      req.user.id,
    );
  }

  @Get('customers/:customerId/events')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async getCustomerEvents(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Req() req: any,
    @Query('limit') limit?: number,
  ) {
    return this.cdpService.getCustomerEvents(
      req.user.organization_id,
      customerId,
      limit || 50,
    );
  }

  // ============================================================
  // Segments
  // ============================================================

  @Post('segments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createSegment(@Body() dto: any, @Req() req: any) {
    return this.cdpService.createSegment(
      req.user.organization_id,
      dto,
      req.user.id,
    );
  }

  @Get('segments')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.VIEWER,
  )
  async listSegments(@Req() req: any) {
    return this.cdpService.listSegments(req.user.organization_id);
  }

  @Post('segments/:id/recalculate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async recalculateSegment(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.cdpService.recalculateSegment(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Get('segments/:id/members')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.VIEWER,
  )
  async getSegmentMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.cdpService.getSegmentMembers(
      req.user.organization_id,
      id,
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
    return this.cdpService.getCustomerStats(req.user.organization_id);
  }
}
