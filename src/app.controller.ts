import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('health')
@Controller({ path: 'health', version: '1' })
export class AppController {
  @Get()
  @ApiOkResponse({ example: { status: 'ok' } })
  getHealth(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
