import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  UseGuards,
  Req,
  ParseUUIDPipe,
} from '@nestjs/common';
import { FeatureExperimentsService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const feRoles = [Role.SUPER_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN];

@Controller('api/v1/private/feature-experiments')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FeatureExperimentsController {
  constructor(private readonly fe: FeatureExperimentsService) {}

  @Get('flags')
  @Roles(...feRoles)
  async flags() {
    return this.fe.listFlags();
  }

  @Post('flags')
  @Roles(...feRoles)
  async createFlag(@Req() req: any, @Body() body: any) {
    return this.fe.createFlag(body, req.user.id);
  }

  @Patch('flags/:id')
  @Roles(...feRoles)
  async updateFlag(@Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.fe.updateFlag(id, body);
  }

  @Delete('flags/:id')
  @Roles(...feRoles)
  async deleteFlag(@Param('id', ParseUUIDPipe) id: string) {
    await this.fe.deleteFlag(id);
    return { deleted: true };
  }

  @Get('flags/:key/enabled')
  @Roles(...feRoles)
  async isEnabled(
    @Param('key') key: string,
    @Query('org') org?: string,
    @Query('roles') roles?: string,
  ) {
    const roleList = roles ? roles.split(',') : [];
    return { enabled: await this.fe.isEnabled(key, org, roleList) };
  }

  @Get('experiments')
  @Roles(...feRoles)
  async experiments() {
    return this.fe.listExperiments();
  }

  @Post('experiments')
  @Roles(...feRoles)
  async createExperiment(@Req() req: any, @Body() body: any) {
    return this.fe.createExperiment(body, req.user.id);
  }

  @Post('events')
  @Roles(...feRoles)
  async recordEvent(@Body() body: any) {
    return this.fe.recordEvent(body);
  }
}
