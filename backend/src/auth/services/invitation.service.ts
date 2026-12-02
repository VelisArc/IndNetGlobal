import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';

import { appConfig } from '../../config/app.config';
import { Invitation } from '../entities/invitation.entity';
import { User } from '../../iam/entities/user.entity';

export interface InvitationService {
  invite(
    organizationId: string,
    invitedByUserId: string,
    email: string,
    role: string,
    teamId?: string,
    message?: string,
  ): Promise<Invitation>;
  accept(invitationId: string, userId: string): Promise<void>;
  revoke(invitationId: string, organization_id: string): Promise<void>;
  getPendingByOrg(organizationId: string): Promise<Invitation[]>;
}

@Injectable()
export class InvitationService {
  private readonly logger = new Logger(InvitationService.name);

  constructor(
    @InjectRepository(Invitation)
    private readonly invitationRepo: Repository<Invitation>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async invite(
    organizationId: string,
    invitedByUserId: string,
    email: string,
    role: string,
    teamId?: string,
    message?: string,
  ): Promise<Invitation> {
    const normalizedEmail = email.toLowerCase();

    // Check if user already in org
    const existingUser = await this.userRepo.findOne({
      where: { email: normalizedEmail, organization_id: organizationId },
    });
    if (existingUser) {
      throw new ConflictException(
        'User is already a member of this organization',
      );
    }

    // Check for existing pending invitation
    const existingInvite = await this.invitationRepo.findOne({
      where: {
        organization_id: organizationId,
        email: normalizedEmail,
        status: 'pending',
      },
    });
    if (existingInvite) {
      throw new ConflictException(
        'An invitation already exists for this email',
      );
    }

    const expiresAt = new Date();
    expiresAt.setDate(
      expiresAt.getDate() + appConfig.invitationTokenExpiryDays,
    );

    const invitation = this.invitationRepo.create({
      organization_id: organizationId,
      invited_by_user_id: invitedByUserId,
      email: normalizedEmail,
      role,
      team_id: teamId,
      token: crypto.randomUUID(),
      status: 'pending',
      expires_at: expiresAt,
    });

    const saved = await this.invitationRepo.save(invitation);
    this.logger.log(`Invitation created: ${saved.id} for ${normalizedEmail}`);

    return saved;
  }

  async revoke(invitationId: string, organization_id: string): Promise<void> {
    const invitation = await this.invitationRepo.findOne({
      where: {
        id: invitationId,
        organization_id: organization_id,
        status: 'pending',
      },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    await this.invitationRepo.delete(invitationId);
    this.logger.log(`Invitation revoked: ${invitationId}`);
  }

  async getPendingByOrg(organizationId: string): Promise<Invitation[]> {
    return this.invitationRepo.find({
      where: { organization_id: organizationId, status: 'pending' },
      order: { created_at: 'DESC' },
    });
  }

  async markAccepted(
    invitationId: string,
    acceptedByUserId: string,
  ): Promise<Invitation> {
    const invitation = await this.invitationRepo.findOne({
      where: { id: invitationId },
    });
    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }
    invitation.status = 'accepted';
    invitation.accepted_at = new Date();
    invitation.accepted_by_user_id = acceptedByUserId;
    return this.invitationRepo.save(invitation);
  }

  /** Interface-compatible alias used by callers that only need the side effect. */
  async accept(invitationId: string, userId: string): Promise<void> {
    await this.markAccepted(invitationId, userId);
  }

  async cleanupExpired(): Promise<number> {
    const now = new Date();
    const expired = await this.invitationRepo.find({
      where: { status: 'pending', expires_at: LessThan(now) },
    });

    for (const inv of expired) {
      inv.status = 'expired';
      await this.invitationRepo.save(inv);
    }

    this.logger.log(`Cleaned up ${expired.length} expired invitations`);
    return expired.length;
  }
}

// Helper import
import { LessThan } from 'typeorm';
