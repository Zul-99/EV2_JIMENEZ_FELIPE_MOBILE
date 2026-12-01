import bcrypt from 'bcrypt';
import { User } from './models.js';
import { errorPassword } from './validation.js';

export const ADMIN_DEMO_EMAIL = 'admin@demo.cl';

/** Crea el admin de demostración si todavía no existe. */
export async function seedAdmin() {
  if (await User.exists({ email: ADMIN_DEMO_EMAIL })) return false;
  const password = process.env.ADMIN_DEMO_PASSWORD;
  const problema = errorPassword(password);
  if (problema) throw new Error(`ADMIN_DEMO_PASSWORD no es válida: ${problema}`);
  await User.create({
    nombre: 'Administrador Demo',
    email: ADMIN_DEMO_EMAIL,
    rol: 'admin',
    passwordHash: await bcrypt.hash(password, 12),
  });
  return true;
}
