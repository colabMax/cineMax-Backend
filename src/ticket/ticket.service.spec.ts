import { ConflictException, NotFoundException } from '@nestjs/common';
import { TicketStatus, Role } from '@prisma/client';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { AccessScopeService } from 'src/auth/services/access-scope.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { TicketService } from './ticket.service';

describe('TicketService', () => {
  const now = new Date('2026-12-01T12:00:00.000Z');
  const accessScopeService = {
    getCinemaIdForTicketValidation: jest.fn(),
  };
  const prisma = {
    user: {
      findUnique: jest.fn(),
    },
    ticket: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const operator: JwtPayload = {
    sub: 'operator-id',
    email: 'operator@example.com',
    role: Role.OPERATOR,
    cinemaId: 'cinema-id',
  };
  const ticket = () => ({
    id: 'ticket-id',
    code: '23456789ABCD',
    status: TicketStatus.PAID,
    showtime: {
      startTime: new Date('2026-12-01T14:00:00.000Z'),
      movie: { title: 'Test Movie' },
      room: { name: 'Room 1' },
    },
    seat: { position: { row: 'A', column: 1 } },
  });
  let service: TicketService;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
    jest.clearAllMocks();
    accessScopeService.getCinemaIdForTicketValidation.mockReturnValue(
      'cinema-id',
    );
    prisma.user.findUnique.mockResolvedValue({
      role: Role.OPERATOR,
      cinemaId: 'cinema-id',
    });
    prisma.ticket.findFirst.mockResolvedValue(ticket());
    prisma.ticket.updateMany.mockResolvedValue({ count: 1 });
    service = new TicketService(
      prisma as unknown as PrismaService,
      accessScopeService as unknown as AccessScopeService,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('marks a paid ticket as used and records the validating operator', async () => {
    await expect(service.validate('23456789ABCD', operator)).resolves.toEqual({
      valid: true,
      ticket: {
        id: 'ticket-id',
        code: '23456789ABCD',
        status: TicketStatus.USED,
        usedAt: now,
      },
      showtime: {
        movieTitle: 'Test Movie',
        startTime: new Date('2026-12-01T14:00:00.000Z'),
        roomName: 'Room 1',
      },
      seat: { row: 'A', column: 1 },
    });

    expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          code: '23456789ABCD',
          showtime: { room: { cinemaId: 'cinema-id' } },
        },
      }),
    );
    expect(prisma.ticket.updateMany).toHaveBeenCalledWith({
      where: { id: 'ticket-id', status: TicketStatus.PAID },
      data: {
        status: TicketStatus.USED,
        usedAt: now,
        validatedById: operator.sub,
      },
    });
  });

  it('does not reveal tickets from another cinema', async () => {
    prisma.ticket.findFirst.mockResolvedValue(null);

    await expect(service.validate('23456789ABCD', operator)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.ticket.updateMany).not.toHaveBeenCalled();
  });

  it('allows super administrators to validate tickets without cinema filtering', async () => {
    accessScopeService.getCinemaIdForTicketValidation.mockReturnValue(null);
    prisma.user.findUnique.mockResolvedValue({
      role: Role.SUPER_ADMIN,
      cinemaId: null,
    });
    const superAdmin: JwtPayload = {
      ...operator,
      sub: 'super-admin-id',
      role: Role.SUPER_ADMIN,
      cinemaId: null,
    };

    await service.validate('23456789ABCD', superAdmin);

    expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { code: '23456789ABCD' },
      }),
    );
    expect(prisma.ticket.updateMany).toHaveBeenCalledWith({
      where: { id: 'ticket-id', status: TicketStatus.PAID },
      data: {
        status: TicketStatus.USED,
        usedAt: now,
        validatedById: superAdmin.sub,
      },
    });
  });

  it('rejects a ticket that was already used', async () => {
    prisma.ticket.findFirst.mockResolvedValue({
      ...ticket(),
      status: TicketStatus.USED,
    });

    await expect(service.validate('23456789ABCD', operator)).rejects.toThrow(
      ConflictException,
    );
    expect(prisma.ticket.updateMany).not.toHaveBeenCalled();
  });

  it('rejects concurrent validation when another request already consumed the ticket', async () => {
    prisma.ticket.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.validate('23456789ABCD', operator)).rejects.toThrow(
      'El ticket ya fue utilizado',
    );
  });

  it('uses the current cinema assignment instead of a stale JWT scope', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: Role.OPERATOR,
      cinemaId: 'reassigned-cinema-id',
    });
    accessScopeService.getCinemaIdForTicketValidation.mockImplementation(
      (currentUser: JwtPayload) => currentUser.cinemaId,
    );

    await service.validate('23456789ABCD', operator);

    expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          code: '23456789ABCD',
          showtime: { room: { cinemaId: 'reassigned-cinema-id' } },
        },
      }),
    );
  });
});
