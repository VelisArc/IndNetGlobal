import { Controller, Get, Put, Param, Body, Headers, HttpException, HttpStatus } from '@nestjs/common';
import { PublicProfileService } from './public-profile.service';
import { IamService } from '../iam/iam.service.js';

@Controller('api/v1/orgs')
export class PublicProfileController {
  constructor(
    private readonly publicProfileService: PublicProfileService,
    private readonly iamService: IamService,
  ) {}

  @Get(':id')
  async getOrgProfile(@Param('id') id: string) {
    return this.publicProfileService.getOrgProfile(id);
  }

  @Put('me/profile')
  async updateOwnProfile(@Headers('authorization') authorization: string | undefined, @Body() updateData: any) {
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : authorization;
    const user = await this.iamService.getUserFromToken(token);

    if (!user?.organization?.id) {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }

    return this.publicProfileService.updateOwnProfile(user.organization.id, updateData);
  }
}
