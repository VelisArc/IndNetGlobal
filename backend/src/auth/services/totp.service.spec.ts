import { ConflictException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import * as speakeasy from 'speakeasy';
import { TOTPService } from './totp.service';

describe('TOTP concurrent enrollment', () => {
  const secret = 'JBSWY3DPEHPK3PXP';
  function setup(user: any) {
    const update = jest.fn().mockResolvedValue({ affected: 0 });
    const repo = {
      createQueryBuilder: () => ({ addSelect() { return this; }, where() { return this; }, getOne: async () => user }),
      update,
    };
    return { service: new TOTPService(repo as any, {} as any, {} as any, {} as any), update };
  }

  it('cannot cancel a pending setup that was concurrently enabled', async () => {
    const { service, update } = setup({ totp_secret: null, totp_pending_secret: secret });
    await expect(service.disable('user')).rejects.toBeInstanceOf(ConflictException);
    expect(update).toHaveBeenCalledWith(
      { id: 'user', totp_secret: IsNull(), totp_pending_secret: secret },
      { totp_secret: null, totp_enabled_at: null, totp_pending_secret: null },
    );
  });

  it('cannot enable a replaced pending secret', async () => {
    const { service, update } = setup({ totp_secret: null, totp_pending_secret: secret });
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    await expect(service.verifyAndEnable('user', code)).rejects.toBeInstanceOf(ConflictException);
    expect(update.mock.calls[0][0]).toEqual({ id: 'user', totp_secret: IsNull(), totp_pending_secret: secret });
  });
});
