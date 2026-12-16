import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FacetsResponse, SearchResponse } from '@shared/contracts';
import { SearchParamsDto } from './dto/search-params.dto';
import { SearchService } from './search.service';

@ApiTags('search')
@Controller()
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get('search')
  get(@Query() params: SearchParamsDto): SearchResponse {
    return this.search.search(params);
  }

  @Get('facets')
  facets(): FacetsResponse {
    return this.search.facets();
  }
}
