import { Address } from '@multiversx/sdk-core';
import { TokenUtils } from '@multiversx/sdk-nestjs-common';
import {
    registerDecorator,
    ValidationOptions,
    ValidatorConstraint,
    ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint()
export class IsValidSeriesConstraint implements ValidatorConstraintInterface {
    validate(series: any): boolean {
        try {
            return !Address.newFromBech32(series).isEmpty();
        } catch (error) {
            if (TokenUtils.isToken(series)) {
                return true;
            }

            return series === 'factory';
        }
    }

    defaultMessage() {
        // here you can provide default error message if validation failed
        return 'Invalid series';
    }
}

export function IsValidSeries(validationOptions?: ValidationOptions) {
    return (object: object, propertyName: string) => {
        registerDecorator({
            target: object.constructor,
            propertyName: propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsValidSeriesConstraint,
        });
    };
}
