import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  Query,
} from '@nestjs/common';
import { PaymentService } from './payment.service';

interface MercadoPagoWebhookBody {
  type?: string;
  topic?: string;
  data?: {
    id?: string | number;
  };
}

@Controller('payments/mercado-pago')
export class MercadoPagoController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('webhook')
  @HttpCode(200)
  handleWebhook(
    @Query('data.id') queryPaymentId: string | undefined,
    @Query('type') queryType: string | undefined,
    @Headers('x-signature') signature: string | undefined,
    @Headers('x-request-id') requestId: string | undefined,
    @Body() body: MercadoPagoWebhookBody,
  ) {
    const rawPaymentId = queryPaymentId ?? body.data?.id;
    const paymentId =
      typeof rawPaymentId === 'number' || typeof rawPaymentId === 'string'
        ? String(rawPaymentId)
        : '';

    return this.paymentService.handleWebhook({
      paymentId,
      signature,
      requestId,
      eventType: queryType ?? body.type ?? body.topic,
    });
  }
}
