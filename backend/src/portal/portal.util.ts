import { createHash, randomBytes } from 'crypto';
import {
  PORTAL_PERMISSIONS,
  type PortalPermission,
} from './entities/portal.entity';

/** Token shown to the human once; stored hashed so a database leak cannot
 * grant portal access. */
export function generatePortalToken(): { token: string; tokenHash: string } {
  const token = `spl_${randomBytes(32).toString('hex')}`;
  return { token, tokenHash: hashPortalToken(token) };
}

export function hashPortalToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function sanitizePermissions(raw: unknown): PortalPermission[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(PORTAL_PERMISSIONS);
  const unique = new Set<PortalPermission>();
  for (const value of raw) {
    if (typeof value === 'string' && allowed.has(value)) {
      unique.add(value as PortalPermission);
    }
  }
  return [...unique];
}

export function inviteIsUsable(invite: {
  status: string;
  expires_at: Date | null;
}): boolean {
  if (invite.status !== 'active') return false;
  if (invite.expires_at && invite.expires_at.getTime() < Date.now()) return false;
  return true;
}

export function maskEmail(email: string): string {
  const [local, domain] = String(email || '').split('@');
  if (!local || !domain) return '';
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(1, local.length - 2))}@${domain}`;
}