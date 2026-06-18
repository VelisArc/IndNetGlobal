import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Product } from './product.entity';
import { ProductVariant } from './product-variant.entity';
import { ProductImage } from './product-image.entity';
import { ProductGroup } from './product-group.entity';
import { Category } from './category.entity';
import { Attribute } from './attribute.entity';
import { AttributeValue } from './attribute-value.entity';
import { Specification } from './specification.entity';
import { OEMRequest } from './oem-request.entity';
import { PriceTier } from './price-tier.entity';
import { Brand } from './brand.entity';

export {
  Product,
  ProductVariant,
  Specification,
  Brand,
  Attribute,
  AttributeValue,
  ProductGroup,
  ProductImage,
  OEMRequest,
  PriceTier,
  Category,
};
