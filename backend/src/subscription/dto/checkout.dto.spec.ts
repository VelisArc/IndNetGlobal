import { ValidationPipe } from '@nestjs/common';
import { PayUCheckoutDto, RazorpayCheckoutDto } from './checkout.dto';

describe('Subscription checkout request validation', () => {
  const pipe = new ValidationPipe({
    transform: true, whitelist: true, forbidNonWhitelisted: true,
    transformOptions: { enableImplicitConversion: true },
  });

  it('preserves supported checkout fields', async () => {
    const valid = { plan_id: 'premium', interval: 'monthly', customer_phone: '+919876543210' };
    const dto = await pipe.transform(valid, { type: 'body', metatype: PayUCheckoutDto });
    expect(dto).toMatchObject(valid);
  });

  it('rejects unsupported intervals and client-controlled amount fields', async () => {
    await expect(pipe.transform({ interval: 'weekly' }, { type: 'body', metatype: RazorpayCheckoutDto })).rejects.toThrow();
    await expect(pipe.transform({ amount: 1 }, { type: 'body', metatype: PayUCheckoutDto })).rejects.toThrow();
  });

  it('rejects oversized phone values', async () => {
    await expect(pipe.transform({ customer_phone: '1'.repeat(31) }, { type: 'body', metatype: PayUCheckoutDto })).rejects.toThrow();
  });
});
