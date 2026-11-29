import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';

describe('CatalogController', () => {
  const catalogService = { getByCinema: jest.fn() };
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CatalogController],
      providers: [{ provide: CatalogService, useValue: catalogService }],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    catalogService.getByCinema.mockResolvedValue({
      id: 'cinema-id',
      movies: [],
    });
  });

  it('requires a valid selected cinema UUID', async () => {
    await request(app.getHttpServer()).get('/catalog').expect(400);
    await request(app.getHttpServer())
      .get('/catalog')
      .query({ cinemaId: 'not-a-uuid' })
      .expect(400);
    expect(catalogService.getByCinema).not.toHaveBeenCalled();
  });

  it('validates filter and pagination parameters', async () => {
    const cinemaId = '11111111-1111-4111-8111-111111111111';

    await request(app.getHttpServer())
      .get('/catalog')
      .query({ cinemaId, date: '30-10-2026' })
      .expect(400);
    await request(app.getHttpServer())
      .get('/catalog')
      .query({ cinemaId, limit: 51 })
      .expect(400);
    await request(app.getHttpServer())
      .get('/catalog')
      .query({ cinemaId, unexpected: 'value' })
      .expect(400);

    expect(catalogService.getByCinema).not.toHaveBeenCalled();
  });

  it('loads the catalog for the explicitly selected cinema', async () => {
    const cinemaId = '11111111-1111-4111-8111-111111111111';

    await request(app.getHttpServer())
      .get('/catalog')
      .query({ cinemaId })
      .expect(200);

    expect(catalogService.getByCinema).toHaveBeenCalledWith(
      expect.objectContaining({ cinemaId }),
    );
  });
});
