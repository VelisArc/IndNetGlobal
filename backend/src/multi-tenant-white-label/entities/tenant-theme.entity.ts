import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Tenant } from '../../multi-tenancy/entities/tenant.entity';

export enum ThemeType {
  LIGHT = 'light',
  DARK = 'dark',
  AUTO = 'auto',
  CUSTOM = 'custom',
}

@Entity('tenant_themes')
@Index(['tenant_id', 'is_default'])
@Index(['tenant_id', 'is_active'])
export class TenantTheme {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @Index()
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ThemeType,
    default: ThemeType.LIGHT,
  })
  type: ThemeType;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'jsonb', nullable: true })
  colors: {
    primary: string;
    primary_hover: string;
    primary_light: string;
    secondary: string;
    secondary_hover: string;
    secondary_light: string;
    success: string;
    warning: string;
    error: string;
    info: string;
    background: string;
    surface: string;
    text_primary: string;
    text_secondary: string;
    text_disabled: string;
    border: string;
    divider: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  typography: {
    font_family: string;
    font_family_mono: string;
    font_size_base: number;
    font_weight_light: number;
    font_weight_normal: number;
    font_weight_medium: number;
    font_weight_bold: number;
    line_height: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  spacing: {
    base_unit: number;
    scale: number[];
  };

  @Column({ type: 'jsonb', nullable: true })
  border_radius: {
    none: number;
    small: number;
    medium: number;
    large: number;
    full: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  shadows: {
    none: string;
    small: string;
    medium: string;
    large: string;
    xlarge: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  components: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_css: string;

  @Column({ type: 'jsonb', nullable: true })
  dark_mode: {
    colors: Record<string, string>;
    enabled: boolean;
  };

  @Column({ type: 'uuid', nullable: true })
  @Index()
  tenant_id: string;

  @ManyToOne(() => Tenant)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
