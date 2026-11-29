import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { CatalogQueryDto } from './dto/catalog-query.dto';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;

function getZonedDateRange(date: string, timeZone: string) {
  const [year, month, day] = date.split('-').map(Number);
  const localStart = Date.UTC(year, month - 1, day);
  const parsedDate = new Date(localStart);

  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    throw new BadRequestException('La fecha debe ser un día calendario válido');
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const toUtc = (localTimestamp: number) => {
    let utcTimestamp = localTimestamp;
    for (let attempt = 0; attempt < 3; attempt++) {
      const parts = formatter.formatToParts(new Date(utcTimestamp));
      const values = Object.fromEntries(
        parts.map(({ type, value }) => [type, value]),
      );
      const representedAsUtc = Date.UTC(
        Number(values.year),
        Number(values.month) - 1,
        Number(values.day),
        Number(values.hour),
        Number(values.minute),
        Number(values.second),
      );
      utcTimestamp += localTimestamp - representedAsUtc;
    }
    return new Date(utcTimestamp);
  };

  return {
    start: toUtc(localStart),
    end: toUtc(Date.UTC(year, month - 1, day + 1)),
  };
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async getByCinema(query: CatalogQueryDto) {
    const {
      cinemaId,
      q,
      genre,
      date,
      page = DEFAULT_PAGE,
      limit = DEFAULT_LIMIT,
    } = query;
    const cinema = await this.prisma.cinema.findUnique({
      where: { id: cinemaId },
      select: {
        id: true,
        name: true,
        address: true,
        province: true,
        timeZone: true,
      },
    });

    if (!cinema) {
      throw new NotFoundException(`Cine con id ${cinemaId} no encontrado`);
    }

    const now = new Date();
    const dateRange = date
      ? getZonedDateRange(date, cinema.timeZone)
      : undefined;
    const showtimeStart =
      dateRange && dateRange.start > now ? dateRange.start : now;
    const showtimeFilter: Prisma.ShowtimeWhereInput = {
      startTime: {
        gte: showtimeStart,
        ...(dateRange && { lt: dateRange.end }),
      },
    };
    const movieFilter: Prisma.MovieWhereInput = {
      cinemaId,
      ...(q && { title: { contains: q, mode: 'insensitive' } }),
      ...(genre && { genre: { has: genre } }),
      showtimes: { some: showtimeFilter },
    };
    const skip = (page - 1) * limit;

    const [movies, total] = await Promise.all([
      this.prisma.movie.findMany({
        where: movieFilter,
        orderBy: { title: 'asc' },
        skip,
        take: limit,
        select: {
          id: true,
          title: true,
          description: true,
          duration: true,
          posterUrl: true,
          trailerUrl: true,
          rating: true,
          releaseDate: true,
          genre: true,
          showtimes: {
            where: showtimeFilter,
            orderBy: { startTime: 'asc' },
            select: {
              id: true,
              price: true,
              startTime: true,
              room: { select: { id: true, name: true } },
            },
          },
        },
      }),
      this.prisma.movie.count({ where: movieFilter }),
    ]);

    return {
      cinema,
      movies,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
