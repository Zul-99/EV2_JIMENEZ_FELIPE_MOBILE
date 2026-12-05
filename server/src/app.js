import bcrypt from 'bcrypt';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { auth, firmarToken, soloAdmin } from './auth.js';
import { crearEnriquecedor } from './enriquecer.js';
import { Task, User, publicTask, publicUser } from './models.js';
import { errorRegistro, normalizarEmail, validarTarea } from './validation.js';

const idValido = (id) => mongoose.isValidObjectId(id);

/** TRUST_PROXY: vacío/false → desactivado; true → confiar; número → saltos; otro texto → se pasa tal cual a Express. */
export function parseTrustProxy(valor) {
  const v = String(valor ?? '').trim().toLowerCase();
  if (v === '' || v === 'false') return false;
  if (v === 'true') return true;
  if (/^\d+$/.test(v)) return Number(v);
  return valor.trim();
}

export function createApp({ corsOrigins = [], loginMaxIntentos = 10, registroMaxIntentos = 10, trustProxy = false,
  enriquecer = crearEnriquecedor({ habilitado: process.env.ENRIQUECER !== 'false' }) } = {}) {
  const app = express();
  app.set('trust proxy', typeof trustProxy === 'string' ? parseTrustProxy(trustProxy) : trustProxy);
  app.disable('x-powered-by');
  app.use(cors({ origin: corsOrigins }));
  app.use(express.json({ limit: '3mb' })); // las tareas pueden llevar una foto (data URL)

  // Límites de intentos para frenar fuerza bruta. Separados: registrarse no gasta el cupo de login.
  const limitador = (limit, extra = {}) => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos. Prueba de nuevo en unos minutos.' },
    ...extra,
  });
  // En login solo cuentan los intentos fallidos: entrar bien repetidamente no consume cupo.
  const limitarLogin = limitador(loginMaxIntentos, { skipSuccessfulRequests: true });
  const limitarRegistro = limitador(registroMaxIntentos);

  app.get('/health', (_req, res) => res.json({ ok: true }));

  // ---------- Autenticación ----------
  app.post('/auth/register', limitarRegistro, async (req, res) => {
    const problema = errorRegistro(req.body ?? {});
    if (problema) return res.status(400).json({ error: problema });
    const email = normalizarEmail(req.body.email);
    if (await User.exists({ email })) return res.status(409).json({ error: 'Correo ya registrado' });
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    // El rol nunca viene del cliente: todo registro público es "user".
    let user;
    try {
      user = await User.create({ nombre: req.body.nombre.trim(), email, passwordHash, rol: 'user' });
    } catch (err) {
      // Dos registros simultáneos con el mismo correo: gana uno y el otro choca con el índice único.
      if (err?.code === 11000) return res.status(409).json({ error: 'Correo ya registrado' });
      throw err;
    }
    res.status(201).json({ token: firmarToken(user), user: publicUser(user) });
  });

  app.post('/auth/login', limitarLogin, async (req, res) => {
    const email = normalizarEmail(req.body?.email);
    const password = req.body?.password;
    const user = email && typeof password === 'string'
      ? await User.findOne({ email }).select('+passwordHash')
      : null;
    // Mensaje genérico: no revela si el correo existe.
    const ok = user && await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Credenciales inválidas' });
    res.json({ token: firmarToken(user), user: publicUser(user) });
  });

  app.get('/auth/me', auth, async (req, res) => {
    const user = idValido(req.user.sub) ? await User.findById(req.user.sub) : null;
    if (!user) return res.status(401).json({ error: 'Token inválido o expirado' });
    res.json(publicUser(user));
  });

  // ---------- Tareas (siempre del usuario del token) ----------
  app.get('/tasks', auth, async (req, res) => {
    const tasks = await Task.find({ userId: req.user.sub }).sort({ createdAt: 1 });
    res.json(tasks.map(publicTask));
  });

  app.post('/tasks', auth, async (req, res) => {
    const { error, value } = validarTarea(req.body, { creacion: true });
    if (error) return res.status(400).json({ error });
    // userId sale del token, nunca del cuerpo de la petición (ni createdAt/updatedAt: validarTarea no los copia).
    // Se enriquece ANTES de guardar: así la respuesta 201 ya trae clima y dirección y no hay segunda escritura.
    // Peor caso: ~3 s (ambos servicios en paralelo con timeout de 3 s; la cola de Nominatim se omite si pasa de 2 s).
    // `value` no copia `extra` del cliente: solo el servidor lo fija.
    const extra = value.ubicacion ? await enriquecer(value.ubicacion) : undefined;
    let task;
    try {
      task = await Task.create({ ...value, ...(extra && { extra }), userId: req.user.sub });
    } catch (err) {
      // Mismo clientId del mismo usuario (reintento de sincronización): lo bloquea el índice único parcial.
      if (err?.code === 11000) return res.status(409).json({ error: 'Esa tarea ya fue registrada (clientId duplicado).' });
      throw err;
    }
    res.status(201).json(publicTask(task));
  });

  app.put('/tasks/:id', auth, async (req, res) => {
    const { error, value } = validarTarea(req.body);
    if (error) return res.status(400).json({ error });
    if (!idValido(req.params.id)) return res.status(404).json({ error: 'Tarea no encontrada' });
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.sub }, value, { returnDocument: 'after' });
    if (!task) return res.status(404).json({ error: 'Tarea no encontrada' });
    res.json(publicTask(task));
  });

  app.delete('/tasks/:id', auth, async (req, res) => {
    if (!idValido(req.params.id)) return res.status(404).json({ error: 'Tarea no encontrada' });
    const task = await Task.findOneAndDelete({ _id: req.params.id, userId: req.user.sub });
    if (!task) return res.status(404).json({ error: 'Tarea no encontrada' });
    res.status(204).end();
  });

  // ---------- Usuarios (solo admin) ----------
  app.get('/users', auth, soloAdmin, async (_req, res) => {
    const [users, conteos] = await Promise.all([
      User.find().sort({ createdAt: 1 }),
      Task.aggregate([{ $group: { _id: '$userId', total: { $sum: 1 } } }]),
    ]);
    const porUsuario = new Map(conteos.map((c) => [String(c._id), c.total]));
    res.json(users.map((u) => ({ ...publicUser(u), tareas: porUsuario.get(u.id) ?? 0 })));
  });

  app.delete('/users/:id', auth, soloAdmin, async (req, res) => {
    if (!idValido(req.params.id)) return res.status(404).json({ error: 'Usuario no encontrado' });
    if (req.params.id === req.user.sub) return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta.' });
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    await Task.deleteMany({ userId: user._id });
    res.status(204).end();
  });

  // Errores inesperados: sin filtrar detalles internos.
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'La petición es demasiado grande.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}
