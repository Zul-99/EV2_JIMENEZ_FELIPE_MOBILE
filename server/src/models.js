import mongoose from 'mongoose';
import { CLIENT_ID_MAX, DESCRIPCION_MAX, EMAIL_MAX, NOMBRE_MAX, ORIGENES, PRIORIDADES, TITULO_MAX } from './validation.js';

const { Schema } = mongoose;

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
  completada: { type: Boolean, default: false },
  prioridad: { type: String, enum: PRIORIDADES, default: 'media' },
  // UUID generado en la app para la sincronización sin conexión (idempotencia por usuario).
  clientId: { type: String, maxlength: CLIENT_ID_MAX },
  origen: { type: String, enum: ORIGENES, default: 'app' },
}, { timestamps: true });

// Único por usuario, pero solo cuando clientId existe (las tareas antiguas no lo tienen).
taskSchema.index({ userId: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } });

export const User = mongoose.models.User ?? mongoose.model('User', userSchema);
export const Task = mongoose.models.Task ?? mongoose.model('Task', taskSchema);

/** Forma pública de un usuario (nunca incluye passwordHash). */
export const publicUser = (u) => ({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol });

/** Forma pública de una tarea. */
export const publicTask = (t) => ({
  id: t.id,
  title: t.title,
  description: t.description ?? '',
  ubicacion: t.ubicacion?.latitude != null
    ? { latitude: t.ubicacion.latitude, longitude: t.ubicacion.longitude, accuracy: t.ubicacion.accuracy }
    : null,
  completada: t.completada ?? false,
  prioridad: t.prioridad ?? 'media',
  clientId: t.clientId ?? null,
  origen: t.origen ?? 'app',
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
  foto: t.foto?.url ? { url: t.foto.url, latitude: t.foto.latitude, longitude: t.foto.longitude, accuracy: t.foto.accuracy } : null,
});
