# Testing strategy — Alex (Воронцова Агро)

Стратегия покрытия следует пирамиде тестирования 2026 для Next.js 16 (Vitest + Playwright):

```
   ▲  E2E (Playwright) — 20-30 тестов на critical paths
  ─┴─
  Integration (Vitest + Prisma test DB) — server actions, API routes
─────
Unit (Vitest + jsdom) — pure functions, business logic
```

> Новые проекты на Next.js 16 по умолчанию используют **Vitest** (5-10× быстрее Jest, parallel-by-default, общая конфигурация с Vite). E2E — **Playwright**.
> Источники: [nextjs.org/docs/app/guides/testing](https://nextjs.org/docs/app/guides/testing), [Strapi: Vitest+Playwright guide](https://strapi.io/blog/nextjs-testing-guide-unit-and-e2e-tests-with-vitest-and-playwright), [pkgpulse 2026 stack](https://www.pkgpulse.com/blog/vitest-jest-playwright-complete-testing-stack-2026), [Shopify ecommerce testing](https://www.shopify.com/blog/ecommerce-testing).

## Что запустить

```bash
npm run test           # vitest run (unit + integration)
npm run test:watch     # vitest --ui (interactive)
npm run test:e2e       # playwright test
npx playwright test --ui   # playwright interactive runner
```

## Configs

- `vitest.config.ts` — jsdom env, `@/` alias, `src/**/*.{test,spec}.{ts,tsx}`.
- `vitest.setup.ts` — глобальные mocks (next/router, Resend, etc).
- `playwright.config.ts` — Chromium / Firefox / WebKit, base URL = `http://localhost:3000`, авто-старт `npm run dev` через `webServer`.

## Что покрыто (база)

### Unit (`src/**/*.test.ts`)
- `format.test.ts` — `formatPrice`, `formatPhone`, `formatDateTime`
- `money.test.ts` — `discountPercent`, currency math
- `cart-store.test.ts` — Zustand: add/remove/quantity, coupon, persistence
- `recovery-codes.test.ts` — 2FA backup codes (single-use, hash stability)

### E2E (`e2e/*.spec.ts`)
- `smoke.spec.ts` — homepage hero, catalog, product page, empty cart, sign-in form, /admin redirect

## Что покрывать дальше (приоритет high → low)

### Unit (быстрые, дёшево писать)
- `lib/totp.ts` — verify со ±1 step drift
- `lib/super-admin.ts` — email comparison, env override
- `lib/notification-sound.ts` — mute toggle / localStorage
- `lib/notifications.ts` — auto-prune cap
- `app/checkout/actions.ts` — coupon redemption math (PERCENT, FIXED, maxDiscount, minOrderTotal)
- `lib/cdek.ts` — tariff calculator response parsing
- `lib/pochta.ts` — zone-based price logic (если включим)

### Integration (server actions против тестового Postgres)
- Order creation transactional pipeline: stock decrement + counter + coupon usage + Address dedup
- 2FA TOTP setup → confirm → recovery codes generated
- Sign-up two-step (PendingRegistration → User)
- Admin role assignment guard (super-admin only)

### E2E critical paths
- **Чекаут happy path**: каталог → товар → в корзину → оформить (PICKUP) → подтвердить → success page → cart cleared
- **YooKassa flow**: checkout → redirect (mock в test_mock режиме) → /checkout/success → корзина очищена + notification
- **Resume payment**: PENDING заказ → клик «Оплатить заказ» → редирект на YooKassa
- **Sign-up**: ввод email/password → код → авто-логин → промокод WELCOME10 в notifications
- **Sign-in 2FA**: вход с TOTP → верный код → /account; неверный код → ошибка; recovery code → success
- **Wishlist toggle**: добавил → сердечко красное на каталоге → /account/wishlist → удалил → серое
- **Coupon flow**: применил WELCOME10 в /cart → checkout видит discount → submit → coupon usageCount += 1, второй раз = «уже использовали»
- **Admin order status**: PENDING → admin меняет на PAID → клиент видит уведомление + email
- **Support chat**: customer создаёт тикет → admin отвечает → SSE event → customer видит chime + toast

### Visual / accessibility
- Playwright + `@axe-core/playwright` — a11y checks на homepage, catalog, checkout
- Screenshot diffs (`expect.toHaveScreenshot()`) для регресса UI

### Edge cases (security-flavour)
- Rate-limit signup (3 в 10 мин per IP)
- Turnstile required after 2 sign-in fails
- Webhook IP-allowlist в production mode
- BOLA: customer A не может прочитать заказы customer B
- ContentSecurity / XSS на пользовательских отзывах

## Подходы

### Server Components testing
> Async Server Components пока **не поддерживаются** Vitest напрямую. Стратегия:
> - Sync server и client components тестируем юнит-тестами через `@testing-library/react`.
> - Async server components покрываем **E2E** в Playwright (полный SSR pipeline).
>
> «Сервер — граница теста. Серверные actions — часть приложения, не mockаются».

### Test database (для integration)
Поднимаем отдельный Postgres под тесты (`alex_shop_test`) через docker-compose override или через вторую DB schema. Каждый интеграционный тест запускает `db.$transaction` с rollback в afterEach — изоляция за O(1).

### Mock внешних API
- Resend — `vitest.setup.ts` подменяет `Resend.send` на no-op.
- ЮKassa — `YOOKASSA_SHOP_ID=""` → mock-mode возвращает `test_mock` confirmationUrl.
- СДЭК — sandbox `api.edu.cdek.ru` (public test creds).
- Telegram — `TELEGRAM_BOT_TOKEN=""` → `isTelegramConfigured() === false` → silent.

### CI/CD pipeline (sequential gating + parallel within tier)

```yaml
# .github/workflows/test.yml (target ~3min total)
1. lint (eslint)         # 30s
2. typecheck (tsc)       # 60s
3. unit (vitest)         # 30s — parallel
4. integration (vitest)  # 60s — parallel + Postgres service
5. e2e (playwright)      # 90s — Chromium only on PR, Firefox+WebKit on main
```

## Coverage цели

| Слой | Цель |
|---|---|
| Unit | **80%** statements / **70%** branches на `lib/` (бизнес-логика) |
| Integration | Все server actions с побочными эффектами (DB writes, payment, email) |
| E2E | **20-30 тестов** на critical paths (deals where failure = lost money) |

Coverage report: `npx vitest run --coverage` → HTML в `/coverage/index.html`.

## Что НЕ тестим

- Внешние API responses (СДЭК, ЮKassa, Telegram, Resend) — это Mountweazel-зона, мокаем на границе.
- `next/*` internals — это responsibility Vercel.
- Третьесторонний CSS / иконки.
- Static prop drilling / типы — TypeScript уже отлавливает.

## Связь с диплом-отчётом

Покрытие тестами даёт дополнительные баллы на защите ВКР: показывает **зрелость инженерного подхода** (best-practice big-tech). В отчёте:
- Раздел «Тестирование» в ПЗ — описание стратегии (этот документ кратко)
- Скриншоты coverage report
- Список E2E сценариев с шагами
- Один-два пример unit-теста в листинге

## Источники

- [Next.js — Testing guide](https://nextjs.org/docs/app/guides/testing)
- [Next.js — Vitest](https://nextjs.org/docs/app/guides/testing/vitest)
- [Next.js — Playwright](https://nextjs.org/docs/app/guides/testing/playwright)
- [Vitest + Jest + Playwright stack 2026 — pkgpulse](https://www.pkgpulse.com/blog/vitest-jest-playwright-complete-testing-stack-2026)
- [E2E checkout testing — Checkly](https://www.checklyhq.com/docs/learn/playwright/checkout-testing-guide/)
- [Ecommerce testing guide — Shopify](https://www.shopify.com/blog/ecommerce-testing)
