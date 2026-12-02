import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationSecuritySetting } from './entities/organization-security-setting.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([OrganizationSecuritySetting]),
  ],
  providers: [],
  exports: [TypeOrmModule],
})
export class OrganizationSecuritySettingsModule {}