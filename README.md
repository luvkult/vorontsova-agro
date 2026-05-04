# Воронцова Агро — интернет-магазин (Alex)

Fullstack-монолит на Next.js 16. Магазин ИП Воронцова М. С., Дальний Восток.

**Стек**: Next.js 16 · React 19 · TypeScript strict · Prisma 7 · PostgreSQL 17 · Auth.js v5 · Tailwind v4 · Framer Motion · ЮKassa · СДЭК · Resend · Cloudflare Turnstile · Telegram bot.

## Локальный запуск

```bash
docker compose up -d                          # Postgres + Adminer
npm ci && npx prisma generate
npx prisma db push && npx prisma db seed
npx tsx scripts/reseed-cities.ts              # 57 городов ДВ
npx tsx scripts/reseed-pickup-points.ts       # 33 ПВЗ
cp .env.example .env                          # заполнить AUTH_SECRET, YOOKASSA_*
npm run dev                                   # http://localhost:3000
```

Демо: `admin@vorontsova-agro.ru` / `admin123`, `customer@example.com` / `customer123`.

## Production (Docker)

```bash
cp .env.example .env && nano .env             # POSTGRES_PASSWORD, AUTH_SECRET, YOOKASSA_*

# Сборка + запуск (Postgres + app)
docker compose -f docker-compose.prod.yml up -d --build

# Schema sync + seed (один раз на чистом сервере или после миграции схемы)
docker compose -f docker-compose.prod.yml run --rm migrate
```

App слушает `127.0.0.1:3000` — поверх ставь nginx с HTTPS (см. секцию ниже).

### nginx (минимум)

```nginx
server {
    server_name vorontsova.renvix.net;
    listen 443 ssl http2;
    ssl_certificate /etc/letsencrypt/live/vorontsova.renvix.net/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/vorontsova.renvix.net/privkey.pem;

    client_max_body_size 16M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;            # SSE-стримы поддержки
        proxy_read_timeout 1d;
    }
}
```

### Cron (на хосте)

```cron
0 * * * * curl -fsS -H "Authorization: Bearer ${CRON_SECRET}" -X POST https://vorontsova.renvix.net/api/cron/alerts >> /var/log/alex-cron.log 2>&1
```

### Postgres role timeouts (PG17)

```sql
ALTER ROLE alex SET statement_timeout = '15s';
ALTER ROLE alex SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE alex SET transaction_timeout = '60s';
ALTER ROLE alex SET idle_session_timeout = '10min';
```

### Webhook URLs

| Сервис | URL |
|---|---|
| ЮKassa | `https://vorontsova.renvix.net/api/yookassa/webhook` |
| СДЭК | `https://vorontsova.renvix.net/api/cdek/webhook` |
| Telegram bot | `setWebhook https://.../api/telegram/webhook` + `secret_token` |

## .env

Полный список с источниками — в [`PROD-READY-CHECKLIST.md`](./PROD-READY-CHECKLIST.md).

Минимум для запуска:

```env
POSTGRES_PASSWORD=...                 # openssl rand -base64 24
AUTH_SECRET=...                       # openssl rand -base64 32
TOTP_ENCRYPTION_KEY=...               # openssl rand -base64 32
NEXT_PUBLIC_APP_URL=https://vorontsova.renvix.net
EMAIL_PUBLIC_URL=https://vorontsova.renvix.net
YOOKASSA_SHOP_ID=
YOOKASSA_SECRET_KEY=
RESEND_API_KEY=
CDEK_BASE_URL=https://api.edu.cdek.ru/v2
CDEK_CLIENT_ID=EMscd6r9JnFiQ3bLoyjJY6eM78JrJceI       # public sandbox
CDEK_CLIENT_SECRET=PjLZkKBHEiLK3YsjtNrt3TGNG0ahs3kG   # public sandbox
CRON_SECRET=...                       # openssl rand -hex 24
```

## Структура

- `src/app/` — Next.js App Router (server components by default, `"use client"` где нужно)
- `src/components/` — UI и фичи
- `src/lib/` — серверная бизнес-логика (Prisma, ЮKassa, СДЭК, email, totp, super-admin)
- `prisma/schema.prisma` — модель БД
- `prisma/seed.ts` — основной seed
- `scripts/` — `reseed-cities.ts`, `reseed-pickup-points.ts`
- `public/` — статика (фото товаров и категорий)
- `tests/` — unit (Vitest) + e2e (Playwright)

## Что внутри (high-level)

- **Каталог**: 147 товаров, 9 категорий, full-text поиск, фильтры, рейтинги, отзывы с фото-аплоадом.
- **Корзина / Checkout**: ЮKassa redirect, 4 метода доставки (PICKUP / COURIER / CDEK / Boxberry), city picker (только ДВ), промокоды с per-user limit, сохранённые адреса.
- **Аккаунт**: 2FA TOTP + 10 recovery кодов, password change with re-auth, активные заказы / избранное / адреса / уведомления (cap 30) / настройки.
- **Поддержка**: тикетная система, real-time SSE, Telegram bot push, canned responses (Alt+1..9), file attachments, auto-close 7d.
- **Админка**: дашборд (6 stat-карт), заказы (фильтры/чипы/быстрые виды/PDF накладные), товары + варианты, категории, купоны (CRUD + reset usage), пользователи (super-admin role assignment), поддержка, аккаунт админа с activity feed.

## Команды

```bash
npm run dev          # dev-сервер
npm run build        # прод-сборка
npm start            # запуск собранного
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
npm run test         # vitest run (unit)
npm run test:e2e     # playwright (e2e)
npm run db:up        # postgres docker
npm run db:seed      # prisma db seed
npm run db:studio    # prisma studio (port 5555)
```

## Тестирование

См. [`TESTING.md`](./TESTING.md) — стратегия покрытия, как запускать и расширять.

## Лицензия

Проприетарный код, ИП Воронцова М. С., 2026.
