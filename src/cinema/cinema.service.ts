import { Injectable, NotFoundException } from '@nestjs/common';
import { Province } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateCinemaDto } from './dto/create-cinema.dto';

@Injectable()
export class CinemaService {
  constructor(private readonly prisma: PrismaService) {}

  async createCinema(createCinemaDto: CreateCinemaDto) {
    return this.prisma.cinema.create({
      data: {
        name: createCinemaDto.name,
        address: createCinemaDto.address,
        province: createCinemaDto.province,
        ...(createCinemaDto.timeZone && { timeZone: createCinemaDto.timeZone }),
      },
    });
  }

  async getProvincesWithCinemas() {
    const provinces = await this.prisma.cinema.groupBy({
      by: ['province'],
      _count: { _all: true },
      orderBy: { province: 'asc' },
    });

    return provinces.map(({ province, _count }) => ({
      province,
      cinemasCount: _count._all,
    }));
  }

  async getAllCinemas(province?: Province) {
    return this.prisma.cinema.findMany({
      ...(province && { where: { province } }),
      orderBy: province ? { name: 'asc' } : { createdAt: 'desc' },
    });
  }

  async getCinemaById(id: string) {
    const cinema = await this.prisma.cinema.findUnique({
      where: { id },
    });

    if (!cinema) {
      throw new NotFoundException(`Cine con id ${id} no encontrado`);
    }

    return cinema;
  }
}
