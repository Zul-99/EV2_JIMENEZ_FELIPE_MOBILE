import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { seedAdmin } from './seed.js';

const { MONGODB_URI, PORT = 3000, CORS_ORIGIN = '', TRUST_PROXY } = process.env;
if (!MONGODB_URI) throw new Error('Falta MONGODB_URI (revisa server/.env).');

await mongoose.connect(MONGODB_URI);
if (await seedAdmin()) console.log('Admin de demostración creado: admin@demo.cl');

const corsOrigins = CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
createApp({ corsOrigins, trustProxy: TRUST_PROXY }).listen(PORT, () => console.log(`API escuchando en http://localhost:${PORT}`));
