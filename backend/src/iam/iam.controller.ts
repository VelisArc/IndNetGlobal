import { Controller, Post, Body, Get, Param, Headers, UseGuards } from '@nestjs/common';
import { IamService } from './iam.service.js';
import { LoginDto, RegisterDto } from './dto/auth.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';

@Controller('api/v1/auth')
export class IamController {
  constructor(private readonly iamService: IamService) {}

  @Post('register')
  async register(@Body() body: RegisterDto) {
    return this.iamService.register(body);
  }

  @Post('login')
  async login(@Body() body: LoginDto) {
    return this.iamService.login(body.email, body.password);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@Headers('authorization') authorization?: string) {
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : authorization;
    return this.iamService.getMe(token);
  }

  @Get('users')
  @UseGuards(JwtAuthGuard)
  async getUsers() {
    return this.iamService.getAllUsers();
  }

  @Get('organizations')
  @UseGuards(JwtAuthGuard)
  async getOrganizations() {
    return this.iamService.getAllOrganizations();
  }

  @Get('organizations/:id')
  @UseGuards(JwtAuthGuard)
  async getOrganization(@Param('id') id: string) {
    return this.iamService.getOrganizationById(id);
  }

  @Get('teams')
  @UseGuards(JwtAuthGuard)
  async getTeams() {
    return this.iamService.getAllTeams();
  }
}
