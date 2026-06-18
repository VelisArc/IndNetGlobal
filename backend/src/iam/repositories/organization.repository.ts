import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Organization } from '../entities/organization.entity';

@Injectable()
export class OrganizationRepository extends Repository<Organization> {
  async findByName(name: string): Promise<Organization[]> {
    return this.find({ where: { name } });
  }

  async findByEmail(email: string): Promise<Organization | undefined> {
    return this.findOne({ where: { email } });
  }

  async findByVerificationStatus(status: string): Promise<Organization[]> {
    return this.find({ where: { verification_status: status } });
  }

  async findNearby(
    lat: number,
    lng: number,
    radiusKm: number = 50,
  ): Promise<Organization[]> {
    // Approximate distance calculation in SQL
    return this.query(
      `SELECT *, (6371 * acos(cos(radians($1)) * cos(radians(CAST(SPLIT_PART(address, ',', 1) AS FLOAT))) * cos(radians(CAST(SPLIT_PART(address, ',', 2) AS FLOAT)) - radians($2)) + sin(radians($1)) * sin(radians(CAST(SPLIT_PART(address, ',', 1) AS FLOAT))))) AS distance FROM iam_organizations WHERE (6371 * acos(cos(radians($1)) * cos(radians(CAST(SPLIT_PART(address, ',', 1) AS FLOAT))) * cos(radians(CAST(SPLIT_PART(address, ',', 2) AS FLOAT)) - radians($2)) + sin(radians($1)) * sin(radians(CAST(SPLIT_PART(address, ',', 1) AS FLOAT))))) < $3 ORDER BY distance`,
      [lat, lng, radiusKm],
    );
  }
}
