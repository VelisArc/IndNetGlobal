import { Controller, Get, Put, Param, Body, Request } from '@nestjs/common';
import { PublicProfileService } from './public-profile.service';

@Controller('api/v1/orgs')
export class PublicProfileController {
  constructor(private readonly publicProfileService: PublicProfileService) {}

  @Get(':id')
  async getOrgProfile(@Param('id') id: string) {
    return this.publicProfileService.getOrgProfile(id);
  }

  // To do: Add proper authentication guard
  @Put('me/profile')
  async updateOwnProfile(@Request() req: any, @Body() updateData: any) {
    // For now we mock the orgId or assume it's passed in the body since auth is mocked/missing
    const orgId = req.body.orgId || "mock-org-id";
    return this.publicProfileService.updateOwnProfile(orgId, updateData);
  }
}
