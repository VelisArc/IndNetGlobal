import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity.js';
import { Organization } from './entities/organization.entity.js';
import { Team } from './entities/team.entity.js';
import * as bcrypt from 'bcrypt';

@Injectable()
export class IamService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    private readonly jwtService: JwtService,
  ) {}

  private async buildAuthPayload(user: User) {
    const token = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
      orgId: user.organization?.id,
      teamId: user.team?.id,
    });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      organization: user.organization,
      team: user.team,
      token,
    };
  }

  async register(data: { email: string; password: string; name: string; orgName: string; orgType: string }) {
    const existing = await this.userRepository.findOne({ where: { email: data.email } });
    if (existing) {
      throw new HttpException('Email already registered', HttpStatus.CONFLICT);
    }

    // Create organization
    const org = this.orgRepository.create({
      name: data.orgName,
      type: data.orgType || 'Buyer',
    });
    const savedOrg = await this.orgRepository.save(org);

    // Create default team
    const team = this.teamRepository.create({
      name: 'Default Team',
      organization: savedOrg,
    });
    const savedTeam = await this.teamRepository.save(team);

    // Create user
    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = this.userRepository.create({
      email: data.email,
      password_hash: passwordHash,
      name: data.name,
      role: 'admin',
      organization: savedOrg,
      team: savedTeam,
    });
    const savedUser = await this.userRepository.save(user);

    return this.buildAuthPayload({
      ...savedUser,
      organization: savedOrg,
      team: savedTeam,
    } as User);
  }

  async login(email: string, password: string) {
    const user = await this.userRepository.findOne({
      where: { email },
      relations: ['organization', 'team'],
    });
    if (!user) {
      throw new HttpException('Invalid credentials', HttpStatus.UNAUTHORIZED);
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new HttpException('Invalid credentials', HttpStatus.UNAUTHORIZED);
    }

    return this.buildAuthPayload(user);
  }

  async getUserFromToken(token?: string | null) {
    if (!token) {
      return null;
    }

    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
      }>(token);

      return this.userRepository.findOne({
        where: { id: payload.sub },
        relations: ['organization', 'team'],
      });
    } catch {
      return null;
    }
  }

  async getMe(token?: string | null) {
    const user = token ? await this.getUserFromToken(token) : null;
    if (!user) {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      organization: user.organization,
      team: user.team,
      token,
    };
  }

  async getAllUsers() {
    return this.userRepository.find({ relations: ['organization', 'team'] });
  }

  async getAllOrganizations() {
    return this.orgRepository.find({ relations: ['users', 'teams'] });
  }

  async getOrganizationById(id: string) {
    return this.orgRepository.findOne({ where: { id }, relations: ['users', 'teams'] });
  }

  async getAllTeams() {
    return this.teamRepository.find({ relations: ['organization', 'users'] });
  }
}
