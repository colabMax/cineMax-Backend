import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, PaymentStatus, Prisma } from '@prisma/client';
import { randomInt } from 'node:crypto';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  MercadoPagoClient,
  MERCADO_PAGO_CURRENCY,
} from './mercado-pago.client';

const TICKET_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const TICKET_CODE_LENGTH = 12;

@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mercadoPago: MercadoPagoClient,
  ) {}

  async createCheckout(orderId: string, user: JwtPayload) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        userId: user.sub,
      },
      include: {
        seatHolds: true,
        user: { select: { email: true } },
        showtime: {
          include: {
            movie: { select: { title: true } },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order no encontrada');
    }

    if (
      order.status !== OrderStatus.PENDING ||
      order.paymentStatus !== PaymentStatus.PENDING
    ) {
      throw new ConflictException('La Order no está pendiente de pago');
    }

    const now = new Date();
    const activeHolds = order.seatHolds.filter(
      (hold) => hold.status === 'PENDING' && hold.expiresAt > now,
    );

    if (
      activeHolds.length === 0 ||
      activeHolds.length !== order.seatHolds.length
    ) {
      await this.expireOrder(
        order.id,
        order.showtimeId,
        order.showtime.roomId,
        now,
      );
      throw new ConflictException(
        'La reserva venció; crea una nueva Order para continuar',
      );
    }

    if (order.preferenceId && order.checkoutUrl) {
      return {
        orderId: order.id,
        preferenceId: order.preferenceId,
        checkoutUrl: order.checkoutUrl,
      };
    }

    const preference = await this.mercadoPago.createPreference({
      externalReference: order.externalReference,
      orderId: order.id,
      title: `${order.showtime.movie.title} - ${activeHolds.length} ticket(s)`,
      amount: Number(order.totalAmount),
      email: order.user.email,
      expiresAt: activeHolds.reduce(
        (earliest, hold) =>
          hold.expiresAt < earliest ? hold.expiresAt : earliest,
        activeHolds[0].expiresAt,
      ),
    });

    const checkout = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE
      `;

      const currentOrder = await tx.order.findUnique({
        where: { id: order.id },
        select: {
          id: true,
          status: true,
          paymentStatus: true,
          preferenceId: true,
          checkoutUrl: true,
        },
      });

      if (!currentOrder) {
        throw new NotFoundException('Order no encontrada');
      }

      if (currentOrder.preferenceId && currentOrder.checkoutUrl) {
        return {
          orderId: currentOrder.id,
          preferenceId: currentOrder.preferenceId,
          checkoutUrl: currentOrder.checkoutUrl,
        };
      }

      if (
        currentOrder.status !== OrderStatus.PENDING ||
        currentOrder.paymentStatus !== PaymentStatus.PENDING
      ) {
        throw new ConflictException('La Order ya no está pendiente de pago');
      }

      const now = new Date();
      const activeHoldCount = await tx.seatHold.count({
        where: {
          orderId: order.id,
          status: 'PENDING',
          expiresAt: { gt: now },
        },
      });

      if (activeHoldCount !== order.seatHolds.length) {
        await tx.seatHold.updateMany({
          where: {
            orderId: order.id,
            status: 'PENDING',
            expiresAt: { lte: now },
          },
          data: { status: 'EXPIRED' },
        });
        await tx.order.update({
          where: { id: order.id },
          data: { status: OrderStatus.EXPIRED },
        });
        return { expired: true as const };
      }

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          preferenceId: preference.id,
          checkoutUrl: preference.checkoutUrl,
        },
        select: { id: true, preferenceId: true, checkoutUrl: true },
      });

      return {
        orderId: updatedOrder.id,
        preferenceId: updatedOrder.preferenceId,
        checkoutUrl: updatedOrder.checkoutUrl,
      };
    });

    if ('expired' in checkout) {
      throw new ConflictException(
        'La reserva venció; crea una nueva Order para continuar',
      );
    }

    return checkout;
  }

  async handleWebhook(input: {
    paymentId: string;
    signature?: string;
    requestId?: string;
    eventType?: string;
  }) {
    if (input.eventType && input.eventType !== 'payment') {
      return { received: true, ignored: true };
    }

    if (
      !this.mercadoPago.isValidWebhookSignature(
        input.signature,
        input.requestId,
        input.paymentId,
      )
    ) {
      throw new BadRequestException('Firma de notificación inválida');
    }

    const payment = await this.mercadoPago.getPayment(input.paymentId);
    if (payment.id !== input.paymentId) {
      throw new BadRequestException(
        'El identificador del pago no coincide con la notificación',
      );
    }

    if (!payment.externalReference) {
      throw new BadRequestException(
        'El pago no contiene una referencia externa',
      );
    }

    const existingOrder = await this.prisma.order.findUnique({
      where: { externalReference: payment.externalReference },
      select: { id: true, showtimeId: true },
    });

    if (!existingOrder) {
      throw new NotFoundException('Order asociada al pago no encontrada');
    }

    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Showtime" WHERE "id" = ${existingOrder.showtimeId} FOR UPDATE
        `;
        const room = await tx.showtime.findUnique({
          where: { id: existingOrder.showtimeId },
          select: { roomId: true },
        });

        if (!room) {
          throw new NotFoundException(
            'Showtime asociada al pago no encontrada',
          );
        }

        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Room" WHERE "id" = ${room.roomId} FOR UPDATE
        `;
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Order" WHERE "id" = ${existingOrder.id} FOR UPDATE
        `;

        const order = await tx.order.findUnique({
          where: { id: existingOrder.id },
          include: { seatHolds: true },
        });

        if (!order) {
          throw new NotFoundException('Order asociada al pago no encontrada');
        }

        if (
          !new Prisma.Decimal(payment.transactionAmount).equals(
            order.totalAmount,
          ) ||
          payment.currency !== MERCADO_PAGO_CURRENCY
        ) {
          throw new BadRequestException(
            'El importe o la moneda del pago no coinciden con la Order',
          );
        }

        if (
          order.paymentId === payment.id &&
          (payment.status === 'refunded' || payment.status === 'charged_back')
        ) {
          await tx.order.update({
            where: { id: order.id },
            data: {
              status: OrderStatus.REQUIRES_REVIEW,
              paymentStatus:
                payment.status === 'refunded'
                  ? PaymentStatus.REFUNDED
                  : PaymentStatus.CHARGED_BACK,
            },
          });
          return {
            received: true,
            orderStatus: OrderStatus.REQUIRES_REVIEW,
            paymentStatus: payment.status,
          };
        }

        if (order.paymentId === payment.id) {
          return {
            received: true,
            orderStatus: order.status,
            duplicate: true,
          };
        }

        if (order.paymentId && order.paymentId !== payment.id) {
          await tx.order.update({
            where: { id: order.id },
            data: { status: OrderStatus.REQUIRES_REVIEW },
          });
          return {
            received: true,
            orderStatus: OrderStatus.REQUIRES_REVIEW,
            duplicatePayment: true,
          };
        }

        switch (payment.status) {
          case 'approved':
            return this.processApprovedPayment(tx, order, payment.id);
          case 'rejected':
          case 'cancelled':
            await tx.seatHold.updateMany({
              where: { orderId: order.id, status: 'PENDING' },
              data: { status: 'EXPIRED' },
            });
            await tx.order.update({
              where: { id: order.id },
              data: {
                status:
                  order.status === OrderStatus.EXPIRED
                    ? OrderStatus.EXPIRED
                    : OrderStatus.FAILED,
                paymentStatus: PaymentStatus.REJECTED,
                paymentId: payment.id,
              },
            });
            break;
          case 'refunded':
            await tx.order.update({
              where: { id: order.id },
              data: {
                status: OrderStatus.REQUIRES_REVIEW,
                paymentStatus: PaymentStatus.REFUNDED,
                paymentId: payment.id,
              },
            });
            break;
          case 'charged_back':
            await tx.order.update({
              where: { id: order.id },
              data: {
                status: OrderStatus.REQUIRES_REVIEW,
                paymentStatus: PaymentStatus.CHARGED_BACK,
                paymentId: payment.id,
              },
            });
            break;
          case 'pending':
          case 'in_process':
          case 'authorized':
            break;
          default:
            throw new BadRequestException(
              `Estado de pago de Mercado Pago no reconocido: ${payment.status}`,
            );
        }

        return {
          received: true,
          orderStatus: order.status,
          paymentStatus: payment.status,
        };
      },
      { timeout: 15000 },
    );
  }

  private async processApprovedPayment(
    tx: Prisma.TransactionClient,
    order: Prisma.OrderGetPayload<{ include: { seatHolds: true } }>,
    paymentId: string,
  ) {
    if (order.status === OrderStatus.PAID) {
      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.REQUIRES_REVIEW },
      });
      return {
        received: true,
        orderStatus: OrderStatus.REQUIRES_REVIEW,
        duplicatePayment: true,
      };
    }

    const now = new Date();
    const activeHolds = order.seatHolds.filter(
      (hold) => hold.status === 'PENDING' && hold.expiresAt > now,
    );
    const allHoldsActive =
      activeHolds.length > 0 && activeHolds.length === order.seatHolds.length;
    const seatIds = order.seatHolds.map((hold) => hold.seatId);

    const [tickets, competingHolds] = await Promise.all([
      allHoldsActive
        ? tx.ticket.findMany({
            where: {
              showtimeId: order.showtimeId,
              seatId: { in: seatIds },
            },
            select: { seatId: true },
          })
        : Promise.resolve([]),
      allHoldsActive
        ? tx.seatHold.findMany({
            where: {
              showtimeId: order.showtimeId,
              seatId: { in: seatIds },
              orderId: { not: order.id },
              status: 'PENDING',
              expiresAt: { gt: now },
            },
            select: { seatId: true },
          })
        : Promise.resolve([]),
    ]);

    if (
      !allHoldsActive ||
      tickets.length > 0 ||
      competingHolds.length > 0 ||
      order.status !== OrderStatus.PENDING
    ) {
      await tx.seatHold.updateMany({
        where: { orderId: order.id, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.REQUIRES_REVIEW,
          paymentStatus: PaymentStatus.APPROVED,
          paymentId,
        },
      });

      return {
        received: true,
        orderStatus: OrderStatus.REQUIRES_REVIEW,
        requiresManualReview: true,
      };
    }

    for (const hold of activeHolds) {
      await this.createTicketWithUniqueCode(tx, {
        orderId: order.id,
        userId: order.userId,
        showtimeId: order.showtimeId,
        seatId: hold.seatId,
        price: hold.price,
      });
    }

    await tx.seatHold.updateMany({
      where: { orderId: order.id, status: 'PENDING' },
      data: { status: 'CONVERTED' },
    });
    await tx.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.PAID,
        paymentStatus: PaymentStatus.APPROVED,
        paymentId,
      },
    });

    return {
      received: true,
      orderStatus: OrderStatus.PAID,
      ticketsCreated: activeHolds.length,
    };
  }

  private async createTicketWithUniqueCode(
    tx: Prisma.TransactionClient,
    data: {
      orderId: string;
      userId: string;
      showtimeId: string;
      seatId: string;
      price: Prisma.Decimal;
    },
  ) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await tx.ticket.create({
          data: {
            ...data,
            code: this.createTicketCode(),
          },
        });
      } catch (error) {
        if (this.isTicketCodeConflict(error) && attempt < 2) {
          continue;
        }

        throw error;
      }
    }

    throw new ConflictException('No se pudo generar un código de ticket único');
  }

  private isTicketCodeConflict(error: unknown): boolean {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== 'P2002'
    ) {
      return false;
    }

    const target = error.meta?.target;
    if (typeof target === 'string') {
      return target.toLowerCase().includes('code');
    }

    return Array.isArray(target) && target.includes('code');
  }

  private createTicketCode(): string {
    return Array.from(
      { length: TICKET_CODE_LENGTH },
      () => TICKET_CODE_ALPHABET[randomInt(TICKET_CODE_ALPHABET.length)],
    ).join('');
  }

  private async expireOrder(
    orderId: string,
    showtimeId: string,
    roomId: string,
    now: Date,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Showtime" WHERE "id" = ${showtimeId} FOR UPDATE
      `;
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Room" WHERE "id" = ${roomId} FOR UPDATE
      `;
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE
      `;
      await tx.seatHold.updateMany({
        where: {
          orderId,
          status: 'PENDING',
          expiresAt: { lte: now },
        },
        data: { status: 'EXPIRED' },
      });
      await tx.order.updateMany({
        where: {
          id: orderId,
          status: 'PENDING',
          seatHolds: {
            none: {
              status: 'PENDING',
              expiresAt: { gt: now },
            },
          },
        },
        data: { status: 'EXPIRED' },
      });
    });
  }
}
