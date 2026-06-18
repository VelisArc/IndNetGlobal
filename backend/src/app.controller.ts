import { Controller, Get, Post, Body } from '@nestjs/common';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';
import { EmailService } from './auth/services/email.service';
import { IsEmail, IsString, IsOptional, MaxLength } from 'class-validator';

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

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly emailService: EmailService,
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

    const html = `
      <h2>New Contact Form Submission</h2>
      <p><strong>Name:</strong> ${first_name || ''} ${last_name || ''}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Subject:</strong> ${subject || 'N/A'}</p>
      <p><strong>Message:</strong></p>
      <p>${message}</p>
    `;

    await this.emailService.send({
      to: process.env.ADMIN_EMAIL || 'admin@indnet.in',
      subject: `[Contact] ${subject || 'New Inquiry'}`,
      html,
    });

    return {
      message: 'Thank you for your message. We will get back to you shortly.',
    };
  }
}
