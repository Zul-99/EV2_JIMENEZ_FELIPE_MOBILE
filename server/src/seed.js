import bcrypt from 'bcrypt';
import { esValorEjemplo } from './auth.js';
import { User } from './models.js';
import { errorPassword } from './validation.js';

export const ADMIN_DEMO_EMAIL = 'admin@demo.cl';

/** Crea el admin de demostración si todavía no existe (nunca en producción). */
export async function seedAdmin() {
  if (process.env.NODE_ENV === 'production') return false;
  if (await User.exists({ email: ADMIN_DEMO_EMAIL })) return false;
  const password = process.env.ADMIN_DEMO_PASSWORD;
  if (!password || esValorEjemplo(password)) {
    throw new Error('ADMIN_DEMO_PASSWORD está vacía o es el valor de ejemplo (CAMBIAR_ESTO). Define una propia en server/.env.');
  }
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
