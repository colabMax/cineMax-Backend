import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Province } from '@prisma/client';
import request from 'supertest';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles/roles.guard';
import { CinemaController } from './cinema.controller';
import { CinemaService } from './cinema.service';

describe('CinemaController public selection endpoints', () => {
  const cinemaService = {
    getProvincesWithCinemas: jest.fn(),
    getAllCinemas: jest.fn(),
  };
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CinemaController],
      providers: [
        { provide: CinemaService, useValue: cinemaService },
        { provide: JwtAuthGuard, useValue: { canActivate: () => true } },
        { provide: RolesGuard, useValue: { canActivate: () => true } },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    cinemaService.getProvincesWithCinemas.mockResolvedValue([
      { province: Province.FORMOSA, cinemasCount: 1 },
    ]);
    cinemaService.getAllCinemas.mockResolvedValue([]);
  });

  it('lists provinces with available cinemas', async () => {
    await request(app.getHttpServer())
      .get('/cinema/provinces')
      .expect(200)
      .expect([{ province: Province.FORMOSA, cinemasCount: 1 }]);
  });

  it('filters cinemas by a valid province', async () => {
    await request(app.getHttpServer())
      .get('/cinema')
      .query({ province: Province.FORMOSA })
      .expect(200);

    expect(cinemaService.getAllCinemas).toHaveBeenCalledWith(Province.FORMOSA);
  });

  it('rejects unknown provinces', async () => {
    await request(app.getHttpServer())
      .get('/cinema')
      .query({ province: 'UNKNOWN' })
      .expect(400);

    expect(cinemaService.getAllCinemas).not.toHaveBeenCalled();
  });
});
