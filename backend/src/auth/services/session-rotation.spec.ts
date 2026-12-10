import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { Session } from '../entities/session.entity';
import { AuthService } from './auth.service';

describe('refresh token rotation', () => {
  let db: DataSource;
  let service: AuthService;
  let session: Session;
  const user = { id: randomUUID(), organization_id: randomUUID(), status: 'active' };

  beforeEach(async () => {
    db = await new DataSource({
      type: 'better-sqlite3', database: ':memory:', entities: [Session], synchronize: true,
    }).initialize();
    const sessions = db.getRepository(Session);
    session = await sessions.save({
      user_id: user.id, organization_id: user.organization_id,
      token_hash: 'test', expires_at: new Date(Date.now() + 120_000),
      ip_address: '192.0.2.20', user_agent: 'Test client',
    });
    service = Object.assign(Object.create(AuthService.prototype), {
      sessionRepository: sessions,
      userRepository: { findOne: async () => user },
      jwtUtil: {
        verifyRefreshToken: () => ({
          sub: user.id, organization_id: user.organization_id, session_id: session.id,
        }),
        generateTokenPair: () => ({ access_token: 'replacement-access', refresh_token: 'replacement-refresh' }),
      },
    });
  });

  afterEach(async () => {
    if (db?.isInitialized) await db.destroy();
  });

  it('replaces the session once and preserves its expiry and device metadata', async () => {
    const result = await service.refreshToken('test-refresh');
    const sessions = db.getRepository(Session);
    const old = await sessions.findOneByOrFail({ id: session.id });
    const replacement = await sessions.findOneByOrFail({ id: result.sessionId });
    expect(old.is_active).toBe(false);
    expect(replacement.is_active).toBe(true);
    expect(replacement.expires_at).toEqual(session.expires_at);
    expect(replacement.user_agent).toBe('Test client');
    await expect(service.refreshToken('test-refresh')).rejects.toThrow('revoked');
  });

  it('keeps the original session active if the replacement cannot be written', async () => {
    await db.query("CREATE TRIGGER reject_test_insert BEFORE INSERT ON auth_sessions BEGIN SELECT RAISE(FAIL, 'simulated insert failure'); END");
    await expect(service.refreshToken('test-refresh')).rejects.toThrow('simulated insert failure');
    expect(await db.getRepository(Session).countBy({ id: session.id, is_active: true })).toBe(1);
  });
});
