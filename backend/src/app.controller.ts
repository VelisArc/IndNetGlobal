import { Controller, Get, Post, Body, Logger } from '@nestjs/common';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';
import { EmailService } from './auth/services/email.service';
import { IsEmail, IsString, IsOptional, MaxLength } from 'class-validator';
import { appConfig } from './config/app.config';
import { FeedbackService } from './feedback/feedback.service';

export class ContactDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  first_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  last_name?: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @IsString()
  @MaxLength(5000)
  message: string;
}

function escapeHtml(value?: string): string {
  return (value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeEmailSubject(value?: string): string {
  return (value || 'New Inquiry').replace(/[\r\n\t]+/g, ' ').trim();
}

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);

  constructor(
    private readonly appService: AppService,
    private readonly emailService: EmailService,
    private readonly feedbackService: FeedbackService,
  ) {}

  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Public()
  @Post('api/v1/messages/contact')
  async contact(@Body() dto: ContactDto) {
    const { first_name, last_name, email, subject, message } = dto;
    const emailSubject = sanitizeEmailSubject(subject);
    const safeFirstName = escapeHtml(first_name);
    const safeLastName = escapeHtml(last_name);
    const safeEmail = escapeHtml(email);
    const safeSubject = escapeHtml(emailSubject);
    const safeMessage = escapeHtml(message).replace(/\r?\n/g, '<br />');

    const html = `
      <h2>New Contact Form Submission</h2>
      <p><strong>Name:</strong> ${safeFirstName} ${safeLastName}</p>
      <p><strong>Email:</strong> ${safeEmail}</p>
      <p><strong>Subject:</strong> ${safeSubject}</p>
      <p><strong>Message:</strong></p>
      <p>${safeMessage}</p>
    `;

    // Persist every contact message in the support queue first, so a mail
    // outage cannot lose the enquiry. The email below is best-effort.
    try {
      await this.feedbackService.create(
        null,
        {
          title: `[Contact] ${emailSubject}`.slice(0, 200),
          category: 'other',
          reporter_email: email,
          description:
            `From: ${first_name || ''} ${last_name || ''} <${email}>\nSubject: ${emailSubject}\n\n${message}`.slice(
              0,
              20000,
            ),
          page_url: '/contact',
        },
        [],
      );
    } catch (err) {
      this.logger.warn(
        `Failed to persist contact submission: ${(err as Error).message}`,
      );
    }

    try {
      await this.emailService.send({
        to: appConfig.supportEmail,
        subject: `[Contact] ${emailSubject}`,
        html,
      });
    } catch (err) {
      // The message is already in the support queue; do not fail the visitor.
      this.logger.warn(
        `Failed to email contact submission: ${(err as Error).message}`,
      );
    }

    return {
      message: 'Thank you for your message. We will get back to you shortly.',
    };
  }
}
