import { Test, TestingModule } from '@nestjs/testing';
import { Province } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { CinemaService } from './cinema.service';

describe('CinemaService', () => {
  const prisma = {
    cinema: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      groupBy: jest.fn(),
    },
  };
  let service: CinemaService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [CinemaService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(CinemaService);
  });

  it('lists only provinces that have cinemas with their counts', async () => {
    prisma.cinema.groupBy.mockResolvedValue([
      { province: Province.FORMOSA, _count: { _all: 2 } },
      { province: Province.SALTA, _count: { _all: 1 } },
    ]);

    await expect(service.getProvincesWithCinemas()).resolves.toEqual([
      { province: Province.FORMOSA, cinemasCount: 2 },
      { province: Province.SALTA, cinemasCount: 1 },
    ]);
    expect(prisma.cinema.groupBy).toHaveBeenCalledWith({
      by: ['province'],
      _count: { _all: true },
      orderBy: { province: 'asc' },
    });
  });

  it('filters cinemas by the selected province', async () => {
    prisma.cinema.findMany.mockResolvedValue([]);

    await service.getAllCinemas(Province.FORMOSA);

    expect(prisma.cinema.findMany).toHaveBeenCalledWith({
      where: { province: Province.FORMOSA },
      orderBy: { name: 'asc' },
    });
  });

  it('requires an explicit province when creating a cinema', async () => {
    const dto = {
      name: 'Cine Formosa',
      address: 'Av. Principal 100',
      province: Province.FORMOSA,
    };
    prisma.cinema.create.mockResolvedValue(dto);

    await service.createCinema(dto);

    expect(prisma.cinema.create).toHaveBeenCalledWith({ data: dto });
  });
});
