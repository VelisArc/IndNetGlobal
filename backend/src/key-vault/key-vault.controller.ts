import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { KeyVaultService } from './services/key-vault.service';
import { KeyAlgorithm, SecretType } from './entities';

/** Narrow a client-supplied algorithm label to the KeyAlgorithm union. */
function normalizeAlgorithm(value?: string): KeyAlgorithm {
  return (Object.values(KeyAlgorithm) as string[]).includes(value ?? '')
    ? (value as KeyAlgorithm)
    : KeyAlgorithm.AES_256_GCM;
}

/** Narrow a client-supplied secret type to the SecretType union. */
function normalizeSecretType(value?: string): SecretType {
  return (Object.values(SecretType) as string[]).includes(value ?? '')
    ? (value as SecretType)
    : SecretType.API_KEY;
}

@ApiTags('key-vault')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/key-vault')
export class KeyVaultController {
  constructor(private readonly keyVaultService: KeyVaultService) {}

  /* --------------------------------------------------------------- KEYS */

  @Post('keys')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create an encryption key' })
  async createKey(@CurrentUser() user: any, @Body() body: { keyName: string; algorithm?: string }) {
    return this.keyVaultService.createKey(user.organization_id, user.sub, {
      keyName: body.keyName,
      algorithm: normalizeAlgorithm(body.algorithm),
    });
  }

  @Get('keys')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List encryption keys' })
  async listKeys(@CurrentUser() user: any) {
    return this.keyVaultService.listKeys(user.organization_id);
  }

  @Get('keys/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an encryption key metadata' })
  async getKey(@CurrentUser() user: any, @Param('id') id: string) {
    return this.keyVaultService.getKey(user.organization_id, id);
  }

  @Post('keys/:id/rotate')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Rotate an encryption key' })
  async rotateKey(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { rotationIntervalDays?: number },
  ) {
    return this.keyVaultService.rotateKey(
      user.organization_id,
      id,
      user.sub,
      { rotationIntervalDays: body.rotationIntervalDays ?? 90 },
    );
  }

  @Post('keys/:id/retire')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Retire an encryption key' })
  async retireKey(@CurrentUser() user: any, @Param('id') id: string) {
    return this.keyVaultService.retireKey(user.organization_id, id);
  }

  /* ------------------------------------------------------------- SECRETS */

  @Post('secrets')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a secret' })
  async createSecret(
    @CurrentUser() user: any,
    @Body() body: {
      secretName: string;
      secretType: string;
      value: string;
      description?: string;
    },
  ) {
    return this.keyVaultService.createSecret(user.organization_id, user.sub, {
      secretName: body.secretName,
      secretType: normalizeSecretType(body.secretType),
      value: body.value,
      description: body.description,
    });
  }

  @Get('secrets')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List secrets (metadata only)' })
  async listSecrets(@CurrentUser() user: any) {
    return this.keyVaultService.listSecrets(user.organization_id);
  }

  @Get('secrets/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a secret metadata' })
  async getSecret(@CurrentUser() user: any, @Param('id') id: string) {
    return this.keyVaultService.getSecret(user.organization_id, id);
  }

  @Get('secrets/:id/value')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Get a secret decrypted value' })
  async getSecretValue(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.keyVaultService.getSecretValue(
      user.organization_id,
      user.sub,
      id,
    );
  }

  @Post('secrets/:id/rotate')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Rotate a secret value' })
  async rotateSecret(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { newValue: string },
  ) {
    return this.keyVaultService.rotateSecret(
      user.organization_id,
      user.sub,
      id,
      { newValue: body.newValue },
    );
  }

  @Patch('secrets/:id/disable')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Disable a secret' })
  async disableSecret(@CurrentUser() user: any, @Param('id') id: string) {
    return this.keyVaultService.disableSecret(user.organization_id, id);
  }

  @Delete('secrets/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a secret' })
  async deleteSecret(@CurrentUser() user: any, @Param('id') id: string) {
    await this.keyVaultService.deleteSecret(user.organization_id, id);
    return { deleted: true };
  }

  /* ---------------------------------------------------------- ROTATION */

  @Get('keys/:id/rotations')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List key rotations' })
  async listRotations(
    @CurrentUser() user: any,
    @Param('id') keyId: string,
  ) {
    return this.keyVaultService.getRotationsForKey(user.organization_id, keyId);
  }

  /* ---------------------------------------------------------- ACCESS LOGS */

  @Get('access-logs')
  @Roles('admin', 'owner', 'viewer')
  @ApiOperation({ summary: 'List key vault access logs' })
  async listAccessLogs(
    @CurrentUser() user: any,
    @Query('limit') limit = '100',
  ) {
    return this.keyVaultService.listAccessLogs(
      user.organization_id,
      parseInt(limit, 10) || 100,
    );
  }

  /* -------------------------------------------------------------- STATS */

  @Get('stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get key vault statistics' })
  async getStats(@CurrentUser() user: any) {
    return this.keyVaultService.getStats(user.organization_id);
  }
}
