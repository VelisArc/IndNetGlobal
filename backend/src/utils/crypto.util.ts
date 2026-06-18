import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import { appConfig } from '../config/app.config';

export async function bcryptHash(input: string): Promise<string> {
  return bcrypt.hash(input, appConfig.bcryptSaltRounds);
}

export async function bcryptCompare(
  input: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(input, hash);
}

export function encryptAES(text: string, key: string): string {
  const derivedKey = crypto.scryptSync(key, 'indnetglobal-salt', 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
}

export function decryptAES(encryptedText: string, key: string): string {
  const [ivHex, authTagHex, encrypted] = encryptedText.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const derivedKey = crypto.scryptSync(key, 'indnetglobal-salt', 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function generateSecureRandomString(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex').slice(0, length);
}

export function generateUUID(): string {
  return crypto.randomUUID();
}

export function sanitizeForSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function maskEmail(email: string): string {
  const [localPart, domain] = email.split('@');
  const masked =
    localPart.charAt(0) + '***' + localPart.charAt(localPart.length - 1);
  return `${masked}@${domain}`;
}
