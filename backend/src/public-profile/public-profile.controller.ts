import {
  Controller,
  Get,
  Put,
  Post,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  NotFoundException,
  ParseUUIDPipe,
  StreamableFile,
  Header,
} from '@nestjs/common';
import { PublicProfileService } from './public-profile.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  PLATFORM_AUDIT_ROLES,
  PLATFORM_SUPPORT_ROLES,
} from '../admin/platform-team.constants';
import { Public } from '../auth/decorators/public.decorator';
import { parsePagination } from '../utils/validation.util';
import { ApiForbiddenResponse, ApiOperation } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  IMAGE_EXTENSIONS,
  validateUploadedFile,
} from '../utils/upload-validation.util';
import {
  AddAddressDto,
  AddCertificationDto,
  AddContactDto,
  ReviewVerificationDto,
  SubmitReviewDto,
  SubmitVerificationDto,
  UploadDocumentDto,
  RespondToReviewDto,
} from './dto';
import { requireFields, requireString } from '../utils/validation.util';

@Controller('api/v1')
export class PublicProfileController {
  constructor(private readonly publicProfileService: PublicProfileService) {}

  // ============================================================
  // Public Profile Endpoints
  // ============================================================

  @Public()
  @Get('orgs/:id')
  async getOrgProfile(@Param('id', ParseUUIDPipe) id: string) {
    const profile = await this.publicProfileService.getProfile(id, true);
    if (!profile) throw new NotFoundException('Company profile not found');
    return profile;
  }

  @Public()
  @Get('suppliers')
  async searchSuppliers(@Query() query: any) {
    const paging = parsePagination(query);
    return this.publicProfileService.searchSuppliers({
      q: query.q,
      category: query.category,
      location: query.location,
      verification_status: query.verification_status,
      min_rating: query.min_rating ? parseFloat(query.min_rating) : undefined,
      type: query.type,
      has_certification: query.has_certification === 'true',
      page: paging.page,
      limit: paging.limit,
      sort_by: query.sort_by,
      sort_order: query.sort_order,
    });
  }

  // Public API aliases keep `/public/*` consistent across discovery endpoints
  // (catalog and organizations already live under that prefix).
  @Public()
  @Get('public/suppliers')
  async searchSuppliersPublic(@Query() query: any) {
    return this.searchSuppliers(query);
  }

  @Public()
  @Get('public/suppliers/search')
  async searchSuppliersPublicAlias(@Query() query: any) {
    return this.searchSuppliersAlias(query);
  }

  @Public()
  @Get('suppliers/search')
  async searchSuppliersAlias(@Query() query: any) {
    const paging = parsePagination(query);
    return this.publicProfileService.searchSuppliers({
      q: query.search || query.q,
      category: query.category,
      location: query.location,
      verification_status: query.verification_status,
      page: paging.page,
      limit: paging.limit,
      sort_by: query.sort_by,
      sort_order: query.sort_order,
    });
  }

  @Public()
  @Get('suppliers/:id')
  async getSupplier(@Param('id', ParseUUIDPipe) id: string) {
    const supplier = await this.publicProfileService.getSupplierDiscovery(id);
    if (!supplier) {
      throw new NotFoundException('Supplier profile not found');
    }
    return supplier;
  }

  @Post('orgs/:id/review')
  @UseGuards(JwtAuthGuard)
  async submitReview(
    @Param('id', ParseUUIDPipe) orgId: string,
    @Body() body: SubmitReviewDto,
    @Req() req: any,
  ) {
    // Reviews require an authenticated account; they are held for moderation
    // so ratings cannot be manipulated by anonymous spam.
    return this.publicProfileService.submitReview(orgId, body, req.user.id);
  }

  @Public()
  @Get('orgs/:id/reviews')
  async getReviews(@Param('id', ParseUUIDPipe) orgId: string) {
    return this.publicProfileService.getReviews(orgId);
  }

  // ============================================================
  // Own Profile
  // ============================================================

  @Get('me/profile')
  @UseGuards(JwtAuthGuard)
  async getOwnProfile(@Req() req: any) {
    return this.publicProfileService.getProfile(req.user.organization_id);
  }

  @Get('me/profile/setup-status')
  @UseGuards(JwtAuthGuard)
  async getOwnProfileSetupStatus(@Req() req: any) {
    return this.publicProfileService.getOwnProfileSetupStatus(
      req.user.organization_id,
    );
  }

