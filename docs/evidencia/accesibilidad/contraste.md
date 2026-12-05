# Contraste de color (WCAG 2.x)

Generado por `node scripts/contraste.mjs`. Mínimos: 4,5 para texto normal, 3 para texto grande/negrita y componentes de interfaz.

Fondos supuestos (peor caso, zonas más claras de la imagen `cyberpunk.jpg` ya con la capa oscura de `.city-bg`):

- cielo + capa 0,6: #463865
- luna + capa 0,6: #12505D
- Tarjeta `.glass-card` (rgba(8,20,52,0,75)): #181D40
- Item `.glass-item` (rgba(8,20,52,0,8)): #141B3E
- Toolbar (rgba(6,16,45,0,75) sobre la imagen): #2F2B55

Paleta: blanco #FFFFFF, azul eléctrico #4D8BFF, morado #6633FF, azul #0033FF. El morado y el azul solo se usan como fondo (con texto blanco) o como acento, nunca como color de texto.

| Par texto / fondo | Color texto | Fondo | Contraste | Mínimo | Resultado |
|---|---|---|---|---|---|
| Título "Bienvenido" / saludo "Hola, …" / subtítulo del login / "TAREAS (n)" (sobre la imagen) | #FFFFFF | #463865 | 10,43 | 4.5 | cumple (cielo claro, peor caso) |
| Mismos textos sobre el halo turquesa | #FFFFFF | #12505D | 9,01 | 4.5 | cumple |
| Título "Mis tareas" / "Usuarios" / "Salir" (toolbar) | #FFFFFF | #2F2B55 | 13,14 | 4.5 | cumple (toolbar translúcida sobre la imagen) |
| Texto de tarjeta: título, descripción, prioridad media, dirección, clima, "Foto: …" (item) | #4D8BFF | #141B3E | 5,14 | 4.5 | cumple (azul eléctrico) |
| Texto en recuadros (.glass-card): pie de foto, enlaces, "Tomar foto", "Cancelar edición" | #4D8BFF | #181D40 | 5,01 | 4.5 | cumple |
| Texto en tarjeta sobre fondo nominal #0A1434 | #4D8BFF | #0A1434 | 5,55 | 4.5 | cumple (valor citado en la decisión de paleta) |
| "Prioridad Alta" (rojo base, descartado) | #E5484D | #141B3E | 4,27 | 4.5 | NO cumple (no cumple: por eso se aclara) |
| "Prioridad Alta" (rojo de texto) | #FF7A80 | #141B3E | 6,65 | 4.5 | cumple (#FF7A80) |
| "Prioridad Baja" (verde success) | #2DD55B | #141B3E | 8,58 | 4.5 | cumple |
| Aviso "(aproximada)" / icono pendiente (ámbar warning) | #FFCE31 | #141B3E | 11,25 | 4.5 | cumple |
| Contador "0 / 60" y notas (gris de Ionic, paso 550) | #949494 | #181D40 | 5,37 | 4.5 | cumple |
| Notas de ayuda (gris de Ionic, paso 600) | #A0A0A0 | #181D40 | 6,23 | 4.5 | cumple |
| Botón principal (Agregar / Iniciar sesión / Registrarme): blanco sobre morado | #FFFFFF | #6633FF | 6,03 | 4.5 | cumple |
| Botón secundario (Importar tareas / Crear usuario / Usar esta cuenta): blanco sobre azul | #FFFFFF | #0033FF | 7,20 | 4.5 | cumple |
| Insignia "admin": blanco sobre morado | #FFFFFF | #6633FF | 6,03 | 4.5 | cumple |
| Iniciales del avatar: blanco sobre morado | #FFFFFF | #6633FF | 6,03 | 3 | cumple (texto grande/negrita) |
| Texto negro del badge "Sin conexión" sobre ámbar | #000000 | #FFCE31 | 14,12 | 4.5 | cumple |
| No texto: borde eléctrico de la pista del toggle sobre tarjeta | #4D8BFF | #141B3E | 5,14 | 3 | cumple (componente de interfaz (1.4.11)) |
| No texto: manilla blanca del toggle activo sobre azul | #FFFFFF | #0033FF | 7,20 | 3 | cumple |
| No texto: borde izquierdo morado de la tarjeta sobre tarjeta (decorativo) | #6633FF | #141B3E | 2,77 | - | n/a (solo acento visual; el contenido no depende de él) |

Las mediciones usan el fondo compuesto sin el desenfoque (`backdrop-filter`) de las tarjetas; el desenfoque solo suaviza la imagen, así que el peor caso sigue siendo el supuesto.
