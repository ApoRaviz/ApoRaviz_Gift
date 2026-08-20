import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { LifecycleService } from './lifecycle.service';

@Module({ imports: [PaymentsModule], providers: [LifecycleService] })
export class LifecycleModule {}
