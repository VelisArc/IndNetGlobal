import { Injectable } from '@nestjs/common';

@Injectable()
export class IamService {
  getHello(): string {
    return 'IAM Service is running';
  }
}
