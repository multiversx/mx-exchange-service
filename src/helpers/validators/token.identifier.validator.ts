import { TokenUtils } from '@multiversx/sdk-nestjs-common';
import { UserInputError } from '@nestjs/apollo';
import { Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class TokenIdentifierValidationPipe implements PipeTransform {
    transform(value: unknown): unknown {
        if (typeof value !== 'string' || !TokenUtils.isToken(value)) {
            throw new UserInputError('Invalid token identifier');
        }
        return value;
    }
}
