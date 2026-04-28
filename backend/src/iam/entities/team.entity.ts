import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, OneToMany, JoinColumn } from 'typeorm';
import { Organization } from './organization.entity';
import { User } from './user.entity';

@Entity('teams')
export class Team {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @ManyToOne(() => Organization, org => org.teams)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @OneToMany(() => User, user => user.team)
  users: User[];

  @CreateDateColumn()
  created_at: Date;
}
