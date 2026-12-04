import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from './models.js';

/** Valor de plantilla de .env.example: nunca debe usarse de verdad. */
export const VALOR_EJEMPLO = 'CAMBIAR_ESTO';
export const esValorEjemplo = (v) => typeof v === 'string' && v.trim().toUpperCase().startsWith(VALOR_EJEMPLO);

function secreto() {
  const s = process.env.JWT_SECRET;
  if (!s || esValorEjemplo(s)) throw new Error('JWT_SECRET no está definido o es el valor de ejemplo (CAMBIAR_ESTO). Genera uno propio en server/.env.');
  if (s.length < 16) throw new Error('JWT_SECRET es demasiado corto (mínimo 16 caracteres).');
  return s;
}

/** El JWT lleva solo sub (id) y rol. Nunca contraseñas ni datos sensibles. */
export const firmarToken = (u) =>
  jwt.sign({ sub: u.id, rol: u.rol }, secreto(), { algorithm: 'HS256', expiresIn: '1h' });

/**
 * Middleware: protege las rutas privadas. Verifica el JWT y luego busca al usuario en la BD:
 * si fue eliminado → 401, y el rol se toma de la BD (no del token) para que un cambio de rol surta efecto.
 */
export async function auth(req, res, next) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  let payload;
  try {
    payload = jwt.verify(token, secreto(), { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
  try {
    const user = mongoose.isValidObjectId(payload.sub) ? await User.findById(payload.sub) : null;
    if (!user) return res.status(401).json({ error: 'Token inválido o expirado' });
    req.user = { sub: user.id, rol: user.rol };
    next();
  } catch (err) {
    next(err);
  }
}

export const soloAdmin = (req, res, next) =>
  req.user?.rol === 'admin' ? next() : res.status(403).json({ error: 'Solo administradores' });
