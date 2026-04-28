import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupplierProfile } from './entities/supplier-profile.entity';
import { Organization } from '../iam/entities/organization.entity';

@Injectable()
export class PublicProfileService {
  constructor(
    @InjectRepository(SupplierProfile)
    private readonly supplierProfileRepository: Repository<SupplierProfile>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
  ) {}

  async getOrgProfile(id: string) {
    const org = await this.organizationRepository.findOne({ where: { id } });
    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    let profile = await this.supplierProfileRepository.findOne({
      where: { org_id: id },
      relations: ['organization'],
    });

    if (!profile) {
       // if no profile exists, just return the org details
       return org;
    }

    return profile;
  }

  async updateOwnProfile(orgId: string, updateData: any) {
    let profile = await this.supplierProfileRepository.findOne({ where: { org_id: orgId } });

    if (!profile) {
        // create one
        const newProfile = this.supplierProfileRepository.create({ org_id: orgId, ...updateData } as Partial<SupplierProfile>);
        return this.supplierProfileRepository.save(newProfile);
    } else {
        Object.assign(profile, updateData);
        return this.supplierProfileRepository.save(profile);
    }
  }
}
