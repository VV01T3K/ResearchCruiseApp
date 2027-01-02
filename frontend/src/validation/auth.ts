import { LoginRequest } from '@/api/generated/schemas';
import { z } from 'zod';

export const loginValidationSchema = z
  .object({
    email: z.email('Nieprawidłowy adres e-mail'),
    password: z.string().nonempty('Hasło nie może być puste'),
  })
  .pipe(LoginRequest);
