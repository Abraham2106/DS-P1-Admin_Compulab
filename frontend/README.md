# CompuLab Screens

Pantallas de CompuLab (asignar turnos, reservar máquina, cierre mensual, asistencia) hechas con **React 19 + Vite 8 + Tailwind CSS v4 + TypeScript**. El proyecto se generó con Figma Make.

## Requisitos

- [Node.js](https://nodejs.org/) 22 o más reciente
- [pnpm](https://pnpm.io/) 10 (recomendado, porque el repo incluye `pnpm-lock.yaml`)

Si no tienes pnpm, actívalo con Corepack (viene con Node):

```bash
corepack enable
corepack prepare pnpm@10.34.3 --activate
```

## Cómo correrlo

```bash
# 1. Clonar el repositorio
git clone https://github.com/Abraham2106/screens.git
cd screens

# 2. Instalar dependencias
pnpm install

# 3. Levantar el servidor de desarrollo
pnpm dev
```

Luego abre **http://localhost:8443** en el navegador.

### Cambiar el puerto

El servidor usa el puerto `8443` por defecto (o el de la variable `PORT`). Para usar otro:

```bash
# macOS / Linux / Git Bash
PORT=3000 pnpm dev
```

```powershell
# Windows PowerShell
$env:PORT=3000; pnpm dev
```

## Otros comandos

| Comando        | Qué hace                                         |
| -------------- | ------------------------------------------------ |
| `pnpm dev`     | Servidor de desarrollo con recarga en caliente   |
| `pnpm build`   | Genera la versión de producción en `dist/`       |
| `pnpm preview` | Sirve localmente la versión compilada de `dist/` |
| `pnpm format`  | Formatea el código con oxfmt                     |

> ¿Prefieres npm? También funciona: `npm install` y `npm run dev`.

## Estructura

```
src/
├── App.tsx              # Componente principal y navegación entre vistas
├── main.tsx             # Punto de entrada de React
├── index.css            # Estilos globales + Tailwind
├── components/
│   ├── layout/AppShell.tsx
│   └── ui/              # Alert, Button, Modal, Toast
├── data/mockData.ts     # Datos de ejemplo
└── views/               # Pantallas: AssignShift, ReserveMachine, MonthlyClose, AttendanceDesign
```

> La carpeta `.figma/` es necesaria: `vite.config.ts` lee `.figma/make/site.json`.
