import { DataSource } from 'typeorm';
import { RegistrationOtp } from '../entities/registration-otp.entity';
import { AuthService } from './auth.service';

describe('registration OTP concurrency', () => {
  let db: DataSource;
  let service: AuthService;

  beforeAll(async () => {
    db = await new DataSource({
      type: 'better-sqlite3',
      database: ':memory:',
      entities: [RegistrationOtp],
      synchronize: true,
    }).initialize();
    service = Object.create(AuthService.prototype) as AuthService;
    Object.assign(service, {
      registrationOtpRepository: db.getRepository(RegistrationOtp),
      jwtUtil: { generateRegistrationToken: () => 'test-proof' },
    });
  });

  afterAll(async () => { if (db?.isInitialized) await db.destroy(); });

  async function insertCode() {
    const repo = db.getRepository(RegistrationOtp);
    const hash = (service as unknown as { hashRegistrationOtp: (otp: string) => string })
      .hashRegistrationOtp('123456');
    return repo.save(repo.create({
      email: 'test@example.com', otp_hash: hash, password_hash: 'hash',
      first_name: 'Test', last_name: 'User', attempts: 0,
      expires_at: new Date(Date.now() + 60_000),
    }));
  }

  it('retires the code after concurrent incorrect guesses', async () => {
    const pending = await insertCode();
    const results = await Promise.allSettled(Array.from({ length: 12 }, () =>
      service.verifyRegistrationOtp(pending.email, '000000')));
    expect(results.every(result => result.status === 'rejected')).toBe(true);
    const stored = await db.getRepository(RegistrationOtp).findOneByOrFail({ id: pending.id });
    expect(stored.attempts).toBe(5);
    expect(stored.consumed_at).toBeTruthy();
    await expect(service.verifyRegistrationOtp(pending.email, '123456')).rejects.toThrow();
  });

  it('issues proof for a valid active code', async () => {
    await db.getRepository(RegistrationOtp).clear();
    const pending = await insertCode();
    await expect(service.verifyRegistrationOtp(pending.email, '123456'))
      .resolves.toMatchObject({ verified: true, registration_token: 'test-proof' });
    const stored = await db.getRepository(RegistrationOtp).findOneByOrFail({ id: pending.id });
    expect(stored.verified_at).toBeTruthy();
  });
});
