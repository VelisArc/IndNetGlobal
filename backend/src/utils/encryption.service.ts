import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { decryptAES, encryptAES } from './crypto.util';

@Injectable()
export class EncryptionService {
  constructor(private readonly configService: ConfigService) {}

  encrypt(value: string): string {
    return encryptAES(value, this.getKey());
  }

  decrypt(value: string): string {
    return decryptAES(value, this.getKey());
  }

  private getKey(): string {
    const key =
      this.configService.get<string>('DATA_ENCRYPTION_KEY') ??
      this.configService.get<string>('CREDENTIAL_ENCRYPTION_KEY');
    if (!key || key.trim().length < 32) {
      throw new Error('Set DATA_ENCRYPTION_KEY to a random secret of at least 32 characters');
    }
    return key;
  }
}
