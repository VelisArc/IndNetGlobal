import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MROWorkOrder } from './entities/mro-work-order.entity';
import { SparePart } from './entities/spare-part.entity';
import { MROWorkOrderPart } from './entities/mro-work-order-part.entity';
import { SparePartTransaction } from './entities/spare-part-transaction.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { MROSparePartsService } from './services/mro-spare-parts.service';
import { MROSparePartsController } from './controllers/mro-spare-parts.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MROWorkOrder,
      SparePart,
      MROWorkOrderPart,
      SparePartTransaction,
      Organization,
      User,
    ]),
  ],
  controllers: [MROSparePartsController],
  providers: [MROSparePartsService],
  exports: [MROSparePartsService, TypeOrmModule],
})
export class MROSparePartsModule {}
