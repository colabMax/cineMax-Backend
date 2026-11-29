import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { ROLES_KEY } from 'src/common/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles/roles.guard';
import { CinemaService } from 'src/cinema/cinema.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { UserController } from './user.controller';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  const prisma = {
    $transaction: jest.fn(),
    user: {
      findMany: jest.fn(),
    },
  };
  const tx = {
    user: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
  };
  const cinemaService = {
    getCinemaById: jest.fn(),
  };

  beforeEach(async () => {
    prisma.user.findMany.mockReset().mockResolvedValue([]);
    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
    );
    tx.user.findUnique
      .mockReset()
      .mockImplementation(({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === 'admin-id'
            ? { role: Role.SUPER_ADMIN, cinemaId: null }
            : { id: 'user-id', role: Role.CLIENT },
        ),
      );
    tx.user.updateMany.mockReset().mockResolvedValue({ count: 1 });
    tx.user.findUniqueOrThrow.mockReset().mockResolvedValue({
      id: 'user-id',
      email: 'operator@example.com',
      name: 'Operator',
      role: Role.OPERATOR,
      cinemaId: 'cinema-id',
    });
    cinemaService.getCinemaById
      .mockReset()
      .mockResolvedValue({ id: 'cinema-id' });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: PrismaService, useValue: prisma },
        { provide: CinemaService, useValue: cinemaService },
      ],
    }).compile();

    service = module.get(UserService);
  });

  it('returns only non-sensitive user fields', async () => {
    await service.findAll();

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatarUrl: true,
        role: true,
        cinemaId: true,
        profileCompleted: true,
        emailVerified: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  });

  it('restricts the user list endpoint to super administrators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      UserController.prototype,
      'findAll',
    )?.value as object;

    expect(Reflect.getMetadata('__guards__', handler)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([Role.SUPER_ADMIN]);
  });

  it('assigns a client to an operator role at a validated cinema', async () => {
    await expect(
      service.assignCinemaOperator('user-id', 'cinema-id', 'admin-id'),
    ).resolves.toEqual({
      id: 'user-id',
      email: 'operator@example.com',
      name: 'Operator',
      role: Role.OPERATOR,
      cinemaId: 'cinema-id',
    });

    expect(cinemaService.getCinemaById).toHaveBeenCalledWith('cinema-id');
    expect(tx.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'user-id',
        role: { in: [Role.CLIENT, Role.OPERATOR] },
      },
      data: { role: Role.OPERATOR, cinemaId: 'cinema-id' },
    });
  });

  it('does not demote administrators when assigning an operator', async () => {
    tx.user.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === 'admin-id'
            ? { role: Role.SUPER_ADMIN, cinemaId: null }
            : { id: 'user-id', role: Role.ADMIN_CINEMA },
        ),
    );

    await expect(
      service.assignCinemaOperator('user-id', 'cinema-id', 'admin-id'),
    ).rejects.toThrow('Solo se pueden asignar como operadores');
    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('allows cinema admins and super administrators to assign operators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      UserController.prototype,
      'assignCinemaOperator',
    )?.value as object;

    expect(Reflect.getMetadata('__guards__', handler)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.SUPER_ADMIN,
      Role.ADMIN_CINEMA,
    ]);
  });

  it('allows a cinema admin to assign an operator to their own cinema', async () => {
    tx.user.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === 'admin-id'
            ? { role: Role.ADMIN_CINEMA, cinemaId: 'cinema-id' }
            : { id: 'user-id', role: Role.CLIENT },
        ),
    );

    await service.assignCinemaOperator('user-id', 'cinema-id', 'admin-id');

    expect(cinemaService.getCinemaById).toHaveBeenCalledWith('cinema-id');
    expect(tx.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'user-id',
        role: { in: [Role.CLIENT, Role.OPERATOR] },
      },
      data: { role: Role.OPERATOR, cinemaId: 'cinema-id' },
    });
  });

  it('prevents a cinema admin from assigning an operator to another cinema', async () => {
    tx.user.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === 'admin-id'
            ? { role: Role.ADMIN_CINEMA, cinemaId: 'cinema-id' }
            : { id: 'user-id', role: Role.CLIENT },
        ),
    );

    await expect(
      service.assignCinemaOperator('user-id', 'other-cinema-id', 'admin-id'),
    ).rejects.toThrow('Solo puedes asignar operadores a tu propio cine');
    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });
});
