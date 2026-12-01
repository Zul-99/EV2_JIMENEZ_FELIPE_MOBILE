import bcrypt from 'bcrypt';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { auth, firmarToken, soloAdmin } from './auth.js';
import { Task, User, publicTask, publicUser } from './models.js';
import { errorRegistro, normalizarEmail, validarTarea } from './validation.js';

const idValido = (id) => mongoose.isValidObjectId(id);

export function createApp({ corsOrigins = [], loginMaxIntentos = 10 } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: corsOrigins }));
  app.use(express.json({ limit: '3mb' })); // las tareas pueden llevar una foto (data URL)

  // Límite de intentos para frenar fuerza bruta en login y registro.
  const limitarAcceso = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginMaxIntentos,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos. Prueba de nuevo en unos minutos.' },
  });

  app.get('/health', (_req, res) => res.json({ ok: true }));

  // ---------- Autenticación ----------
  app.post('/auth/register', limitarAcceso, async (req, res) => {
    const problema = errorRegistro(req.body ?? {});
    if (problema) return res.status(400).json({ error: problema });
    const email = normalizarEmail(req.body.email);
    if (await User.exists({ email })) return res.status(409).json({ error: 'Correo ya registrado' });
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    // El rol nunca viene del cliente: todo registro público es "user".
    const user = await User.create({ nombre: req.body.nombre.trim(), email, passwordHash, rol: 'user' });
    res.status(201).json({ token: firmarToken(user), user: publicUser(user) });
  });

  app.post('/auth/login', limitarAcceso, async (req, res) => {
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
    const { error, value } = validarTarea(req.body);
    if (error) return res.status(400).json({ error });
    // userId sale del token, nunca del cuerpo de la petición.
    const task = await Task.create({ ...value, userId: req.user.sub });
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
