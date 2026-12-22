# CredHub — Личное хранилище дипломов и документов

Современный веб-дашборд для загрузки, хранения, поиска, предпросмотра и скачивания дипломов, сертификатов и личных документов с личным кабинетом, базой данных и изоляцией файлов между пользователями.

## Основные возможности

- **Авторизация и сессии (`F1`):** регистрация, вход, выход, сохранение сессии в HTTP-only cookie (JWT HS256), хеширование паролей (`bcryptjs`), защита маршрутов через `middleware.ts` и строгая изоляция файлов каждого пользователя.
- **Профиль пользователя (`F2`):** просмотр и редактирование имени и email (с проверкой уникальности), смена пароля с подтверждением текущего, загрузка и замена аватарки (только изображения до 5 МБ через `StorageProvider`).
- **Загрузка и автокатегоризация (`F3`):** drag-and-drop и выбор нескольких файлов с индикацией прогресса, двойная проверка лимита **5 МБ** (в интерфейсе и на сервере), автоматическая сортировка в **PDF**, **Word**, **Excel** или **Другие**.
- **Фильтрация и поиск (`F4`):** боковая панель с категориями (**Все**, **PDF**, **Word**, **Excel**, **Другие**), живыми счётчиками и регистронезависимым поиском по названию (включая кириллицу).
- **Предпросмотр и скачивание (`F5`):** встроенный просмотр PDF и изображений, конвертация `.docx` через `mammoth` (с HTML-санитизацией), многолистовые таблицы `.xlsx`/`.xls` через `xlsx`, текстовые форматы, заглушка для неподдерживаемых бинарных файлов и кнопка **«Скачать оригинал»** для каждого документа.
- **Удаление (`F6`):** удаление с подтверждением, очищающее одновременно запись в БД и физический файл в хранилище.
- **Адаптивность и темы (`F7`):** удобный интерфейс на десктопе, планшетах и смартфонах (от 375px, выдвижное мобильное меню) и переключатель светлой/тёмной темы с сохранением выбора в `localStorage`.

## Стек технологий

- **Frontend / Backend:** Next.js 15 (App Router, TypeScript), React 19, Tailwind CSS, `lucide-react`
- **База данных:** Prisma ORM 6 + SQLite (локально)
- **Авторизация:** `bcryptjs`, `jose` (HTTP-only cookie)
- **Предпросмотр документов:** `mammoth` (`.docx`), `xlsx` (`.xlsx`/`.xls`)
- **Тестирование:** Vitest (автотесты серверной, хранилищной и клиентской логики)

## Локальный запуск с нуля

### Требования
- Node.js 20+ (проверено на Node.js 24) и npm

### Шаги запуска

1. **Клонируйте репозиторий и перейдите в папку проекта:**
   ```bash
   git clone https://github.com/Art-Pasha/CredHub.git
   cd CredHub
   ```

2. **Создайте файл окружения `.env` на основе `.env.example`:**
   ```bash
   cp .env.example .env
   ```
   *(В Windows PowerShell: `Copy-Item .env.example .env`)*

   Содержимое `.env` для локальной разработки:
   ```env
   DATABASE_URL="file:./dev.db"
   SESSION_SECRET="credhub-local-dev-secret-change-in-production-2026"
   STORAGE_LOCAL_DIR="./storage"
   ```

3. **Установите зависимости:**
   ```bash
   npm install
   ```
   *(В Windows PowerShell при ограниченной политике выполнения скриптов используйте `npm.cmd` и `npx.cmd`.)*

4. **Примените миграции базы данных (SQLite):**
   ```bash
   npx prisma migrate dev
   ```

5. **Запустите сайт локально:**
   ```bash
   npm run dev
   ```
   Откройте [http://localhost:3000](http://localhost:3000) в браузере, зарегистрируйте первый аккаунт и начните работу.

## Команды проверки

- **Запуск всех автотестов (на изолированной тестовой БД `prisma/test.db`, не затрагивает `dev.db`):**
  ```bash
  npm test
  ```
- **Проверка продакшен-сборки:**
  ```bash
  npm run build
  ```
- **Запуск продакшен-сборки локально:**
  ```bash
  npm run start
  ```

## Структура проекта

- `prisma/schema.prisma` — модели `User` и `FileRecord`
- `src/lib/storage.ts` — интерфейс `StorageProvider` и локальная реализация `LocalStorageProvider`
- `src/lib/session.ts`, `src/lib/auth.ts` — JWT-сессии (Edge-совместимые) и серверная авторизация (`bcryptjs`)
- `src/lib/files.ts`, `src/lib/preview.ts` — классификация файлов и серверная подготовка предпросмотра
- `src/middleware.ts` — защита страниц (`/`, `/profile`) и API (`/api/auth/me`, `/api/profile/*`, `/api/files/*`)
- `src/app/api/**` — REST-эндпоинты авторизации, профиля, загрузки/скачивания/предпросмотра/удаления файлов
- `src/components/**` — `DashboardShell`, `ThemeProvider`, `ThemeToggle`, `FileUploadZone`, `FilePreviewModal`, `DeleteConfirmModal`
- `tests/**` — автотесты Vitest (`storage`, `layout-theme`, `auth`, `profile`, `files`, `preview`, `dashboard-helpers`, `server-e2e`)

## Заметки по будущему переносу на Vercel

Проект изначально спроектирован так, чтобы перенос в облако требовал минимальных изменений:

1. **База данных (SQLite → PostgreSQL):**
   - В `prisma/schema.prisma` замените `provider = "sqlite"` на `provider = "postgresql"`.
   - Подключите PostgreSQL (например, Vercel Postgres / Neon / Supabase) и задайте `DATABASE_URL` в Environment Variables проекта Vercel.
   - Примените миграции командой `npx prisma migrate deploy` (поле `nameLower` в `FileRecord` одинаково корректно работает в SQLite и PostgreSQL).

2. **Хранилище файлов (`StorageProvider` → Vercel Blob / Supabase Storage):**
   - Все маршруты файлов и аватарок работают только через интерфейс `StorageProvider` из `src/lib/storage.ts` (`save`, `read`, `delete`, `exists`).
   - Для деплоя на Vercel добавьте реализацию облачного провайдера (например, на базе `@vercel/blob` или Supabase Storage) и переключите фабрику `getStorageProvider()` по переменной окружения.
   - **Важно про лимит тела запроса Vercel:** у Vercel Serverless Functions действует лимит ~4.5 МБ на тело HTTP-запроса. Чтобы сохранить поддержку загрузки файлов ровно до **5 МБ** на Vercel, при переходе на Vercel Blob рекомендуется подключить прямую клиентскую загрузку (`@vercel/blob/client` с серверным токеном).

3. **Переменные окружения и безопасность:**
   - Задайте надёжный случайный `SESSION_SECRET` (не менее 32 символов) в настройках Vercel.
   - В продакшене (`NODE_ENV=production`) cookie `credhub_session` автоматически выставляется с флагом `Secure`.
