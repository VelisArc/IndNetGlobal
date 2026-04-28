import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany } from 'typeorm';
import { User } from './user.entity';
import { Team } from './team.entity';

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column()
  type: string; // e.g., Buyer, Supplier, Manufacturer

  @Column({ nullable: true })
  tax_id: string;

  @OneToMany(() => User, user => user.organization)
  users: User[];

  @OneToMany(() => Team, team => team.organization)
  teams: Team[];

  @CreateDateColumn()
  created_at: Date;
}
