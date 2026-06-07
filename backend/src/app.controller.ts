import { Controller, Get, Post, Body } from '@nestjs/common';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Public()
  @Post('api/v1/messages/contact')
  async contact(
    @Body()
    body: {
      first_name?: string;
      last_name?: string;
      email?: string;
      subject?: string;
      message?: string;
    },
  ) {
    return {
      message: 'Thank you for your message. We will get back to you shortly.',
    };
  }
}
