import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuctionController } from './auction.controller';
import { AuctionService } from './auction.service';
import {
  Auction,
  AuctionItem,
  AuctionParticipant,
  AuctionBid,
  AuctionEvent,
} from './entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Auction,
      AuctionItem,
      AuctionParticipant,
      AuctionBid,
      AuctionEvent,
    ]),
  ],
  controllers: [AuctionController],
  providers: [AuctionService],
  exports: [AuctionService],
})
export class AuctionModule {}
