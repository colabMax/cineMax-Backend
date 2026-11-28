import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CatalogService } from './catalog.service';

describe('CatalogService', () => {
  const prisma = {
    cinema: { findUnique: jest.fn() },
    movie: { findMany: jest.fn(), count: jest.fn() },
  };
  let service: CatalogService;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.cinema.findUnique.mockResolvedValue({
      id: 'cinema-id',
      name: 'Cine Formosa',
      address: 'Av. Principal 100',
      province: 'FORMOSA',
      timeZone: 'America/Argentina/Buenos_Aires',
    });
    prisma.movie.findMany.mockResolvedValue([]);
    prisma.movie.count.mockResolvedValue(0);
    const module: TestingModule = await Test.createTestingModule({
      providers: [CatalogService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(CatalogService);
  });

  it('filters future showtimes by the selected cinema local date', async () => {
    const result = await service.getByCinema({
      cinemaId: 'cinema-id',
      date: '2030-07-14',
    });

    expect(result).toEqual(
      expect.objectContaining({
        cinema: expect.objectContaining({ id: 'cinema-id' }),
        movies: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }),
    );

    const movieQuery = prisma.movie.findMany.mock.calls[0][0];
    expect(movieQuery.where.showtimes.some.startTime.gte).toEqual(
      new Date('2030-07-14T03:00:00.000Z'),
    );
    expect(movieQuery.where.showtimes.some.startTime.lt).toEqual(
      new Date('2030-07-15T03:00:00.000Z'),
    );
    expect(movieQuery.select.showtimes.where).toEqual(
      movieQuery.where.showtimes.some,
    );
  });

  it('combines search, genre and pagination filters', async () => {
    await service.getByCinema({
      cinemaId: 'cinema-id',
      q: 'avatar',
      genre: 'Ciencia ficción',
      page: 2,
      limit: 10,
    });

    expect(prisma.movie.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          cinemaId: 'cinema-id',
          title: { contains: 'avatar', mode: 'insensitive' },
          genre: { has: 'Ciencia ficción' },
          showtimes: {
            some: { startTime: { gte: expect.any(Date) } },
          },
        }),
        skip: 10,
        take: 10,
        orderBy: { title: 'asc' },
      }),
    );
    expect(prisma.movie.count).toHaveBeenCalledWith({
      where: expect.objectContaining({ cinemaId: 'cinema-id' }),
    });
  });

  it('uses the cinema timezone across daylight-saving transitions', async () => {
    prisma.cinema.findUnique.mockResolvedValue({
      id: 'cinema-id',
      name: 'Cinema New York',
      address: 'Main St',
      province: 'BUENOS_AIRES',
      timeZone: 'America/New_York',
    });

    await service.getByCinema({
      cinemaId: 'cinema-id',
      date: '2030-03-10',
    });

    const movieQuery = prisma.movie.findMany.mock.calls[0][0];
    expect(movieQuery.where.showtimes.some.startTime.gte).toEqual(
      new Date('2030-03-10T05:00:00.000Z'),
    );
    expect(movieQuery.where.showtimes.some.startTime.lt).toEqual(
      new Date('2030-03-11T04:00:00.000Z'),
    );
  });

  it('rejects calendar dates that do not exist', async () => {
    await expect(
      service.getByCinema({
        cinemaId: 'cinema-id',
        date: '2030-02-30',
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('returns not found when the selected cinema does not exist', async () => {
    prisma.cinema.findUnique.mockResolvedValue(null);

    await expect(
      service.getByCinema({ cinemaId: 'missing-cinema' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
