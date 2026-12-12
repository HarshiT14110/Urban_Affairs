# Urban Affairs — Frontend

JavaScript-only React frontend for the Urban Affairs civic grievance platform.

## Stack

- React 19
- Vite
- TanStack Router (client-side routing)
- TanStack Query
- Tailwind CSS v4
- JavaScript and JSX only

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Setup

```bash
npm install
npm run dev
```

## Local Django connection

Vite proxies `/api/` to `http://127.0.0.1:8000` by default. To change the target, set `DJANGO_PROXY_TARGET` in the Vite process environment. The frontend always uses relative `/api/v1/` URLs. Open `http://127.0.0.1:5173` or `http://localhost:5173` and keep using the same hostname for the browser session. Serve the built frontend and `/api/` on the same origin for a deployed instance.

In a PowerShell 7 terminal, start Django with the existing development database and restricted runtime account. Enter the existing credentials through the masked prompts.

```powershell
Set-Location G:\Urban-Affairs-Development\backend
$env:DJANGO_SECRET_KEY = Read-Host 'Django secret key' -MaskInput
$env:MYSQL_DATABASE = 'urban_affairs_dev'
$env:MYSQL_USER = 'urban_affairs_app'
$env:MYSQL_PASSWORD = Read-Host 'MySQL runtime password' -MaskInput
& .\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000 --settings=config.settings.local --noreload
```

In a separate terminal, start the frontend.

```powershell
Set-Location G:\Urban-Affairs-Development\frontend
npm run dev
```

Sign in with an existing active backend account. The Administrator uses the existing `/super-admin/` portal layout. The portal data and registration, invitation acceptance, and password reset screens are outside this authentication integration.

## Checks

```bash
npm run lint
npm test
npm run build
```

## Production preview

```bash
npm run preview
```
