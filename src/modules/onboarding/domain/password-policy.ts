import { BadRequestException } from '@nestjs/common';

const STRONG = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;

export function assertStrongPassword(password: string): void {
  if (!STRONG.test(password)) {
    throw new BadRequestException({
      code: 'WEAK_PASSWORD',
      message: 'Password must be 8-72 characters and include a letter and a number',
    });
  }
}

export function assertGuardPin(pin: string): void {
  if (!/^\d{6}$/.test(pin)) {
    throw new BadRequestException({
      code: 'INVALID_PIN',
      message: 'Guard PIN must be 6 digits',
    });
  }
}
