import { JwtPayload } from '../types/auth.types';
import { User } from '../../iam/entities/user.entity';

export interface EmailVerificationPayload {
  userId: string;
  email: string;
  token: string;
  expiresAt: Date;
}

export interface PasswordResetPayload {
  userId: string;
  token: string;
  expiresAt: Date;
}

export interface InvitationPayload {
  invitationId: string;
  organizationId: string;
  email: string;
  role: string;
  token: string;
  expiresAt: Date;
}
