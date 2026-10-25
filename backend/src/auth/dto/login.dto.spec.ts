import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './index';

async function errorsFor(payload: Record<string, unknown>) {
  const dto = plainToInstance(LoginDto, payload);
  return validate(dto);
}

describe('LoginDto', () => {
  it('accepts legacy passwords that do not satisfy the registration policy', async () => {
    // Existing accounts created before the complexity policy was tightened
    // must still be able to sign in; the hash comparison authenticates them.
    const errors = await errorsFor({
      email: 'legacy@example.com',
      password: 'password',
    });
    expect(errors).toHaveLength(0);
  });

  it('accepts a strong password and remember_me flag', async () => {
    const errors = await errorsFor({
      email: 'user@example.com',
      password: 'Passw0rd12',
      remember_me: true,
    });
    expect(errors).toHaveLength(0);
  });

  it('rejects an empty password', async () => {
    const errors = await errorsFor({
      email: 'user@example.com',
      password: '',
    });
    expect(errors.some((error) => error.property === 'password')).toBe(true);
  });

  it('rejects an invalid email', async () => {
    const errors = await errorsFor({
      email: 'not-an-email',
      password: 'anything',
    });
    expect(errors.some((error) => error.property === 'email')).toBe(true);
  });

  it('rejects a non-boolean remember_me', async () => {
    const errors = await errorsFor({
      email: 'user@example.com',
      password: 'anything',
      remember_me: 'yes',
    });
    expect(errors.some((error) => error.property === 'remember_me')).toBe(true);
  });
});
