import { Injectable, Logger } from '@nestjs/common';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';

export interface MfaSetupResult {
  secret: string;
  qrCodeUrl: string;
  otpauthUrl: string;
  backupCodes: string[];
}

export interface MfaVerifyResult {
  valid: boolean;
  message?: string;
}

export interface BackupCode {
  code: string;
  used: boolean;
  usedAt?: Date;
}

@Injectable()
export class MfaService {
  private readonly logger = new Logger(MfaService.name);

  generateSecret(userId: string): string {
    return speakeasy.generateSecret({
      name: `IndNetGlobal (${userId})`,
      length: 32,
    }).base32;
  }

  async setupMfa(userId: string, orgId: string): Promise<MfaSetupResult> {
    this.logger.log(`Setting up MFA for user ${userId}`);

    const secret = this.generateSecret(userId);
    const otpauthUrl = speakeasy.otpauthURL({
      secret,
      label: `IndNetGlobal (${userId})`,
      issuer: 'IndNetGlobal',
      algorithm: 'SHA1' as any,
    });

    const qrCodeUrl = await QRCode.toDataURL(otpauthUrl);
    const backupCodes = this.generateBackupCodes();

    return {
      secret,
      qrCodeUrl,
      otpauthUrl,
      backupCodes,
    };
  }

  verifyToken(secret: string, token: string): MfaVerifyResult {
    const valid = speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token,
      window: 2,
    });

    return {
      valid,
      message: valid ? undefined : 'Invalid verification code',
    };
  }

  verifyBackupCode(code: string, backupCodes: BackupCode[]): MfaVerifyResult {
    const matchingCode = backupCodes.find((c) => c.code === code && !c.used);

    if (!matchingCode) {
      return { valid: false, message: 'Invalid or already used backup code' };
    }

    matchingCode.used = true;
    matchingCode.usedAt = new Date();

    return { valid: true };
  }

  private generateBackupCodes(): string[] {
    const codes: string[] = [];
    for (let i = 0; i < 10; i++) {
      codes.push(
        Array.from(crypto.getRandomValues(new Uint8Array(4)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join(''),
      );
    }
    return codes;
  }

  async enableMfa(userId: string, secret: string, orgId: string): Promise<void> {
    this.logger.log(`Enabling MFA for user ${userId}`);
  }

  async disableMfa(userId: string, orgId: string): Promise<void> {
    this.logger.log(`Disabling MFA for user ${userId}`);
  }

  async isMfaEnabled(userId: string): Promise<boolean> {
    return false;
  }
}