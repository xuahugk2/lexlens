import { Global, Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchIndexService } from './search-index.service';
import { SearchService } from './search.service';

@Global()
@Module({
  controllers: [SearchController],
  providers: [SearchIndexService, SearchService],
  exports: [SearchIndexService, SearchService],
})
export class SearchModule {}
