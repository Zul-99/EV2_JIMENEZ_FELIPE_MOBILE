// Calcula el contraste WCAG 2.x de cada par texto/fondo de la app y genera
// docs/evidencia/accesibilidad/contraste.md.  Uso: node scripts/contraste.mjs
// Los colores deben coincidir con src/theme/variables.scss y src/global.scss.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (fg, a, bg) => fg.map((c, i) => Math.round(c * a + bg[i] * (1 - a)));
const rgbHex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();

// Peor caso de la imagen de ciudad (zonas más claras): cielo lila arriba y halo de luna turquesa.
const cielo = [170, 125, 205];
const luna = [40, 185, 185];
const capa = [4, 10, 32]; // .city-bg: rgba(4,10,32, 0.6 arriba -> 0.7 abajo)
const sobreCapa = (img) => over(capa, 0.6, img);
const fondos = {
  'cielo + capa 0,6': sobreCapa(cielo),
  'luna + capa 0,6': sobreCapa(luna),
};
const tarjeta = [8, 20, 52];
const card = over(tarjeta, 0.75, fondos['cielo + capa 0,6']); // .glass-card (0,75)
const item = over(tarjeta, 0.8, fondos['cielo + capa 0,6']); // .glass-item (0,8)
const toolbar = over([6, 16, 45], 0.75, cielo); // ion-toolbar (0,75) sobre la imagen sin capa

const P = { blanco: '#FFFFFF', electrico: '#4D8BFF', morado: '#6633FF', azul: '#0033FF', rojoTexto: '#FF7A80', rojoBase: '#E5484D', verde: '#2DD55B', ambar: '#FFCE31', paso550: '#949494', paso600: '#A0A0A0' };

// [descripción, texto, fondo(array rgb), mínimo, nota]
const filas = [
  ['Título "Bienvenido" / saludo "Hola, …" / subtítulo del login / "TAREAS (n)" (sobre la imagen)', P.blanco, fondos['cielo + capa 0,6'], 4.5, 'cielo claro, peor caso'],
  ['Mismos textos sobre el halo turquesa', P.blanco, fondos['luna + capa 0,6'], 4.5, ''],
  ['Título "Mis tareas" / "Usuarios" / "Salir" (toolbar)', P.blanco, toolbar, 4.5, 'toolbar translúcida sobre la imagen'],
  ['Texto de tarjeta: título, descripción, prioridad media, dirección, clima, "Foto: …" (item)', P.electrico, item, 4.5, 'azul eléctrico'],
  ['Texto en recuadros (.glass-card): pie de foto, enlaces, "Tomar foto", "Cancelar edición"', P.electrico, card, 4.5, ''],
  ['Texto en tarjeta sobre fondo nominal #0A1434', P.electrico, hex('#0A1434'), 4.5, 'valor citado en la decisión de paleta'],
  ['"Prioridad Alta" (rojo base, descartado)', P.rojoBase, item, 4.5, 'no cumple: por eso se aclara'],
  ['"Prioridad Alta" (rojo de texto)', P.rojoTexto, item, 4.5, '#FF7A80'],
  ['"Prioridad Baja" (verde success)', P.verde, item, 4.5, ''],
  ['Aviso "(aproximada)" / icono pendiente (ámbar warning)', P.ambar, item, 4.5, ''],
  ['Contador "0 / 60" y notas (gris de Ionic, paso 550)', P.paso550, card, 4.5, ''],
  ['Notas de ayuda (gris de Ionic, paso 600)', P.paso600, card, 4.5, ''],
  ['Botón principal (Agregar / Iniciar sesión / Registrarme): blanco sobre morado', P.blanco, hex(P.morado), 4.5, ''],
  ['Botón secundario (Importar tareas / Crear usuario / Usar esta cuenta): blanco sobre azul', P.blanco, hex(P.azul), 4.5, ''],
  ['Insignia "admin": blanco sobre morado', P.blanco, hex(P.morado), 4.5, ''],
  ['Iniciales del avatar: blanco sobre morado', P.blanco, hex(P.morado), 3, 'texto grande/negrita'],
  ['Texto negro del badge "Sin conexión" sobre ámbar', '#000000', hex(P.ambar), 4.5, ''],
  ['No texto: borde eléctrico de la pista del toggle sobre tarjeta', P.electrico, item, 3, 'componente de interfaz (1.4.11)'],
  ['No texto: manilla blanca del toggle activo sobre azul', P.blanco, hex(P.azul), 3, ''],
  ['No texto: borde izquierdo morado de la tarjeta sobre tarjeta (decorativo)', P.morado, item, 0, 'solo acento visual; el contenido no depende de él'],
];

const filasMd = [];
let fallos = 0;
for (const [d, t, bg, min, nota] of filas) {
  const r = ratio(hex(t), bg);
  const ok = r >= min;
  if (!ok && !nota.startsWith('no cumple')) fallos++;
  filasMd.push(`| ${d} | ${t} | ${rgbHex(bg)} | ${r.toFixed(2).replace('.', ',')} | ${min || '-'} | ${min === 0 ? 'n/a' : ok ? 'cumple' : 'NO cumple'}${nota ? ' (' + nota + ')' : ''} |`);
}

const md = `# Contraste de color (WCAG 2.x)

Generado por \`node scripts/contraste.mjs\`. Mínimos: 4,5 para texto normal, 3 para texto grande/negrita y componentes de interfaz.

Fondos supuestos (peor caso, zonas más claras de la imagen \`cyberpunk.jpg\` ya con la capa oscura de \`.city-bg\`):

${Object.entries(fondos).map(([k, v]) => `- ${k}: ${rgbHex(v)}`).join('\n')}
- Tarjeta \`.glass-card\` (rgba(8,20,52,0,75)): ${rgbHex(card)}
- Item \`.glass-item\` (rgba(8,20,52,0,8)): ${rgbHex(item)}
- Toolbar (rgba(6,16,45,0,75) sobre la imagen): ${rgbHex(toolbar)}

Paleta: blanco #FFFFFF, azul eléctrico #4D8BFF, morado #6633FF, azul #0033FF. El morado y el azul solo se usan como fondo (con texto blanco) o como acento, nunca como color de texto.

| Par texto / fondo | Color texto | Fondo | Contraste | Mínimo | Resultado |
|---|---|---|---|---|---|
${filasMd.join('\n')}

Las mediciones usan el fondo compuesto sin el desenfoque (\`backdrop-filter\`) de las tarjetas; el desenfoque solo suaviza la imagen, así que el peor caso sigue siendo el supuesto.
`;

const salida = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'evidencia', 'accesibilidad');
mkdirSync(salida, { recursive: true });
writeFileSync(join(salida, 'contraste.md'), md);
console.log(md);
if (fallos) { console.error(`${fallos} par(es) no cumplen`); process.exit(1); }
