import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

export const MERCADO_PAGO_CURRENCY = 'ARS';

export interface CheckoutPreferenceInput {
  externalReference: string;
  orderId: string;
  title: string;
  amount: number;
  email: string;
  expiresAt: Date;
}

export interface CheckoutPreference {
  id: string;
  checkoutUrl: string;
}

export interface MercadoPagoPayment {
  id: string;
  status: string;
  externalReference: string | null;
  transactionAmount: number;
  currency: string;
}

@Injectable()
export class MercadoPagoClient {
  async createPreference(
    input: CheckoutPreferenceInput,
  ): Promise<CheckoutPreference> {
    const environment = this.getEnvironment();
    const frontendUrl = this.getRequiredEnv('FRONTEND_URL').replace(/\/+$/, '');
    const webhookUrl = this.getRequiredEnv('MP_WEBHOOK_URL');
    const preference = await this.request<{
      id?: unknown;
      init_point?: unknown;
      sandbox_init_point?: unknown;
    }>('/checkout/preferences', {
      method: 'POST',
      headers: {
        'X-Idempotency-Key': input.externalReference,
      },
      body: JSON.stringify({
        items: [
          {
            id: input.orderId,
            title: input.title,
            quantity: 1,
            unit_price: input.amount,
            currency_id: MERCADO_PAGO_CURRENCY,
          },
        ],
        ...(environment === 'production'
          ? { payer: { email: input.email } }
          : {}),
        external_reference: input.externalReference,
        metadata: {
          order_id: input.orderId,
        },
        notification_url: webhookUrl,
        back_urls: {
          success: `${frontendUrl}/checkout/success`,
          pending: `${frontendUrl}/checkout/pending`,
          failure: `${frontendUrl}/checkout/failure`,
        },
        auto_return: 'approved',
        expires: true,
        expiration_date_to: input.expiresAt.toISOString(),
      }),
    });
    const id = this.readString(preference.id);
    const checkoutUrl = this.readString(
      environment === 'test'
        ? preference.sandbox_init_point
        : preference.init_point,
    );

    if (!id || !checkoutUrl) {
      throw new InternalServerErrorException(
        'Mercado Pago no devolvió una preferencia de pago válida',
      );
    }

    return { id, checkoutUrl };
  }

  async getPayment(paymentId: string): Promise<MercadoPagoPayment> {
    const payment = await this.request<{
      id?: unknown;
      status?: unknown;
      external_reference?: unknown;
      transaction_amount?: unknown;
      currency_id?: unknown;
    }>(`/v1/payments/${encodeURIComponent(paymentId)}`);

    const id =
      typeof payment.id === 'number'
        ? String(payment.id)
        : this.readString(payment.id);
    const status = this.readString(payment.status);
    const externalReference = this.readString(payment.external_reference);
    const transactionAmount = Number(payment.transaction_amount);
    const currency = this.readString(payment.currency_id);

    if (!id || !status || !Number.isFinite(transactionAmount) || !currency) {
      throw new InternalServerErrorException(
        'Mercado Pago devolvió información de pago incompleta',
      );
    }

    return {
      id,
      status,
      externalReference,
      transactionAmount,
      currency,
    };
  }

  isValidWebhookSignature(
    signature: string | undefined,
    requestId: string | undefined,
    paymentId: string,
  ): boolean {
    if (!signature || !requestId) {
      return false;
    }

    const secret = process.env.MP_WEBHOOK_SECRET;
    if (!secret) {
      throw new InternalServerErrorException(
        'Falta configurar MP_WEBHOOK_SECRET',
      );
    }

    const values = new Map(
      signature.split(',').map((part) => {
        const [key, ...value] = part.trim().split('=');
        return [key, value.join('=')];
      }),
    );
    const timestamp = values.get('ts');
    const providedHash = values.get('v1');

    if (!timestamp || !providedHash || !/^\d+$/.test(timestamp)) {
      return false;
    }

    const manifest = `id:${paymentId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
    const expectedHash = createHmac('sha256', secret)
      .update(manifest)
      .digest('hex');

    if (!/^[a-f0-9]{64}$/i.test(providedHash)) {
      return false;
    }

    return timingSafeEqual(
      Buffer.from(providedHash, 'hex'),
      Buffer.from(expectedHash, 'hex'),
    );
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = this.getRequiredEnv('MP_ACCESS_TOKEN');
    let response: Response;

    try {
      response = await fetch(`https://api.mercadopago.com${path}`, {
        ...init,
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...init.headers,
        },
      });
    } catch {
      throw new ServiceUnavailableException(
        'No se pudo conectar con Mercado Pago',
      );
    }

    if (!response.ok) {
      const providerMessage = await this.readProviderError(response);
      if (response.status >= 400 && response.status < 500) {
        throw new BadGatewayException(
          `Mercado Pago rechazó la solicitud (HTTP ${response.status})${providerMessage ? `: ${providerMessage}` : ''}`,
        );
      }

      throw new ServiceUnavailableException(
        `Mercado Pago no pudo procesar la solicitud (HTTP ${response.status})`,
      );
    }

    return (await response.json()) as T;
  }

  private async readProviderError(response: Response): Promise<string | null> {
    const body = await response.text();
    if (!body) {
      return null;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return body.slice(0, 500);
    }

    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const error = parsed as {
      message?: unknown;
      error?: unknown;
      cause?: unknown;
    };
    const message =
      this.readString(error.message) ?? this.readString(error.error);
    const causes = Array.isArray(error.cause)
      ? error.cause
          .map((cause: unknown) => {
            if (typeof cause !== 'object' || cause === null) {
              return null;
            }

            const details = cause as { code?: unknown; description?: unknown };
            const code =
              typeof details.code === 'number' ||
              typeof details.code === 'string'
                ? String(details.code)
                : null;
            const description = this.readString(details.description);
            return [code, description].filter(Boolean).join(': ') || null;
          })
          .filter((cause): cause is string => cause !== null)
          .slice(0, 5)
      : [];
    const detail = [message, ...causes].filter(Boolean).join(' — ');

    return detail ? detail.slice(0, 500) : null;
  }

  private getRequiredEnv(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
      throw new InternalServerErrorException(
        `Falta configurar la variable ${name}`,
      );
    }

    return value;
  }

  private getEnvironment(): 'test' | 'production' {
    const environment = this.getRequiredEnv('MP_ENVIRONMENT');
    if (environment !== 'test' && environment !== 'production') {
      throw new InternalServerErrorException(
        'MP_ENVIRONMENT debe ser "test" o "production"',
      );
    }

    return environment;
  }

  private readString(value: unknown): string | null {
    return typeof value === 'string' && value.length > 0 ? value : null;
  }
}
