import { BadRequestException } from '@nestjs/common';
import {
  normalizeEmail,
  tryNormalizePhone,
} from '../../../common/domain/identifier-normalizer.js';

export type NormalizedContact = {
  phone: string | null;
  email: string | null;
};

export function requirePhoneOrEmail(
  phoneRaw: string | undefined,
  emailRaw: string | undefined,
): NormalizedContact {
  const phone = phoneRaw?.trim() ? tryNormalizePhone(phoneRaw) : null;
  if (phoneRaw?.trim() && !phone) {
    throw new BadRequestException({
      code: 'INVALID_PHONE',
      message: 'Phone number is invalid',
    });
  }
  const email = emailRaw?.trim() ? normalizeEmail(emailRaw) : null;
  if (email && !email.includes('@')) {
    throw new BadRequestException({
      code: 'INVALID_EMAIL',
      message: 'Email is invalid',
    });
  }
  if (!phone && !email) {
    throw new BadRequestException({
      code: 'CONTACT_REQUIRED',
      message: 'phone or email is required',
    });
  }
  return { phone, email };
}
