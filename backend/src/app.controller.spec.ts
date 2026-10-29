import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { EmailService } from './auth/services/email.service';
import { FeedbackService } from './feedback/feedback.service';

describe('AppController', () => {
  let appController: AppController;
  let emailService: { send: jest.Mock };
  let feedbackService: { create: jest.Mock };

  beforeEach(async () => {
    emailService = {
      send: jest.fn().mockResolvedValue(true),
    };
    feedbackService = {
      create: jest.fn().mockResolvedValue({ id: 'feedback-1' }),
    };

    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: EmailService,
          useValue: emailService,
        },
        {
          provide: FeedbackService,
          useValue: feedbackService,
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return the API readiness message', () => {
      expect(appController.getHello()).toBe('IndNetGlobal API is running');
    });
  });

  describe('contact', () => {
    it('escapes contact HTML and strips subject control characters', async () => {
      await appController.contact({
        first_name: '<script>',
        last_name: 'Buyer',
        email: 'buyer@example.com',
        subject: 'Quote\r\nBCC: attacker@example.com',
        message: '<b>Hello</b>\nNeed details',
      });

      expect(emailService.send).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: '[Contact] Quote BCC: attacker@example.com',
          html: expect.stringContaining(
            '&lt;b&gt;Hello&lt;/b&gt;<br />Need details',
          ),
        }),
      );
      expect(emailService.send.mock.calls[0][0].html).toContain(
        '&lt;script&gt;',
      );
    });
  });
});
