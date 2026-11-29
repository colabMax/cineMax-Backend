import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from './../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto/create-user.dto';
import * as bcrypt from 'bcrypt';
import { CinemaService } from 'src/cinema/cinema.service';
import { Role } from '@prisma/client';

@Injectable()
export class UserService {
  constructor(
    private prisma: PrismaService,
    private cinemaService: CinemaService,
  ) {}

  async findAll() {
    return this.prisma.user.findMany({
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
  }

  async findByEmail(email: string) {
    return await this.prisma.user.findUnique({
      where: {
        email,
      },
    });
  }

  async createLocalUser(userData: CreateUserDto) {
    const hashedPassword = await bcrypt.hash(userData.password, 10);

    return this.prisma.user.create({
      data: {
        ...userData,
        password: hashedPassword,
      },
    });
  }

  async markEmailAsVerified(userId: string) {
    return this.prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        emailVerified: true,
      },
    });
  }

  async getEmailVerificationStatus(userId: string) {
    return this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        emailVerified: true,
      },
    });
  }

  async findById(userId: string) {
    return this.prisma.user.findUnique({
      where: {
        id: userId,
      },
    });
  }

  async assignCinemaAdmin(userId: string, cinemaId: string) {
    const user = await this.findById(userId);

    if (!user) {
      throw new ConflictException('El usuario no existe');
    }

    const cinema = await this.cinemaService.getCinemaById(cinemaId);

    if (!cinema) {
      throw new ConflictException('El cine no existe');
    }

    const currentCinemaAdmin = await this.prisma.user.findFirst({
      where: {
        cinemaId,
        role: Role.ADMIN_CINEMA,
        id: {
          not: userId,
        },
      },
    });

    if (currentCinemaAdmin) {
      throw new ConflictException('Ya existe un administrador para este cine');
    }

    return this.prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        role: Role.ADMIN_CINEMA,
        cinemaId,
      },
      select: {
        email: true,
        name: true,
        role: true,
        cinemaId: true,
      },
    });
  }

  async assignCinemaOperator(
    userId: string,
    requestedCinemaId: string,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.user.findUnique({
        where: { id: actorId },
        select: { role: true, cinemaId: true },
      });

      if (!actor) {
        throw new ForbiddenException(
          'No tienes permiso para asignar operadores',
        );
      }

      let cinemaId: string;
      if (actor.role === Role.SUPER_ADMIN) {
        cinemaId = requestedCinemaId;
      } else if (actor.role === Role.ADMIN_CINEMA && actor.cinemaId) {
        if (requestedCinemaId !== actor.cinemaId) {
          throw new ForbiddenException(
            'Solo puedes asignar operadores a tu propio cine',
          );
        }

        cinemaId = actor.cinemaId;
      } else {
        throw new ForbiddenException(
          'No tienes permiso para asignar operadores',
        );
      }

      await this.cinemaService.getCinemaById(cinemaId);

      const target = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
      });

      if (!target) {
        throw new NotFoundException('El usuario no existe');
      }

      if (target.role !== Role.CLIENT && target.role !== Role.OPERATOR) {
        throw new ConflictException(
          'Solo se pueden asignar como operadores usuarios CLIENT u OPERATOR',
        );
      }

      const updated = await tx.user.updateMany({
        where: {
          id: userId,
          role: { in: [Role.CLIENT, Role.OPERATOR] },
        },
        data: {
          role: Role.OPERATOR,
          cinemaId,
        },
      });

      if (updated.count !== 1) {
        throw new ConflictException(
          'El usuario cambió de rol y no se pudo asignar como operador',
        );
      }

      return tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          cinemaId: true,
        },
      });
    });
  }
}
