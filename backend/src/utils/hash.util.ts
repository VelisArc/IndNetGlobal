import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';

const ALGORITHM = 'sha256';
const SEPARATOR = ':';
const BCRYPT_PREFIX = '$2';

function bcryptRounds(): number {
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS || 12);
  return Number.isFinite(rounds) && rounds >= 10 ? rounds : 12;
}

// TODO: Update all callers to use await with these async functions
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, bcryptRounds());
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  if (stored.startsWith(BCRYPT_PREFIX)) {
    return bcrypt.compare(password, stored);
  }
  return verifyLegacySha256Password(password, stored);
}

function verifyLegacySha256Password(password: string, stored: string): boolean {
  const [salt, digest] = stored.split(SEPARATOR);
  if (!salt || !digest) return false;
  const computed = crypto
    .createHash(ALGORITHM)
    .update(`${salt}${SEPARATOR}${password}`)
    .digest('hex');
  if (computed.length !== digest.length) return false;
  return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(digest));
}

export function hashString(input: string): string {
  return crypto.createHash(ALGORITHM).update(input).digest('hex');
}

export function generateToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

export function generateOTP(length: number = 6): string {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length) - 1;
  return String(crypto.randomInt(min, max + 1));
}
