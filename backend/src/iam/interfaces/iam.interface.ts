import { User } from '../entities/user.entity';
import { Organization } from '../entities/organization.entity';
import { Team } from '../entities/team.entity';
import { Repository } from 'typeorm';

export interface IamService {
  // User operations
  createUser(data: {
    first_name: string;
    last_name: string;
    email: string;
    password_hash: string;
    organization_id: string;
    team_id?: string;
    role?: string;
    phone?: string;
  }): Promise<User>;

  findUserById(id: string): Promise<User | undefined>;
  findUsersByOrg(orgId: string): Promise<User[]>;
  findUsersByTeam(teamId: string): Promise<User[]>;
  updateUser(id: string, data: Partial<User>): Promise<User>;
  deleteUser(id: string): Promise<void>;

  // Organization operations
  createOrganization(data: {
    name: string;
    type: string;
    tax_id?: string;
    email?: string;
    phone?: string;
    website?: string;
    address?: string;
  }): Promise<Organization>;

  findOrganizationById(id: string): Promise<Organization | undefined>;
  findOrganizations(filter?: Partial<Organization>): Promise<Organization[]>;
  updateOrganization(
    id: string,
    data: Partial<Organization>,
  ): Promise<Organization>;
  deleteOrganization(id: string): Promise<void>;

  // Team operations
  createTeam(data: {
    name: string;
    description?: string;
    organization_id: string;
    lead_user_id?: string;
  }): Promise<Team>;

  findTeamById(id: string): Promise<Team | undefined>;
  findTeamsByOrg(orgId: string): Promise<Team[]>;
  updateTeam(id: string, data: Partial<Team>): Promise<Team>;
  deleteTeam(id: string): Promise<void>;
}

export interface UserRepository {
  findByEmail(email: string): Promise<User | undefined>;
  findByOrg(orgId: string): Promise<User[]>;
  findByTeam(teamId: string): Promise<User[]>;
  findByRole(role: string): Promise<User[]>;
  deactivateUser(id: string): Promise<void>;
  restoreUser(id: string): Promise<void>;
}

export interface OrganizationRepository extends Repository<Organization> {
  findByEmail(email: string): Promise<Organization | undefined>;
  findByName(name: string): Promise<Organization[]>;
  findByVerificationStatus(status: string): Promise<Organization[]>;
}

export interface TeamRepository extends Repository<Team> {
  findByOrg(orgId: string): Promise<Team[]>;
  findByLead(leadId: string): Promise<Team[]>;
}
