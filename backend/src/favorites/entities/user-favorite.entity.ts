import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * A user's saved product inside an organization. One row per
 * (organization, user, product) keeps guest/account merges idempotent and
 * allows per-user favourites inside the same tenant.
 */
@Entity('user_favorites')
@Index('UQ_user_favorites_org_user_product', ['organization_id', 'user_id', 'product_id'], {
  unique: true,
})
@Index('IDX_user_favorites_org_user', ['organization_id', 'user_id', 'created_at'])
@Check('CHK_user_favorites_target_type', "target_type = 'product'")
export class UserFavorite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  user_id: string;

  @Column('uuid')
  product_id: string;

  @Column({ length: 24, default: 'product' })
  target_type: string;

  @CreateDateColumn()
  created_at: Date;
}
