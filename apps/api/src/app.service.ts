import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHealth(): { status: 'ok'; service: 'aporaviz-gift-api' } {
    return { status: 'ok', service: 'aporaviz-gift-api' };
  }
}
