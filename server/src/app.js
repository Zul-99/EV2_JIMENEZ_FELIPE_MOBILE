import bcrypt from 'bcrypt';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { auth, firmarToken, soloAdmin } from './auth.js';
import { crearEnriquecedor } from './enriquecer.js';
import { ErrorExterno, IMPORT_TIMEOUT_MS, leerTodos, mapearTodos, validarImportacion } from './importar.js';
import { Task, User, publicTask, publicTombstone, publicUser } from './models.js';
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

export function createApp({ corsOrigins = [], loginMaxIntentos = 10, registroMaxIntentos = 10, importMaxIntentos = 5, trustProxy = false,
  enriquecer = crearEnriquecedor({ habilitado: process.env.ENRIQUECER !== 'false' }),
  fetchImportar = fetch, importTimeoutMs = IMPORT_TIMEOUT_MS } = {}) {
  const app = express();
  app.set('trust proxy', typeof trustProxy === 'string' ? parseTrustProxy(trustProxy) : trustProxy);
  app.disable('x-powered-by');
  // Cabeceras seguras. La API solo devuelve JSON: la CSP bloquea todo (nada que cargar) y prohíbe que la embeban.
  app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  }));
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
  // Importar sale a internet: se limita por usuario (el token), no por IP. Va después de auth.
  const limitarImportacion = limitador(importMaxIntentos, {
    keyGenerator: (req) => `importar:${req.user.sub}`,
    message: { error: 'Demasiadas importaciones. Prueba de nuevo en unos minutos.' },
  });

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
    // Solo strings: un objeto (p. ej. {"$gt": ""}) en email o password es una petición mal formada.
    if (typeof req.body?.email !== 'string' || typeof req.body?.password !== 'string') {
      return res.status(400).json({ error: 'Correo y contraseña son obligatorios.' });
    }
    const email = normalizarEmail(req.body.email);
    const password = req.body.password;
    const user = email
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
  // Sin parámetros: las tareas vivas. Con ?since=<ISO>: lo que cambió después de esa hora (updatedAt del
  // servidor), incluidas las borradas (como tumbas con deletedAt) para que el cliente las quite.
  app.get('/tasks', auth, async (req, res) => {
    const filtro = { userId: req.user.sub };
    if (req.query.since !== undefined) {
      const since = typeof req.query.since === 'string' ? new Date(req.query.since) : null;
      if (!since || Number.isNaN(since.getTime())) {
        return res.status(400).json({ error: 'El parámetro since debe ser una fecha ISO válida.' });
      }
      filtro.updatedAt = mongoose.trusted({ $gt: since }); // since ya es un Date validado
    } else {
      filtro.deletedAt = null; // también cubre tareas antiguas sin el campo
    }
    const tasks = await Task.find(filtro).sort({ createdAt: 1 });
    res.json(tasks.map((t) => (t.deletedAt ? publicTombstone(t) : publicTask(t))));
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

  // Importa tareas de JSONPlaceholder para el usuario del token. Idempotente: el índice único {userId, externalId}
  // hace que repetir la importación no duplique nada. Una tarea importada que el usuario borró NO se reimporta
  // (la tumba conserva el externalId): borrar es una decisión del usuario y no debe deshacerse sola.
  // Se declara antes de /tasks/:id (no choca: es POST) y no pasa por enriquecer (no tiene ubicación).
  app.post('/tasks/import', auth, limitarImportacion, async (req, res) => {
    const { error, userId, limite } = validarImportacion(req.body, req.query);
    if (error) return res.status(400).json({ error });
    let todos;
    try {
      todos = await leerTodos(userId, { fetchFn: fetchImportar, timeoutMs: importTimeoutMs });
    } catch (err) {
      if (!(err instanceof ErrorExterno)) throw err;
      console.warn(`[importar] API externa no disponible: ${err.message}`);
      return res.status(502).json({ error: 'No se pudo obtener las tareas del servicio externo. Inténtalo más tarde.' });
    }
    const candidatas = mapearTodos(todos, limite);
    const existentes = new Set((await Task.find(
      { userId: req.user.sub, externalId: mongoose.trusted({ $in: candidatas.map((c) => c.externalId) }) }, 'externalId')).map((t) => t.externalId));
    const tareas = [];
    let omitidas = 0;
    for (const datos of candidatas) {
      if (existentes.has(datos.externalId)) { omitidas++; continue; }
      try {
        tareas.push(publicTask(await Task.create({ ...datos, userId: req.user.sub })));
      } catch (err) {
        if (err?.code !== 11000) throw err; // importación simultánea: la otra ya la creó
        omitidas++;
      }
    }
    res.status(201).json({ importadas: tareas.length, omitidas, tareas });
  });

  app.put('/tasks/:id', auth, async (req, res) => {
    const { error, value } = validarTarea(req.body);
    if (error) return res.status(400).json({ error });
    if (!idValido(req.params.id)) return res.status(404).json({ error: 'Tarea no encontrada' });
    // Última escritura gana: con editadoEn (hora de la edición en el cliente) una edición hecha sin conexión
    // que llega tarde no pisa a otra más reciente; en ese caso se responde 200 con la tarea vigente.
    const { editadoEn = new Date(), ...cambios } = value;
    const filtro = { _id: req.params.id, userId: req.user.sub, deletedAt: null };
    const task = await Task.findOneAndUpdate(
      { ...filtro, $or: [{ editadoEn: null }, { editadoEn: mongoose.trusted({ $lte: editadoEn }) }] },
      { ...cambios, editadoEn }, { returnDocument: 'after' });
    if (task) return res.json(publicTask(task));
    const vigente = await Task.findOne(filtro);
    if (!vigente) return res.status(404).json({ error: 'Tarea no encontrada' });
    res.json(publicTask(vigente));
  });

  app.delete('/tasks/:id', auth, async (req, res) => {
    if (!idValido(req.params.id)) return res.status(404).json({ error: 'Tarea no encontrada' });
    // Borrado lógico: se conserva la tarea con deletedAt para sincronizar el borrado a otros dispositivos.
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.sub, deletedAt: null }, { deletedAt: new Date() });
    if (!task) return res.status(404).json({ error: 'Tarea no encontrada' });
    res.status(204).end();
  });

  // ---------- Usuarios (solo admin) ----------
  app.get('/users', auth, soloAdmin, async (_req, res) => {
    const [users, conteos] = await Promise.all([
      User.find().sort({ createdAt: 1 }),
      Task.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$userId', total: { $sum: 1 } } }]),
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

  // Rutas inexistentes: JSON (no la página HTML por defecto de Express, que revela el framework y el método/ruta).
  app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

  // Errores inesperados: sin filtrar detalles internos.
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'La petición es demasiado grande.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}
