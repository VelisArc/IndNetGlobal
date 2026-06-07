import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { appConfig } from '../config/app.config';

export interface JwtPayload {
  sub: string;
  email: string;
  organization_id: string;
  role: string;
  permissions?: string[];
  session_id?: string;
}

export interface JwtTokenPair {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: 'Bearer';
}

@Injectable()
export class JwtUtil {
  constructor(private readonly jwtService: JwtService) {}

  generateAccessToken(payload: JwtPayload): string {
    return this.jwtService.sign(payload as any, {
      secret: appConfig.jwtSecret,
      expiresIn: appConfig.jwtExpiresIn as any,
    });
  }

  generateRefreshToken(payload: JwtPayload): string {
    return this.jwtService.sign(payload as any, {
      secret: appConfig.jwtRefreshSecret,
      expiresIn: appConfig.jwtRefreshExpiresIn as any,
    });
  }

  generateTokenPair(
    payload: JwtPayload,
    additionalData: Record<string, any> = {},
  ): JwtTokenPair {
    const accessPayload = { ...payload, session_id: additionalData.session_id ?? payload.session_id };
    return {
      access_token: this.generateAccessToken(accessPayload),
      refresh_token: this.generateRefreshToken(payload),
      expires_in: this.parseExpiry(appConfig.jwtExpiresIn),
      token_type: 'Bearer',
    };
  }

  verifyAccessToken(token: string): JwtPayload {
    return this.jwtService.verify(token, { secret: appConfig.jwtSecret });
  }

  verifyRefreshToken(token: string): JwtPayload {
    return this.jwtService.verify(token, {
      secret: appConfig.jwtRefreshSecret,
    });
  }

  generateResetToken(userId: string, email: string): string {
    return this.jwtService.sign(
      { sub: userId, email, type: 'password-reset' } as any,
      { secret: appConfig.jwtSecret, expiresIn: '10m' as any },
    );
  }

  verifyResetToken(token: string): { sub: string; email: string; type: string } {
    return this.jwtService.verify(token, { secret: appConfig.jwtSecret }) as any;
  }

  private parseExpiry(expiry: string): number {
    const match = expiry.match(/(\d+)([smhd])/);
    if (!match) return 900;
    const num = parseInt(match[1], 10);
    switch (match[2]) {
      case 's':
        return num;
      case 'm':
        return num * 60;
      case 'h':
        return num * 3600;
      case 'd':
        return num * 86400;
      default:
        return 900;
    }
  }
}
