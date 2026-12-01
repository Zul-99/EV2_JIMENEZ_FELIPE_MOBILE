import jwt from 'jsonwebtoken';

function secreto() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error('JWT_SECRET no está definido (o es demasiado corto).');
  return s;
}

/** El JWT lleva solo sub (id) y rol. Nunca contraseñas ni datos sensibles. */
export const firmarToken = (u) =>
  jwt.sign({ sub: u.id, rol: u.rol }, secreto(), { algorithm: 'HS256', expiresIn: '1h' });

/** Middleware: protege las rutas privadas. */
export function auth(req, res, next) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  try {
    req.user = jwt.verify(token, secreto(), { algorithms: ['HS256'] });
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido o expirado' });
  }
}

export const soloAdmin = (req, res, next) =>
  req.user?.rol === 'admin' ? next() : res.status(403).json({ error: 'Solo administradores' });
