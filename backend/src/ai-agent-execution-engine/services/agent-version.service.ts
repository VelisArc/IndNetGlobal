import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

export enum AgentVersionStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export interface AgentVersion {
  id: string;
  version: string;
  status: AgentVersionStatus;
  changelog?: string[];
  release_notes?: string;
  deprecated_at?: Date;
  archived_at?: Date;
  promoted_at?: Date;
  created_by?: string;
  organization_id?: string;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class AgentVersionService {
  private readonly logger = new Logger(AgentVersionService.name);
  private readonly versions = new Map<string, AgentVersion>();
  private versionCounter = 0;

  createVersion(
    organizationId: string,
    input: {
      changelog?: string[];
      release_notes?: string;
      created_by?: string;
    },
  ): AgentVersion {
    this.versionCounter++;
    const version: AgentVersion = {
      id: uuidv4(),
      version: `1.${this.versionCounter}.0`,
      status: AgentVersionStatus.DRAFT,
      changelog: input.changelog || [],
      release_notes: input.release_notes,
      created_by: input.created_by,
      organization_id: organizationId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.versions.set(version.id, version);
    return version;
  }

  async promoteVersion(
    versionId: string,
    createdBy?: string,
  ): Promise<AgentVersion> {
    const version = this.versions.get(versionId);
    if (!version) {
      throw new NotFoundException('Version not found');
    }

    if (version.status === AgentVersionStatus.ACTIVE) {
      throw new BadRequestException('Version is already active');
    }

    version.status = AgentVersionStatus.ACTIVE;
    version.promoted_at = new Date();
    version.created_by = createdBy;
    version.updated_at = new Date();

    return version;
  }

  async archiveVersion(versionId: string): Promise<void> {
    const version = this.versions.get(versionId);
    if (!version) {
      throw new NotFoundException('Version not found');
    }

    if (version.status === AgentVersionStatus.ARCHIVED) {
      throw new BadRequestException('Version is already archived');
    }

    version.status = AgentVersionStatus.ARCHIVED;
    version.archived_at = new Date();
    version.updated_at = new Date();
  }

  async deprecateVersion(versionId: string): Promise<void> {
    const version = this.versions.get(versionId);
    if (!version) {
      throw new NotFoundException('Version not found');
    }

    if (version.status === AgentVersionStatus.ACTIVE) {
      version.status = AgentVersionStatus.DEPRECATED;
      version.deprecated_at = new Date();
      version.updated_at = new Date();
    }
  }

  getVersion(versionId: string): AgentVersion {
    const version = this.versions.get(versionId);
    if (!version) {
      throw new NotFoundException('Version not found');
    }
    return version;
  }

  listVersions(organizationId?: string): AgentVersion[] {
    const allVersions = Array.from(this.versions.values());
    if (organizationId) {
      return allVersions.filter(v => v.organization_id === organizationId);
    }
    return allVersions;
  }

  getActiveVersions(organizationId?: string): AgentVersion[] {
    const versions = this.listVersions(organizationId);
    return versions.filter(v => v.status === AgentVersionStatus.ACTIVE);
  }
}