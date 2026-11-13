import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { appConfig } from '../../config/app.config';

@Injectable()
export class CryptoService {
  private readonly logger = new Logger(CryptoService.name);

  encrypt(text: string, key?: string): string {
    const encryptionKey =
      key ||
      crypto
        .createHash('sha256')
        .update(appConfig.jwtSecret)
        .digest('hex')
        .slice(0, 32);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', encryptionKey, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
  }

  decrypt(encryptedText: string, key?: string): string {
    const encryptionKey =
      key ||
      crypto
        .createHash('sha256')
        .update(appConfig.jwtSecret)
        .digest('hex')
        .slice(0, 32);
    const [ivHex, encrypted] = encryptedText.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', encryptionKey, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  hash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  generateToken(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }

  generateUUID(): string {
    return crypto.randomUUID();
  }

  constantTimeCompare(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && crypto.timingSafeEqual(left, right);
  }
}
