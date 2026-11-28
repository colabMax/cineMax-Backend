import { Controller, Get, Query } from '@nestjs/common';
import { CatalogQueryDto } from './dto/catalog-query.dto';
import { CatalogService } from './catalog.service';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  getByCinema(@Query() query: CatalogQueryDto) {
    return this.catalogService.getByCinema(query);
  }
}
