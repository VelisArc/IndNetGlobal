import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { appConfig } from '../config/app.config';
import { JwtPayload } from '../auth/types/auth.types';
export type { JwtPayload };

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

  generateRefreshToken(
    payload: JwtPayload,
    expiresIn: string = appConfig.jwtRefreshExpiresIn,
  ): string {
    return this.jwtService.sign(payload as any, {
      secret: appConfig.jwtRefreshSecret,
      expiresIn: expiresIn as any,
    });
  }

  generateTokenPair(
    payload: JwtPayload,
    additionalData: {
      session_id?: string;
      refresh_expires_in?: string;
    } = {},
  ): JwtTokenPair {
    const sessionId = additionalData.session_id ?? payload.session_id;
    const accessPayload = {
      ...payload,
      session_id: sessionId,
    };
    // The refresh token must carry the same session binding as the access
    // token, otherwise refresh-token rotation cannot validate the session.
    const refreshPayload = {
      ...payload,
      session_id: sessionId,
    };
    return {
      access_token: this.generateAccessToken(accessPayload),
      refresh_token: this.generateRefreshToken(
        refreshPayload,
        additionalData.refresh_expires_in,
      ),
      expires_in: this.parseExpiry(appConfig.jwtExpiresIn),
      token_type: 'Bearer',
    };
  }

  /** Seconds until an arbitrary expiry expression (`30d`, `12h`, ...). */
  expiryToSeconds(expiry: string): number {
    return this.parseExpiry(expiry);
  }

  verifyAccessToken(token: string): JwtPayload {
    return this.jwtService.verify(token, { secret: appConfig.jwtSecret });
  }

  verifyRefreshToken(token: string): JwtPayload {
    return this.jwtService.verify(token, {
      secret: appConfig.jwtRefreshSecret,
    });
  }

  generateResetToken(userId: string, email: string, jti: string): string {
    return this.jwtService.sign(
      { sub: userId, email, type: 'password-reset', jti } as any,
      { secret: appConfig.jwtSecret, expiresIn: '10m' as any },
    );
  }

  verifyResetToken(token: string): {
    sub: string;
    email: string;
    type: string;
    jti: string;
  } {
    return this.jwtService.verify(token, {
      secret: appConfig.jwtSecret,
    });
  }

  /**
   * Proof that the emailed code was entered for this pending registration.
   * Scoped to the pending row (`sub`/`jti`) so it can be replayed for exactly
   * one account-creation call and for no other email address.
   */
  generateRegistrationToken(pendingId: string, email: string): string {
    return this.jwtService.sign(
      { sub: pendingId, email, type: 'registration', jti: pendingId } as any,
      { secret: appConfig.jwtSecret, expiresIn: '30m' as any },
    );
  }

  verifyRegistrationToken(token: string): {
    sub: string;
    email: string;
    type: string;
    jti: string;
  } {
    return this.jwtService.verify(token, {
      secret: appConfig.jwtSecret,
    });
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
