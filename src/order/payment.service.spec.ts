import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { OrderStatus, PaymentStatus, Prisma, Role } from '@prisma/client';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { PrismaService } from 'src/prisma/prisma.service';
import { MercadoPagoClient } from './mercado-pago.client';
import { PaymentService } from './payment.service';

describe('PaymentService', () => {
  let service: PaymentService;
  const now = new Date('2026-12-01T12:00:00.000Z');
  const future = new Date('2026-12-01T12:10:00.000Z');
  const price = new Prisma.Decimal('12.50');
  const tx = {
    $queryRaw: jest.fn(),
    showtime: {
      findUnique: jest.fn(),
    },
    order: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    seatHold: {
      count: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn(),
    },
    ticket: {
      findMany: jest.fn(),
      create: jest.fn<
        (args: { data: { seatId: string; code: string } }) => Promise<{
          id: string;
          code: string;
        }>
      >(),
    },
  };
  const prisma = {
    $transaction: jest.fn(),
    order: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
  };
  const mercadoPago = {
    createPreference: jest.fn(),
    getPayment: jest.fn(),
    isValidWebhookSignature: jest.fn(),
  };
  const generatedTicketCodes: string[] = [];
  const client: JwtPayload = {
    sub: 'client-id',
    email: 'client@example.com',
    role: Role.CLIENT,
    cinemaId: null,
  };
  const activeOrder = () => ({
    id: 'order-id',
    userId: client.sub,
    showtimeId: 'showtime-id',
    externalReference: 'CINEMAX-reference',
    status: OrderStatus.PENDING,
    paymentStatus: PaymentStatus.PENDING,
    paymentId: null,
    preferenceId: null,
    checkoutUrl: null,
    totalAmount: new Prisma.Decimal('25.00'),
    seatHolds: [
      {
        id: 'hold-1',
        orderId: 'order-id',
        showtimeId: 'showtime-id',
        seatId: 'seat-1',
        price,
        status: 'PENDING',
        expiresAt: future,
      },
      {
        id: 'hold-2',
        orderId: 'order-id',
        showtimeId: 'showtime-id',
        seatId: 'seat-2',
        price,
        status: 'PENDING',
        expiresAt: future,
      },
    ],
    user: { email: client.email },
    showtime: { movie: { title: 'Test Movie' } },
  });

  beforeEach(async () => {
    jest.useFakeTimers().setSystemTime(now);
    jest.clearAllMocks();
    generatedTicketCodes.length = 0;
    tx.$queryRaw.mockResolvedValue([{ id: 'locked' }]);
    tx.showtime.findUnique.mockResolvedValue({ roomId: 'room-id' });
    tx.order.findUnique.mockResolvedValue(activeOrder());
    tx.order.update.mockResolvedValue({});
    tx.order.updateMany.mockResolvedValue({ count: 1 });
    tx.seatHold.count.mockResolvedValue(2);
    tx.seatHold.updateMany.mockResolvedValue({ count: 2 });
    tx.seatHold.findMany.mockResolvedValue([]);
    tx.ticket.findMany.mockResolvedValue([]);
    tx.ticket.create.mockImplementation(
      ({ data }: { data: { seatId: string; code: string } }) => {
        generatedTicketCodes.push(data.code);
        return Promise.resolve({
          id: `ticket-${data.seatId}`,
          code: data.code,
        });
      },
    );
    prisma.order.findFirst.mockResolvedValue(activeOrder());
    prisma.order.findUnique.mockResolvedValue({
      id: 'order-id',
      showtimeId: 'showtime-id',
    });
    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
    );
    mercadoPago.createPreference.mockResolvedValue({
      id: 'preference-id',
      checkoutUrl: 'https://sandbox.mercadopago.com/checkout',
    });
    mercadoPago.getPayment.mockResolvedValue({
      id: 'payment-id',
      status: 'approved',
      externalReference: 'CINEMAX-reference',
      transactionAmount: 25,
      currency: 'ARS',
    });
    mercadoPago.isValidWebhookSignature.mockReturnValue(true);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentService,
        { provide: PrismaService, useValue: prisma },
        { provide: MercadoPagoClient, useValue: mercadoPago },
      ],
    }).compile();

    service = module.get(PaymentService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('creates and persists one Checkout Pro preference for the owning client', async () => {
    tx.order.findUnique.mockResolvedValue({
      id: 'order-id',
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      preferenceId: null,
      checkoutUrl: null,
    });
    tx.order.update.mockResolvedValue({
      id: 'order-id',
      preferenceId: 'preference-id',
      checkoutUrl: 'https://sandbox.mercadopago.com/checkout',
    });

    await expect(service.createCheckout('order-id', client)).resolves.toEqual({
      orderId: 'order-id',
      preferenceId: 'preference-id',
      checkoutUrl: 'https://sandbox.mercadopago.com/checkout',
    });
    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'order-id', userId: client.sub },
      }),
    );
    expect(mercadoPago.createPreference).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-id',
        amount: 25,
        email: client.email,
      }),
    );
  });

  it('does not create a checkout for another user order', async () => {
    prisma.order.findFirst.mockResolvedValue(null);

    await expect(service.createCheckout('order-id', client)).rejects.toThrow(
      NotFoundException,
    );
    expect(mercadoPago.createPreference).not.toHaveBeenCalled();
  });

  it('returns a saved checkout link without creating another preference', async () => {
    const order = activeOrder();
    order.preferenceId = 'saved-preference';
    order.checkoutUrl = 'https://sandbox.mercadopago.com/existing';
    prisma.order.findFirst.mockResolvedValue(order);

    await expect(service.createCheckout('order-id', client)).resolves.toEqual({
      orderId: 'order-id',
      preferenceId: 'saved-preference',
      checkoutUrl: 'https://sandbox.mercadopago.com/existing',
    });
    expect(mercadoPago.createPreference).not.toHaveBeenCalled();
  });

  it('marks an expired order and its holds before rejecting checkout', async () => {
    const order = activeOrder();
    order.seatHolds.forEach((hold) => {
      hold.expiresAt = new Date('2026-12-01T11:59:00.000Z');
    });
    prisma.order.findFirst.mockResolvedValue(order);

    await expect(service.createCheckout('order-id', client)).rejects.toThrow(
      ConflictException,
    );

    expect(tx.seatHold.updateMany).toHaveBeenCalled();
    expect(tx.order.updateMany).toHaveBeenCalled();
  });

  it('rejects webhook notifications with an invalid signature before retrieving payment', async () => {
    mercadoPago.isValidWebhookSignature.mockReturnValue(false);

    await expect(
      service.handleWebhook({
        paymentId: 'payment-id',
        signature: 'invalid',
        requestId: 'request-id',
        eventType: 'payment',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(mercadoPago.getPayment).not.toHaveBeenCalled();
  });

  it('retrieves the payment from Mercado Pago and issues tickets only when approved', async () => {
    await expect(
      service.handleWebhook({
        paymentId: 'payment-id',
        signature: 'valid',
        requestId: 'request-id',
        eventType: 'payment',
      }),
    ).resolves.toEqual({
      received: true,
      orderStatus: OrderStatus.PAID,
      ticketsCreated: 2,
    });

    expect(mercadoPago.getPayment).toHaveBeenCalledWith('payment-id');
    expect(tx.ticket.create).toHaveBeenCalledTimes(2);
    expect(tx.seatHold.updateMany).toHaveBeenCalledWith({
      where: { orderId: 'order-id', status: 'PENDING' },
      data: { status: 'CONVERTED' },
    });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-id' },
      data: {
        status: OrderStatus.PAID,
        paymentStatus: PaymentStatus.APPROVED,
        paymentId: 'payment-id',
      },
    });

    expect(generatedTicketCodes[0]).toMatch(
      /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/,
    );
  });

  it('retries a unique ticket code collision without masking other conflicts', async () => {
    tx.ticket.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('duplicate ticket code', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: 'Ticket_code_key' },
      }),
    );

    await expect(
      service.handleWebhook({
        paymentId: 'payment-id',
        signature: 'valid',
        requestId: 'request-id',
      }),
    ).resolves.toMatchObject({
      orderStatus: OrderStatus.PAID,
      ticketsCreated: 2,
    });
    expect(tx.ticket.create).toHaveBeenCalledTimes(3);
  });

  it('does not issue tickets when an approved payment arrives after holds expire', async () => {
    const order = activeOrder();
    order.status = OrderStatus.EXPIRED;
    order.seatHolds.forEach((hold) => {
      hold.status = 'EXPIRED';
      hold.expiresAt = new Date('2026-12-01T11:59:00.000Z');
    });
    tx.order.findUnique.mockResolvedValue(order);

    await expect(
      service.handleWebhook({
        paymentId: 'payment-id',
        signature: 'valid',
        requestId: 'request-id',
      }),
    ).resolves.toMatchObject({
      orderStatus: OrderStatus.REQUIRES_REVIEW,
      requiresManualReview: true,
    });
    expect(tx.ticket.create).not.toHaveBeenCalled();
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-id' },
      data: {
        status: OrderStatus.REQUIRES_REVIEW,
        paymentStatus: PaymentStatus.APPROVED,
        paymentId: 'payment-id',
      },
    });
  });

  it('rejects payments whose amount differs from the order', async () => {
    mercadoPago.getPayment.mockResolvedValue({
      id: 'payment-id',
      status: 'approved',
      externalReference: 'CINEMAX-reference',
      transactionAmount: 20,
      currency: 'ARS',
    });

    await expect(
      service.handleWebhook({
        paymentId: 'payment-id',
        signature: 'valid',
        requestId: 'request-id',
      }),
    ).rejects.toThrow('importe o la moneda');
    expect(tx.ticket.create).not.toHaveBeenCalled();
  });

  it('rejects payments that are not in Argentine pesos', async () => {
    mercadoPago.getPayment.mockResolvedValue({
      id: 'payment-id',
      status: 'approved',
      externalReference: 'CINEMAX-reference',
      transactionAmount: 25,
      currency: 'BRL',
    });

    await expect(
      service.handleWebhook({
        paymentId: 'payment-id',
        signature: 'valid',
        requestId: 'request-id',
      }),
    ).rejects.toThrow('importe o la moneda');
    expect(tx.ticket.create).not.toHaveBeenCalled();
  });

  it('expires reservations when Mercado Pago reports a rejected payment', async () => {
    mercadoPago.getPayment.mockResolvedValue({
      id: 'payment-id',
      status: 'rejected',
      externalReference: 'CINEMAX-reference',
      transactionAmount: 25,
      currency: 'ARS',
    });

    await service.handleWebhook({
      paymentId: 'payment-id',
      signature: 'valid',
      requestId: 'request-id',
    });

    expect(tx.seatHold.updateMany).toHaveBeenCalledWith({
      where: { orderId: 'order-id', status: 'PENDING' },
      data: { status: 'EXPIRED' },
    });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-id' },
      data: {
        status: OrderStatus.FAILED,
        paymentStatus: PaymentStatus.REJECTED,
        paymentId: 'payment-id',
      },
    });
  });

  it('processes duplicate approved webhook notifications idempotently', async () => {
    const order = activeOrder();
    order.status = OrderStatus.PAID;
    order.paymentStatus = PaymentStatus.APPROVED;
    order.paymentId = 'payment-id';
    tx.order.findUnique.mockResolvedValue(order);

    await expect(
      service.handleWebhook({
        paymentId: 'payment-id',
        signature: 'valid',
        requestId: 'request-id',
      }),
    ).resolves.toMatchObject({
      duplicate: true,
      orderStatus: OrderStatus.PAID,
    });
    expect(tx.ticket.create).not.toHaveBeenCalled();
  });

  it('records a later refund for a previously approved payment for review', async () => {
    const order = activeOrder();
    order.status = OrderStatus.PAID;
    order.paymentStatus = PaymentStatus.APPROVED;
    order.paymentId = 'payment-id';
    tx.order.findUnique.mockResolvedValue(order);
    mercadoPago.getPayment.mockResolvedValue({
      id: 'payment-id',
      status: 'refunded',
      externalReference: 'CINEMAX-reference',
      transactionAmount: 25,
      currency: 'ARS',
    });

    await service.handleWebhook({
      paymentId: 'payment-id',
      signature: 'valid',
      requestId: 'request-id',
    });

    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-id' },
      data: {
        status: OrderStatus.REQUIRES_REVIEW,
        paymentStatus: PaymentStatus.REFUNDED,
      },
    });
  });
});
