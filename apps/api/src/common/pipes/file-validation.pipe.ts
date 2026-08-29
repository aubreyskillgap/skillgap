import {
  PipeTransform,
  Injectable,
  ArgumentMetadata,
  BadRequestException,
} from '@nestjs/common';

@Injectable()
export class FileValidationPipe implements PipeTransform {
  constructor(
    private readonly maxSize: number = 5 * 1024 * 1024, // 5MB default
    private readonly allowedTypes: string[] = ['image/jpeg', 'image/png', 'image/webp'],
  ) {}

  transform(file: Express.Multer.File, metadata: ArgumentMetadata) {
    if (!file) {
      return undefined;
    }

    if (file.size > this.maxSize) {
      throw new BadRequestException(
        `File too large. Maximum size is ${this.maxSize / (1024 * 1024)}MB`,
      );
    }

    if (!this.allowedTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        `Invalid file type. Allowed types: ${this.allowedTypes.join(', ')}`,
      );
    }

    return file;
  }
}
