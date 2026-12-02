import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { EsignatureService } from './services/esignature.service';
import {
  CreateSignatureRequestDto,
  SignDocumentDto,
  SignatureResponseDto,
} from './dto';
import { SignatureRequestStatus } from './entities/signature-request.entity';

@ApiTags('e-signature')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/esignature')
export class EsignatureController {
  constructor(private readonly esignService: EsignatureService) {}

  @Post('requests')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a new e-signature request' })
  @ApiResponse({ status: 201, type: SignatureResponseDto })
  async createRequest(
    @CurrentUser() user: any,
    @Body() dto: CreateSignatureRequestDto,
  ) {
    const request = await this.esignService.createSignatureRequest({
      organization_id: user.organization_id,
      userId: user.sub,
      title: dto.title,
      description: dto.description,
      documentUrl: dto.documentUrl,
      documentHash: dto.documentHash,
      signers: dto.signers.map((s) => ({
        email: s.email,
        name: s.name,
        role: s.role,
        type: s.type,
        verificationLevel: s.verificationLevel,
      })),
      fields: dto.fields,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      reminderEnabled: dto.reminderEnabled,
      reminderIntervalHours: dto.reminderIntervalHours,
    });
    return SignatureResponseDto.fromEntity(request);
  }

  @Post('requests/:id/send')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Send a draft signature request for signing' })
  async sendForSignature(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.esignService.sendForSignature(user.organization_id, id, user.sub);
  }

  @Post('requests/:id/sign')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Sign a document as a designated signer' })
  async signDocument(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: SignDocumentDto,
  ) {
    return this.esignService.signDocument({
      signatureRequestId: id,
      signerEmail: user.email,
      signatureData: dto.signatureData,
      type: dto.type,
      verificationLevel: dto.verificationLevel,
      ipAddress: dto.ipAddress,
      userAgent: dto.userAgent,
      certificateId: dto.certificateId,
    });
  }

  @Post('requests/:id/decline')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Decline to sign a document' })
  async decline(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.esignService.declineSignature(
      user.organization_id,
      id,
      user.email,
      body.reason,
    );
  }

  @Get('requests')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List e-signature requests' })
  async listRequests(
    @CurrentUser() user: any,
    @Query('status') status?: SignatureRequestStatus | 'all',
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.esignService.getRequests(user.organization_id, user.sub, {
      status: (status || 'all') as SignatureRequestStatus | 'all',
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('requests/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a single e-signature request' })
  async getRequest(@CurrentUser() user: any, @Param('id') id: string) {
    return this.esignService.getRequestById(user.organization_id, id);
  }

  @Get('requests/:id/audit')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Get audit trail for a signature request' })
  async getAudit(@CurrentUser() user: any, @Param('id') id: string) {
    return this.esignService.getAuditLogs(user.organization_id, id);
  }

  @Post('verify')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Verify a signature against a document hash' })
  async verify(@Body() body: { signatureId: string; documentHash: string }) {
    return this.esignService.verifySignature(body.signatureId, body.documentHash);
  }

  @Post('certificates')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Register a signing certificate' })
  async createCertificate(@CurrentUser() user: any, @Body() body: any) {
    return this.esignService.createSigningCertificate(
      user.organization_id,
      user.sub,
      body,
    );
  }

  @Get('certificates')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List signing certificates' })
  async listCertificates(@CurrentUser() user: any) {
    return this.esignService.getCertificates(user.organization_id);
  }

  @Patch('certificates/:id/revoke')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Revoke a signing certificate' })
  async revokeCertificate(@CurrentUser() user: any, @Param('id') id: string) {
    return this.esignService.revokeCertificate(user.organization_id, id);
  }
}
