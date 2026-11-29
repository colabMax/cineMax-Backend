import { Module } from '@nestjs/common';
import { AuthModule } from 'src/auth/auth.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { OrderController } from './order.controller';
import { OrderService } from './order.service';
import { MercadoPagoClient } from './mercado-pago.client';
import { MercadoPagoController } from './mercado-pago.controller';
import { PaymentService } from './payment.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [OrderController, MercadoPagoController],
  providers: [OrderService, PaymentService, MercadoPagoClient],
})
export class OrderModule {}
