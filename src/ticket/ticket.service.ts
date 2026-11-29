import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TicketStatus } from '@prisma/client';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { AccessScopeService } from 'src/auth/services/access-scope.service';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class TicketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessScopeService: AccessScopeService,
  ) {}

  async validate(code: string, user: JwtPayload) {
    const currentUser = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { role: true, cinemaId: true },
    });

    if (!currentUser) {
      throw new ForbiddenException(
        'La cuenta no tiene acceso a validación de tickets',
      );
    }

    const cinemaId = this.accessScopeService.getCinemaIdForTicketValidation({
      ...user,
      role: currentUser.role,
      cinemaId: currentUser.cinemaId,
    });
    const ticket = await this.prisma.ticket.findFirst({
      where: {
        code,
        ...(cinemaId !== null && {
          showtime: { room: { cinemaId } },
        }),
      },
      select: {
        id: true,
        code: true,
        status: true,
        showtime: {
          select: {
            startTime: true,
            movie: { select: { title: true } },
            room: { select: { name: true } },
          },
        },
        seat: {
          select: {
            position: {
              select: {
                row: true,
                column: true,
              },
            },
          },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket no encontrado');
    }

    if (ticket.status === TicketStatus.USED) {
      throw new ConflictException('El ticket ya fue utilizado');
    }

    if (ticket.status !== TicketStatus.PAID) {
      throw new ConflictException(
        'El ticket no está habilitado para validación',
      );
    }

    const usedAt = new Date();
    const result = await this.prisma.ticket.updateMany({
      where: {
        id: ticket.id,
        status: TicketStatus.PAID,
      },
      data: {
        status: TicketStatus.USED,
        usedAt,
        validatedById: user.sub,
      },
    });

    if (result.count !== 1) {
      throw new ConflictException('El ticket ya fue utilizado');
    }

    return {
      valid: true,
      ticket: {
        id: ticket.id,
        code: ticket.code,
        status: TicketStatus.USED,
        usedAt,
      },
      showtime: {
        movieTitle: ticket.showtime.movie.title,
        startTime: ticket.showtime.startTime,
        roomName: ticket.showtime.room.name,
      },
      seat: ticket.seat.position,
    };
  }
}
