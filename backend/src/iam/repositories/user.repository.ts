import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { User } from '../entities/user.entity';
import { Organization } from '../entities/organization.entity';
import { Team } from '../entities/team.entity';
import { AuditService } from '../../audit/audit.service';
import { lockLifecycleUser, setUserLifecycleStatus } from '../user-lifecycle';

@Injectable()
export class UserRepository extends Repository<User> {
  private readonly logger = new Logger(UserRepository.name);

  async findByEmail(email: string): Promise<User | undefined> {
    return this.findOne({ where: { email: email.toLowerCase() } });
  }

  async findByOrg(orgId: string): Promise<User[]> {
    return this.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async findByTeam(teamId: string): Promise<User[]> {
    return this.find({ where: { team_id: teamId } });
  }

  async findByRole(role: string): Promise<User[]> {
    return this.find({ where: { role } });
  }

  async findByOrgAndRole(orgId: string, role: string): Promise<User[]> {
    return this.find({ where: { organization_id: orgId, role } });
  }

  async deactivateUser(id: string): Promise<void> {
    await this.manager.transaction(async manager => {
      if (!await lockLifecycleUser(manager, id)) throw new NotFoundException('User not found');
      await setUserLifecycleStatus(manager, id, 'deactivated');
    });
    this.logger.log(`User deactivated: ${id}`);
  }

  async restoreUser(id: string): Promise<void> {
    await this.manager.transaction(async manager => {
      if (!await lockLifecycleUser(manager, id)) throw new NotFoundException('User not found');
      await setUserLifecycleStatus(manager, id, 'active');
    });
    this.logger.log(`User restored: ${id}`);
  }
}