  @Put('me/profile')
  @UseGuards(JwtAuthGuard)
  async updateOwnProfile(@Body() body: any, @Req() req: any) {
    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      throw new BadRequestException('At least one profile field is required');
    }
    return this.publicProfileService.upsertOwnProfile(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Post('me/profile/logo')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 2 * 1024 * 1024, // 2MB limit
      },
      fileFilter: (_req: any, file: any, cb: any) => {
        const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
        if (!allowed.includes(file.mimetype)) {
          return cb(
            new BadRequestException(
              'Logo must be a PNG, JPEG, WEBP or GIF image',
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadLogo(@UploadedFile() file: any, @Req() req: any) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    await validateUploadedFile(file, {
      allowedExtensions: IMAGE_EXTENSIONS,
      maxBytes: 2 * 1024 * 1024,
    });
    return this.publicProfileService.saveCompanyLogo(
      req.user.organization_id,
      file,
    );
  }

  @Get('public/organizations/:organizationId/logo')
  @Public()
  @Header('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600')
  async getCompanyLogo(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
  ) {
    const logo = await this.publicProfileService.getCompanyLogo(organizationId);
    if (!logo) throw new NotFoundException('Company logo not found');
    return new StreamableFile(logo.buffer, {
      type: logo.mimeType,
      disposition: 'inline',
      length: logo.buffer.length,
    });
  }

  /**
   * Normalised identity for any partner organisation so the UI can open a
   * company profile or a personal account profile without guessing from a 404.
   */
  @Public()
  @Get('public/orgs/:id/identity')
  async getOrgIdentity(@Param('id', ParseUUIDPipe) id: string) {
    const identity = await this.publicProfileService.getOrgIdentity(id);
    if (!identity) throw new NotFoundException('Profile not found');
    return identity;
  }

  @Public()
  @Get('public/users/:id')
  @ApiOperation({
    summary: 'Public identity card (no contact details)',
    description:
      'Anonymous projection used by chat and connection cards: display name, headline/role, department, city/country, organisation name, member-since and verification state. Email, phone and exact coordinates are never returned.',
  })
  async getPublicUser(@Param('id', ParseUUIDPipe) id: string) {
    const user = await this.publicProfileService.getPublicUser(id);
    if (!user) throw new NotFoundException('User profile not found');
    return user;
  }

  @Put('me/profile/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async updateStatus(@Body() body: { status: string }, @Req() req: any) {
    const status = requireString(body?.status, 'status', {
      required: true,
      max: 20,
    });
    if (!['draft', 'active'].includes(status)) {
      throw new BadRequestException('status must be draft or active');
    }
    return this.publicProfileService.updateStatus(
      req.user.organization_id,
      status,
      req.user.id,
    );
  }

  @Get('me/profile/reviews')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async getReviewsForModeration(@Req() req: any) {
    return this.publicProfileService.getReviewsForModeration(
      req.user.organization_id,
    );
  }

  @Put('me/profile/reviews/:reviewId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async moderateReview(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body()
    body: {
      approve?: boolean;
      approved?: boolean;
      is_approved?: boolean;
    },
    @Req() req: any,
  ) {
    const decision = body?.approve ?? body?.approved ?? body?.is_approved;
    if (typeof decision !== 'boolean') {
      throw new BadRequestException(
        'A boolean "approve" field is required to moderate a review',
      );
    }
    return this.publicProfileService.moderateReview(
      req.user.organization_id,
      reviewId,
      decision,
      req.user.id,
    );
  }

  @Put('me/profile/reviews/:reviewId/response')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async respondToReview(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: RespondToReviewDto,
    @Req() req: any,
  ) {
    return this.publicProfileService.respondToReview(
      req.user.organization_id,
      reviewId,
      body.response_text,
      req.user.id,
    );
  }

  // ============================================================
  // Address Management
  // ============================================================

  @Get('me/profile/addresses')
  @UseGuards(JwtAuthGuard)
  async getAddresses(@Req() req: any) {
    return this.publicProfileService.getAddresses(req.user.organization_id);
  }

  @Post('me/profile/addresses')
  @UseGuards(JwtAuthGuard)
  async addAddress(@Body() body: AddAddressDto, @Req() req: any) {
    return this.publicProfileService.addAddress(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('me/profile/addresses/:addressId')
  @UseGuards(JwtAuthGuard)
  async updateAddress(
    @Param('addressId', ParseUUIDPipe) addressId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.publicProfileService.updateAddress(
      req.user.organization_id,
      addressId,
      body,
      req.user.id,
    );
  }

  @Delete('me/profile/addresses/:addressId')
  @UseGuards(JwtAuthGuard)
  async deleteAddress(
    @Param('addressId', ParseUUIDPipe) addressId: string,
    @Req() req: any,
  ) {
    return this.publicProfileService.deleteAddress(
      req.user.organization_id,
      addressId,
      req.user.id,
    );
  }

  // ============================================================
  // Contact Management
  // ============================================================

  @Get('me/profile/contacts')
  @UseGuards(JwtAuthGuard)
  async getContacts(@Req() req: any) {
    return this.publicProfileService.getContacts(req.user.organization_id);
  }

  @Post('me/profile/contacts')
  @UseGuards(JwtAuthGuard)
  async addContact(@Body() body: AddContactDto, @Req() req: any) {
    return this.publicProfileService.addContact(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('me/profile/contacts/:contactId')
  @UseGuards(JwtAuthGuard)
  async updateContact(
    @Param('contactId', ParseUUIDPipe) contactId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.publicProfileService.updateContact(
      req.user.organization_id,
      contactId,
      body,
      req.user.id,
    );
  }

  @Delete('me/profile/contacts/:contactId')
  @UseGuards(JwtAuthGuard)
  async deleteContact(
    @Param('contactId', ParseUUIDPipe) contactId: string,
    @Req() req: any,
  ) {
    return this.publicProfileService.deleteContact(
      req.user.organization_id,
      contactId,
      req.user.id,
    );
  }

  // ============================================================
  // Certification Management
  // ============================================================

  @Get('me/profile/certifications')
  @UseGuards(JwtAuthGuard)
  async getCertifications(@Req() req: any) {
    return this.publicProfileService.getCertifications(
      req.user.organization_id,
    );
  }

  @Post('me/profile/certifications')
  @UseGuards(JwtAuthGuard)
  async addCertification(@Body() body: AddCertificationDto, @Req() req: any) {
    return this.publicProfileService.addCertification(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('me/profile/certifications/:certId')
  @UseGuards(JwtAuthGuard)
  async updateCertification(
    @Param('certId', ParseUUIDPipe) certId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.publicProfileService.updateCertification(
      req.user.organization_id,
      certId,
      body,
      req.user.id,
    );
  }

  @Delete('me/profile/certifications/:certId')
  @UseGuards(JwtAuthGuard)
  async deleteCertification(
    @Param('certId', ParseUUIDPipe) certId: string,
    @Req() req: any,
  ) {
    return this.publicProfileService.deleteCertification(
      req.user.organization_id,
      certId,
      req.user.id,
    );
  }

  // ============================================================
  // Document Management
  // ============================================================

  @Get('me/profile/documents')
  @UseGuards(JwtAuthGuard)
  async getDocuments(@Req() req: any) {
    return this.publicProfileService.getDocuments(req.user.organization_id);
  }

  @Post('me/profile/documents')
  @UseGuards(JwtAuthGuard)
  async uploadDocument(@Body() body: UploadDocumentDto, @Req() req: any) {
    return this.publicProfileService.uploadDocument(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Delete('me/profile/documents/:docId')
  @UseGuards(JwtAuthGuard)
  async deleteDocument(
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: any,
  ) {
    return this.publicProfileService.deleteDocument(
      req.user.organization_id,
      docId,
      req.user.id,
    );
  }

  // ============================================================
  // Product Specialization Management
  // ============================================================

  @Get('me/profile/specializations')
  @UseGuards(JwtAuthGuard)
  async getSpecializations(@Req() req: any) {
    return this.publicProfileService.getSpecializations(
      req.user.organization_id,
    );
  }

  @Post('me/profile/specializations')
  @UseGuards(JwtAuthGuard)
  async addSpecialization(@Body() body: any, @Req() req: any) {
    requireFields(body, ['category_name']);
    requireString(body.category_name, 'category_name', {
      min: 1,
      max: 200,
    });
    return this.publicProfileService.addSpecialization(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('me/profile/specializations/:specId')
  @UseGuards(JwtAuthGuard)
  async updateSpecialization(
    @Param('specId', ParseUUIDPipe) specId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.publicProfileService.updateSpecialization(
      req.user.organization_id,
      specId,
      body,
      req.user.id,
    );
  }

  @Delete('me/profile/specializations/:specId')
  @UseGuards(JwtAuthGuard)
  async deleteSpecialization(
    @Param('specId', ParseUUIDPipe) specId: string,
    @Req() req: any,
  ) {
    return this.publicProfileService.deleteSpecialization(
      req.user.organization_id,
      specId,
      req.user.id,
    );
  }

  // ============================================================
  // Capability Management
  // ============================================================

  @Get('me/profile/capabilities')
  @UseGuards(JwtAuthGuard)
  async getCapabilities(@Req() req: any) {
    return this.publicProfileService.getCapabilities(req.user.organization_id);
  }

  @Post('me/profile/capabilities')
  @UseGuards(JwtAuthGuard)
  async addCapability(@Body() body: any, @Req() req: any) {
    requireFields(body, ['name', 'category']);
    requireString(body.name, 'name', { min: 1, max: 200 });
    requireString(body.category, 'category', { min: 1, max: 100 });
    return this.publicProfileService.addCapability(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('me/profile/capabilities/:capId')
  @UseGuards(JwtAuthGuard)
  async updateCapability(
    @Param('capId', ParseUUIDPipe) capId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.publicProfileService.updateCapability(
      req.user.organization_id,
      capId,
      body,
      req.user.id,
    );
  }

  @Delete('me/profile/capabilities/:capId')
  @UseGuards(JwtAuthGuard)
  async deleteCapability(
    @Param('capId', ParseUUIDPipe) capId: string,
    @Req() req: any,
  ) {
    return this.publicProfileService.deleteCapability(
      req.user.organization_id,
      capId,
      req.user.id,
    );
  }

  // ============================================================
  // Verification
  // ============================================================

  @Post('me/profile/verify')
  @UseGuards(JwtAuthGuard)
  async submitVerification(
    @Body() body: SubmitVerificationDto,
    @Req() req: any,
  ) {
    // Typed DTO: with `body: any` the global ValidationPipe could not run, so an
    // empty payload reached a NOT NULL column and returned HTTP 500.
    return this.publicProfileService.submitVerification(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Get('me/profile/verification')
  @UseGuards(JwtAuthGuard)
  async getVerificationStatus(@Req() req: any) {
    return this.publicProfileService.getVerificationStatus(
      req.user.organization_id,
    );
  }

  @Get('verifications')
  @UseGuards(JwtAuthGuard, RolesGuard)
  // Reviewers (support) must be able to see the queue they are allowed to
  // decide; auditors keep read access without decision rights.
  @Roles(...new Set([...PLATFORM_AUDIT_ROLES, ...PLATFORM_SUPPORT_ROLES]))
  @ApiOperation({
    summary: 'List verification cases (platform-scoped keys only)',
    description:
      'Cross-tenant KYC review queue. Requires a platform-scoped API key with the verifications:read scope; workspace keys are rejected with 403 even when they hold every workspace scope. Workspace integrations that only need their own organisation status should call GET /api/v1/me/profile/verification instead.',
  })
  @ApiForbiddenResponse({
    description:
      'A workspace-scoped key was supplied. Use a platform-scoped key with verifications: read;',
  })
  async listVerifications(
    @Query('status')
    status?: 'pending' | 'in_review' | 'approved' | 'rejected',
  ) {
    return this.publicProfileService.listPendingVerifications(status);
  }

  @Get('verifications/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...new Set([...PLATFORM_AUDIT_ROLES, ...PLATFORM_SUPPORT_ROLES]))
  @ApiOperation({
    summary: 'Read one verification case (platform-scoped keys only)',
    description:
      'Requires a platform-scoped API key with verifications: read; Workspace keys receive 403 by design; use GET /api/v1/me/profile/verification for the caller organisation.',
  })
  @ApiForbiddenResponse({
    description:
      'A workspace-scoped key was supplied. Use a platform-scoped key with verifications: read;',
  })
  async getVerification(@Param('id', ParseUUIDPipe) id: string) {
    return this.publicProfileService.getVerificationCase(id);
  }

  @Post('verifications/:id/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...PLATFORM_SUPPORT_ROLES)
  async reviewVerification(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewVerificationDto,
    @Req() req: any,
  ) {
    return this.publicProfileService.reviewVerification(
      id,
      body.status,
      body.notes ?? '',
      req.user.id,
    );
  }
}
