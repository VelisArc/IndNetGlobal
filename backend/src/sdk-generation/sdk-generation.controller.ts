import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Req,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { SdkGenerationService } from './sdk-generation.service';
import { SdkGenerationJob } from './entities/sdk-generation-job.entity';

const ADMIN_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

const READ_ROLES = [
  ...ADMIN_ROLES,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

@Controller('api/v1/private/sdk-generation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SdkGenerationController {
  constructor(private readonly sdk: SdkGenerationService) {}

  @Get('jobs')
  @Roles(...READ_ROLES)
  listJobs(@Req() req: any): Promise<SdkGenerationJob[]> {
    return this.sdk.listJobs(req.user.organization_id);
  }

  @Post('jobs')
  @Roles(...ADMIN_ROLES)
  generate(@Req() req: any, @Body() body: any): Promise<SdkGenerationJob> {
    return this.sdk.generate({
      organization_id: req.user.organization_id,
      created_by: req.user?.id ?? null,
      spec_url: body.spec_url,
      format: body.format,
    });
  }

  @Get('jobs/:id')
  @Roles(...READ_ROLES)
  getJob(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<SdkGenerationJob> {
    return this.sdk.getJob(id, req.user.organization_id);
  }

  @Get('jobs/:id/download')
  @Roles(...READ_ROLES)
  async download(@Req() req: any, @Param('id') id: string) {
    const job = await this.sdk.getJob(id, req.user.organization_id);
    if (job.status !== 'completed') {
      throw new NotFoundException('SDK is not ready yet');
    }
    const files = job.files || {};
    const fileName = Object.keys(files)[0] || 'indnetglobal-sdk.ts';
    const content = files[fileName] || '';
    return {
      fileName,
      content,
      download_url: job.download_url,
    };
  }
}
