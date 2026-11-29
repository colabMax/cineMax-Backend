import 'reflect-metadata';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { MercadoPagoController } from './mercado-pago.controller';

describe('MercadoPagoController', () => {
  it('exposes a public webhook endpoint that acknowledges notifications with HTTP 200', () => {
    const method = Object.getOwnPropertyDescriptor(
      MercadoPagoController.prototype,
      'handleWebhook',
    )?.value as object;
    const guards = Reflect.getMetadata('__guards__', method) as unknown;

    expect(guards).toBeUndefined();
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, method)).toBe(200);
  });
});
