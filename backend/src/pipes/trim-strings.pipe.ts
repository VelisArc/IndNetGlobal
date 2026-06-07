import { Injectable, PipeTransform, BadRequestException } from '@nestjs/common';

@Injectable()
export class TrimStringsPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value === 'string') {
      return value.trim();
    }
    return value;
  }
}
