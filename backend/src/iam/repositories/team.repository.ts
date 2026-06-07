import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Team } from '../entities/team.entity';

@Injectable()
export class TeamRepository extends Repository<Team> {
  findByOrg(orgId: string): Promise<Team[]> {
    return this.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  findByLead(leadId: string): Promise<Team[]> {
    return this.find({ where: { lead_user_id: leadId } });
  }
}
