# Nereas Life

Una sola app para centralizar mi vida. Es una web instalable (PWA): se abre desde la pantalla de inicio del iPhone como una app y funciona sin conexión.

Los datos se guardan solo en el propio móvil (no hay servidor ni cuentas). Desde Ajustes se puede hacer una copia de seguridad en Archivos o iCloud Drive.

## Qué hace ahora

- **Diario**: comidas con hora, qué he comido y cómo me ha sentado; suplementos y medicación; digestión (hinchazón, gases, deposiciones con escala de Bristol); sueño y estrés; gimnasio y pasos; regla y síntomas; notas.
- **Ciclo**: calendario con la regla, previsión de la próxima, ventana fértil y ovulación estimadas, día y fase del ciclo.
- **Menú**: menú semanal por días. Se puede pegar el texto del PDF del menú y se reparte solo en desayuno, comida, snack y cena. En el diario aparece lo planificado con un botón "Lo he comido".
- **Informe**: PDF del periodo elegido (por defecto los últimos 7 días) para compartir por WhatsApp o Mail.

## Instalar en el iPhone

1. Abrir la web en Safari.
2. Botón de compartir → "Añadir a pantalla de inicio".

## Desarrollo

Sin herramientas de compilación: HTML, CSS y JavaScript (módulos). Para probar en local:

```bash
python3 -m http.server 8000
```

Al publicar cambios, sube `VERSION` en `sw.js` para que el móvil recoja la versión nueva.

## Ideas para siguientes módulos

- Contador de calorías y macros (con foto, usando IA; necesita un pequeño servidor)
- Agua, ánimo y energía diarios
- Lista de la compra generada desde el menú
- Entrenos: rutinas, series y pesos
- Hábitos y rutinas flexibles
- Medidas y peso, fotos de progreso
- Finanzas: gastos, presupuesto mensual
- Diario personal y gratitud
- Agenda, tareas y objetivos
- Recordatorios de suplementos (notificaciones)
