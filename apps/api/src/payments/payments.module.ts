import { Module } from '@nestjs/common';
import { GiftsModule } from '../gifts/gifts.module';
import { OpnService } from './opn.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [GiftsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, OpnService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
