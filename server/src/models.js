import mongoose from 'mongoose';
import { CLIENT_ID_MAX, DESCRIPCION_MAX, EMAIL_MAX, NOMBRE_MAX, ORIGENES, PRIORIDADES, TITULO_MAX } from './validation.js';

const { Schema } = mongoose;

// Defensa contra inyección NoSQL: un filtro con operadores ($gt, $ne...) que venga del cliente se vuelve
// un $eq inofensivo. Los operadores propios del servidor se marcan con mongoose.trusted() (ver app.js).
// strictQuery ignora en los filtros los campos que no están en el esquema.
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

const userSchema = new Schema({
  nombre: { type: String, required: true, maxlength: NOMBRE_MAX },
  email: { type: String, required: true, unique: true, lowercase: true, maxlength: EMAIL_MAX },
  // select: false → el hash nunca se devuelve en las consultas por defecto
  passwordHash: { type: String, required: true, select: false },
  rol: { type: String, enum: ['admin', 'user'], default: 'user' },
}, { timestamps: true });

const taskSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, maxlength: TITULO_MAX },
  description: { type: String, default: '', maxlength: DESCRIPCION_MAX },
  foto: {
    type: new Schema({ url: String, latitude: Number, longitude: Number, accuracy: Number }, { _id: false }),
    default: null,
  },
  // Dónde se creó la tarea (GPS); independiente de la foto y no cambia al editar.
  ubicacion: {
    type: new Schema({ latitude: Number, longitude: Number, accuracy: Number }, { _id: false }),
    default: null,
  },
  // Datos de APIs externas (clima y dirección) obtenidos al crear; los pone el servidor, nunca el cliente.
  extra: {
    type: new Schema({
      clima: { type: new Schema({ temperatura: Number, codigo: Number, descripcion: String, obtenidoEn: Date }, { _id: false }), default: undefined },
      direccion: { type: new Schema({ corta: String, completa: String }, { _id: false }), default: undefined },
    }, { _id: false }),
    default: undefined,
  },
  completada: { type: Boolean, default: false },
  prioridad: { type: String, enum: PRIORIDADES, default: 'media' },
  // UUID generado en la app para la sincronización sin conexión (idempotencia por usuario).
  clientId: { type: String, maxlength: CLIENT_ID_MAX },
  origen: { type: String, enum: ORIGENES, default: 'app' },
  // Id en la API de origen ("jsonplaceholder:<id>") de las tareas importadas: evita importarlas dos veces.
  externalId: { type: String, maxlength: CLIENT_ID_MAX },
  // Borrado lógico: la tarea queda como "tumba" para que los demás dispositivos sepan que debe desaparecer
  // (GET /tasks?since=... la incluye). Los listados normales la excluyen.
  deletedAt: { type: Date, default: null },
  // Hora (del reloj del cliente, acotada a la del servidor) de la última edición aplicada: sirve para que
  // gane la última escritura aunque una edición hecha sin conexión llegue tarde. updatedAt, en cambio,
  // es la hora del servidor y es el cursor de la sincronización incremental.
  editadoEn: { type: Date, default: null },
}, { timestamps: true });

// Único por usuario, pero solo cuando clientId existe (las tareas antiguas no lo tienen).
taskSchema.index({ userId: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } });

// Idempotencia de la importación: único por usuario, solo cuando externalId existe. Incluye las tareas borradas (tumbas).
taskSchema.index({ userId: 1, externalId: 1 }, { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } });

export const User = mongoose.models.User ?? mongoose.model('User', userSchema);
export const Task = mongoose.models.Task ?? mongoose.model('Task', taskSchema);

/** Forma pública de un usuario (nunca incluye passwordHash). */
export const publicUser = (u) => ({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol });

const publicExtra = (e) => {
  const extra = {};
  if (e?.clima?.codigo != null) {
    extra.clima = { temperatura: e.clima.temperatura, codigo: e.clima.codigo, descripcion: e.clima.descripcion, obtenidoEn: e.clima.obtenidoEn };
  }
  if (e?.direccion?.corta) extra.direccion = { corta: e.direccion.corta, completa: e.direccion.completa };
  return Object.keys(extra).length ? extra : null;
};

/** Tarea borrada (para ?since): solo lo necesario para quitarla del cliente, sin la foto. */
export const publicTombstone = (t) => ({
  id: t.id, clientId: t.clientId ?? null, deletedAt: t.deletedAt, updatedAt: t.updatedAt,
});

/** Forma pública de una tarea. */
export const publicTask = (t) => ({
  id: t.id,
  title: t.title,
  description: t.description ?? '',
  ubicacion: t.ubicacion?.latitude != null
    ? { latitude: t.ubicacion.latitude, longitude: t.ubicacion.longitude, accuracy: t.ubicacion.accuracy }
    : null,
  extra: publicExtra(t.extra),
  completada: t.completada ?? false,
  prioridad: t.prioridad ?? 'media',
  clientId: t.clientId ?? null,
  origen: t.origen ?? 'app',
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
  foto: t.foto?.url ? { url: t.foto.url, latitude: t.foto.latitude, longitude: t.foto.longitude, accuracy: t.foto.accuracy } : null,
});
