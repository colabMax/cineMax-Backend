import { createHmac } from 'node:crypto';
import {
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { MercadoPagoClient } from './mercado-pago.client';

describe('MercadoPagoClient', () => {
  const originalEnv = {
    MP_ACCESS_TOKEN: process.env.MP_ACCESS_TOKEN,
    MP_WEBHOOK_SECRET: process.env.MP_WEBHOOK_SECRET,
    MP_WEBHOOK_URL: process.env.MP_WEBHOOK_URL,
    FRONTEND_URL: process.env.FRONTEND_URL,
    MP_ENVIRONMENT: process.env.MP_ENVIRONMENT,
    NODE_ENV: process.env.NODE_ENV,
  };
  const client = new MercadoPagoClient();

  beforeEach(() => {
    process.env.MP_ACCESS_TOKEN = 'TEST-access-token';
    process.env.MP_ENVIRONMENT = 'test';
    process.env.MP_WEBHOOK_SECRET = 'webhook-secret';
    process.env.MP_WEBHOOK_URL =
      'https://api.example.com/payments/mercado-pago/webhook';
    process.env.FRONTEND_URL = 'https://cine.example.com/';
    process.env.NODE_ENV = 'development';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    for (const [name, value] of Object.entries(originalEnv)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  });

  it('creates a sandbox Checkout Pro preference from backend-calculated order data', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'preference-id',
          init_point: 'https://www.mercadopago.com/checkout',
          sandbox_init_point: 'https://sandbox.mercadopago.com/checkout',
        }),
        { status: 201 },
      ),
    );

    await expect(
      client.createPreference({
        externalReference: 'CINEMAX-reference',
        orderId: 'order-id',
        title: 'Movie - 2 tickets',
        amount: 25,
        email: 'client@example.com',
        expiresAt: new Date('2026-12-01T12:10:00.000Z'),
      }),
    ).resolves.toEqual({
      id: 'preference-id',
      checkoutUrl: 'https://sandbox.mercadopago.com/checkout',
    });

    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.mercadopago.com/checkout/preferences');
    expect(request?.method).toBe('POST');
    const headers = new Headers(request?.headers);
    expect(headers.get('Authorization')).toBe('Bearer TEST-access-token');
    expect(headers.get('X-Idempotency-Key')).toBe('CINEMAX-reference');
    const body = JSON.parse(request?.body as string) as unknown as {
      items: Array<{ unit_price: number; currency_id: string }>;
      payer?: { email: string };
      external_reference: string;
      notification_url: string;
      expires: boolean;
    };
    expect(body.items[0].unit_price).toBe(25);
    expect(body.items[0].currency_id).toBe('ARS');
    expect(body.external_reference).toBe('CINEMAX-reference');
    expect(body.notification_url).toBe(process.env.MP_WEBHOOK_URL);
    expect(body.expires).toBe(true);
    expect(body.payer).toBeUndefined();
  });

  it('uses the production checkout URL for production credentials', async () => {
    process.env.MP_ACCESS_TOKEN = 'APP_USR-production-token';
    process.env.MP_ENVIRONMENT = 'production';
    process.env.NODE_ENV = 'production';
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'preference-id',
          init_point: 'https://www.mercadopago.com/checkout',
          sandbox_init_point: 'https://sandbox.mercadopago.com/checkout',
        }),
        { status: 201 },
      ),
    );

    await expect(
      client.createPreference({
        externalReference: 'CINEMAX-reference',
        orderId: 'order-id',
        title: 'Movie - 1 ticket',
        amount: 12.5,
        email: 'client@example.com',
        expiresAt: new Date('2026-12-01T12:10:00.000Z'),
      }),
    ).resolves.toMatchObject({
      checkoutUrl: 'https://www.mercadopago.com/checkout',
    });

    const [, request] = fetchMock.mock.calls[0];
    const body = JSON.parse(request?.body as string) as unknown as {
      payer: { email: string };
    };
    expect(body.payer.email).toBe('client@example.com');
  });

  it('selects sandbox checkout from explicit test environment with APP_USR token', async () => {
    process.env.MP_ACCESS_TOKEN = 'APP_USR-test-token';
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'preference-id',
          init_point: 'https://www.mercadopago.com/checkout',
          sandbox_init_point: 'https://sandbox.mercadopago.com/checkout',
        }),
        { status: 201 },
      ),
    );

    await expect(
      client.createPreference({
        externalReference: 'CINEMAX-reference',
        orderId: 'order-id',
        title: 'Movie - 1 ticket',
        amount: 12.5,
        email: 'client@example.com',
        expiresAt: new Date('2026-12-01T12:10:00.000Z'),
      }),
    ).resolves.toMatchObject({
      checkoutUrl: 'https://sandbox.mercadopago.com/checkout',
    });
  });

  it('fetches a payment using the backend access token', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 123,
          status: 'approved',
          external_reference: 'CINEMAX-reference',
          transaction_amount: 25,
          currency_id: 'ARS',
        }),
        { status: 200 },
      ),
    );

    await expect(client.getPayment('123')).resolves.toEqual({
      id: '123',
      status: 'approved',
      externalReference: 'CINEMAX-reference',
      transactionAmount: 25,
      currency: 'ARS',
    });
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.mercadopago.com/v1/payments/123');
    expect(new Headers(request?.headers).get('Authorization')).toBe(
      'Bearer TEST-access-token',
    );
  });

  it('validates Mercado Pago HMAC signatures using the request manifest', () => {
    const paymentId = '12345';
    const requestId = 'request-uuid';
    const timestamp = '1704908010';
    const manifest = `id:${paymentId};request-id:${requestId};ts:${timestamp};`;
    const hash = createHmac('sha256', 'webhook-secret')
      .update(manifest)
      .digest('hex');

    expect(
      client.isValidWebhookSignature(
        `ts=${timestamp},v1=${hash}`,
        requestId,
        paymentId,
      ),
    ).toBe(true);
    expect(
      client.isValidWebhookSignature(
        `ts=${timestamp},v1=${hash}`,
        'different-request',
        paymentId,
      ),
    ).toBe(false);
  });

  it('rejects incomplete signatures and missing secrets', () => {
    expect(client.isValidWebhookSignature(undefined, 'request', '123')).toBe(
      false,
    );
    delete process.env.MP_WEBHOOK_SECRET;

    expect(() =>
      client.isValidWebhookSignature('ts=1,v1=bad', 'request', '123'),
    ).toThrow(InternalServerErrorException);
  });

  it('surfaces Mercado Pago HTTP failures', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('provider error', { status: 500 }));

    await expect(client.getPayment('123')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('surfaces Mercado Pago validation details for rejected requests', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          message: 'Invalid preference',
          error: 'bad_request',
          cause: [{ code: 4002, description: 'Invalid notification URL' }],
        }),
        { status: 400 },
      ),
    );

    await expect(client.getPayment('123')).rejects.toThrow(
      'Mercado Pago rechazó la solicitud (HTTP 400): Invalid preference — 4002: Invalid notification URL',
    );
  });
});
