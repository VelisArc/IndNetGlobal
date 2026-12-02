import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Query,
  Param,
  UseGuards,
  Req,
} from '@nestjs/common';
import { TraceErrorsService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const teRoles = [Role.SUPER_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN];

@Controller('api/v1/private/trace-errors')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class TraceErrorsController {
  constructor(private readonly te: TraceErrorsService) {}

  @Post('traces')
  @Roles(...teRoles)
  async recordTrace(@Req() req: any, @Body() body: any) {
    return this.te.recordTrace(body);
  }

  @Get('traces')
  @Roles(...teRoles)
  async listTraces(@Query('limit') limit = '100') {
    return this.te.listTraces(parseInt(limit, 10));
  }

  @Post('errors')
  @Roles(...teRoles)
  async recordError(@Body() body: any) {
    return this.te.recordError(body);
  }

  @Get('errors')
  @Roles(...teRoles)
  async listErrors(@Query('limit') limit = '100') {
    return this.te.listErrors(parseInt(limit, 10));
  }

  @Patch('errors/:id/resolve')
  @Roles(...teRoles)
  async resolveError(@Req() req: any, @Param('id') id: string) {
    return this.te.resolveError(id, req.user?.id ?? null);
  }

  @Post('metrics')
  @Roles(...teRoles)
  async recordMetric(@Body() body: any) {
    return this.te.recordMetric(body);
  }

  @Get('metrics')
  @Roles(...teRoles)
  async listMetrics(@Query('limit') limit = '100') {
    return this.te.listMetrics(parseInt(limit, 10));
  }
}
