<div align="center">

<img src="./src/app/icon.svg" alt="CredHub Logo" width="76" height="76" />

# CredHub

**Личное облачное хранилище для дипломов, сертификатов и важных документов**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-credhub--psi.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://credhub-psi.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Storage-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Vitest](https://img.shields.io/badge/Tests-58%20passing-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)](#тестирование-и-скрипты)

[Возможности](#-ключевые-возможности) •
[Стек](#-технологический-стек) •
[Архитектура](#-архитектура) •
[Безопасность](#-безопасность) •
[Быстрый старт](#-быстрый-старт-локально) •
[Деплой](#-деплой-на-vercel--supabase) •
[API](#-api-эндпоинты)

</div>

---

## О проекте

**CredHub** — это современный full-stack веб-дашборд для безопасного хранения, каталогизации, предпросмотра и передачи личных документов (дипломов, сертификатов, договоров, справок, сканов).

Приложение спроектировано по принципу **multi-tenant с полной изоляцией данных пользователей**, поддерживает встроенный просмотр популярных офисных форматов прямо в браузере, отслеживание сроков действия документов, мягкое удаление в корзину, пакетную выгрузку в ZIP и временные публичные ссылки для безопасного обмена файлами.

---

## ✨ Ключевые возможности

### 📂 Загрузка и организация файлов
- **Drag-and-drop и мультизагрузка** с проверкой лимита **5 МБ** на клиенте и сервере.
- **Автосжатие изображений в браузере** (Canvas) для фото свыше 5 МБ перед отправкой.
- **Автоматическая категоризация** загруженных файлов: `PDF`, `Word`, `Excel`, `Другие` с живыми счётчиками в боковой панели.
- **Метаданные, теги и избранное:** переименование, добавление заметок, фильтрация по тегам и закрепление важных документов сверху списка.
- **Поиск и сортировка:** регистронезависимый поиск (включая кириллицу через `nameLower`), сортировка по дате, имени и размеру.
- **Два режима отображения:** компактный **Список** и **Плитка** с превью-миниатюрами изображений.

### 👁️ Просмотр, экспорт и обмен
- **Встроенный предпросмотр форматов:**
  - `PDF` и изображения — нативный рендер в модальном окне;
  - `Word (.docx)` — серверная конвертация через `mammoth` с белым списком HTML-тегов;
  - `Excel (.xlsx / .xls)` — многолистовые таблицы с переключением вкладок через `xlsx`;
  - текстовые файлы — безопасный предпросмотр;
  - прочие бинарные форматы — информативная карточка со скачиванием оригинала.
- **Пакетные операции и ZIP:** выбор нескольких документов, массовое перемещение в корзину и выгрузка одним **ZIP-архивом** с поддержкой UTF-8 имён (`src/lib/zip.ts`).
- **Временные ссылки «Поділитися»:** генерация публичной read-only ссылки (`/share/[token]`) с ограниченным сроком действия и мгновенным отзывом.

### ⏳ Контроль сроков и корзина
- **Срок действия документа («Дійсний до»):** цветные статус-бейджи (*актуальный*, *истекает*, *просрочен*) и быстрый фильтр истекающих документов.
- **Корзина (Soft Delete):** безопасное удаление в корзину с возможностью восстановления или полной очистки (с одновременным удалением физического файла из хранилища).

### 🌍 Интерфейс, темы и личный кабинет
- **Мультиязычность (UA / RU / EN):** украинский язык по умолчанию с компактным выпадающим переключателем в шапке.
- **Тёмная и светлая темы** с сохранением выбора в `localStorage`.
- **Полная адаптивность (`320px` – `1440px+`):** сворачиваемая боковая панель на десктопе (`lg+`) и выдвижное drawer-меню на планшетах и смартфонах.
- **Личный кабинет (`/profile`):** редактирование имени и email, смена пароля с проверкой текущего, загрузка/удаление аватара и статистика занятого хранилища.

---

## 🛠 Технологический стек

| Слой | Технологии | Назначение |
| --- | --- | --- |
| **Framework** | Next.js 15 (App Router), React 19, TypeScript 5.7 | SSR/CSR, API Route Handlers, Edge Middleware |
| **UI & Styling** | Tailwind CSS 3.4, `lucide-react` | Адаптивный интерфейс, светлая/тёмная темы, иконки |
| **ORM & БД** | Prisma ORM 6, SQLite (dev/test), PostgreSQL (prod) | Типобезопасный доступ к данным и миграции |
| **Файловое хранилище** | `LocalStorageProvider` / `SupabaseStorageProvider` | Абстракция `StorageProvider` для локального диска и облака |
| **Аутентификация** | `jose` (JWT HS256), `bcryptjs` | HTTP-only cookie-сессии и хеширование паролей |
| **Парсинг документов** | `mammoth`, `xlsx`, встроенный UTF-8 ZIP builder | Предпросмотр `.docx`/`.xlsx` и сборка ZIP без лишних зависимостей |
| **Тестирование** | Vitest 3 | 20 тест-наборов (58 тестов) с изолированной БД |
| **Деплой** | Vercel + Supabase | Автосборка через `vercel.json`, приватный Storage + RLS |

---

## 🏗 Архитектура

```mermaid
flowchart LR
    Client["Браузер (UA / RU / EN, Dark/Light)"]
    MW["Next.js Middleware<br/>JWT-проверка + защита маршрутов"]
    API["Next.js App Router API<br/>/api/auth · /api/profile · /api/files · /api/share"]
    Prisma["Prisma ORM 6"]
    DB[("SQLite (dev/test)<br/>Supabase PostgreSQL (prod)")]
    Storage["StorageProvider"]
    Local[("Локальный диск<br/>./storage")]
    Cloud[("Supabase Storage<br/>приватный бакет credhub-files")]

    Client --> MW --> API
    API --> Prisma --> DB
    API --> Storage
    Storage -->|local| Local
    Storage -->|supabase| Cloud
```

### Модели данных
- **`User`** — учётные записи пользователей (`id`, `name`, `email`, `passwordHash`, `avatarKey`, `createdAt`).
- **`FileRecord`** — метаданные документов (`name`, `nameLower`, `category`, `mimeType`, `size`, `storageKey`, `description`, `tags`, `isFavorite`, `expiresAt`, `deletedAt`, связь с `User`).
- **`ShareLink`** — временные публичные токены доступа к конкретному `FileRecord` с датой истечения (`token`, `expiresAt`, `createdAt`).

---

## 🔒 Безопасность

- **Сессии и пароли:** пароли хешируются с помощью `bcryptjs`, сессии хранятся в `HttpOnly`, `SameSite=Lax` cookie (`credhub_session`, JWT HS256). В production проверяется обязательная длина `SESSION_SECRET` ≥ 32 символов.
- **Строгая изоляция владельцев:** каждый эндпоинт проверяет принадлежность файла текущему пользователю (`403 Forbidden` при попытке доступа к чужим документам).
- **Rate Limiting:** защита маршрутов авторизации от перебора паролей (`src/lib/rate-limit.ts`).
- **Защита от XSS и инъекций:**
  - блокировка небезопасного inline-рендера `SVG` и `HTML` с принудительной отдачей `Content-Security-Policy: default-src 'none'; sandbox`;
  - allowlist-санитизация HTML после конвертации `.docx` через `mammoth`;
  - глобальные заголовки безопасности в `next.config.mjs`: `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
- **Защита Supabase:** приватный бакет (`Public bucket: OFF`), поддержка серверных ключей `sb_secret_...` и legacy `service_role` только на бэкенде, а также скрипт [`prisma/supabase-rls.sql`](./prisma/supabase-rls.sql), включающий **Row Level Security** на таблицах `User`, `FileRecord` и `ShareLink` для полной блокировки публичного `anon` PostgREST-доступа.

---

## 🚀 Быстрый старт (локально)

### Требования
- **Node.js 20+** (проверено на Node.js 24) и **npm**

### Установка и запуск

1. **Клонируйте репозиторий:**
   ```bash
   git clone https://github.com/Art-Pasha/CredHub.git
   cd CredHub
   ```

2. **Создайте файл окружения `.env`:**
   ```bash
   cp .env.example .env
   ```
   > В Windows PowerShell: `Copy-Item .env.example .env`

   Минимальная конфигурация для локальной разработки на SQLite:
   ```env
   DATABASE_URL="file:./dev.db"
   SESSION_SECRET="credhub-local-dev-secret-change-in-production-2026"
   STORAGE_LOCAL_DIR="./storage"
   ```

3. **Установите зависимости:**
   ```bash
   npm install
   ```
   > В Windows PowerShell при ограниченной политике выполнения скриптов используйте `npm.cmd` и `npx.cmd`.

4. **Примените миграции Prisma (SQLite):**
   ```bash
   npx prisma migrate dev
   ```

5. **Запустите сервер разработки:**
   ```bash
   npm run dev
   ```
   Откройте [http://localhost:3000](http://localhost:3000), создайте первый аккаунт и начните работу.

---

## ☁️ Деплой на Vercel + Supabase

Проект полностью готов к production-деплою без изменения локальной SQLite-среды:

### 1. Подготовка Supabase
1. Создайте проект в [Supabase](https://supabase.com/).
2. В разделе **Storage** создайте **приватный** бакет `credhub-files` (`Public bucket` — **ВЫКЛ**).
3. В разделе **Connect** скопируйте строки подключения:
   - **Transaction pooler (порт `6543`)** → `DATABASE_URL` (добавьте `?pgbouncer=true&connection_limit=1`);
   - **Direct connection (порт `5432`)** → `DIRECT_URL`.
4. В **Project Settings → API** скопируйте `Project URL` (`SUPABASE_URL`) и серверный ключ (`sb_secret_...` или `service_role`) → `SUPABASE_SERVICE_ROLE_KEY`.

### 2. Переменные окружения в Vercel
Импортируйте репозиторий в [Vercel](https://vercel.com/) — файл [`vercel.json`](./vercel.json) автоматически выполнит `npm run vercel-build` (генерация PostgreSQL Prisma Client из `prisma/schema.postgresql.prisma`, синхронизация таблиц и сборка Next.js).

Добавьте переменные в **Vercel → Settings → Environment Variables** *(никогда не коммитьте секреты в Git и не добавляйте префикс `NEXT_PUBLIC_`)*:

| Переменная | Обязательна | Описание |
| --- | :---: | --- |
| `DATABASE_URL` | Да | Строка подключения Supabase Transaction Pooler (`:6543`) |
| `DIRECT_URL` | Да | Прямое подключение Supabase PostgreSQL (`:5432`) для Prisma |
| `SUPABASE_URL` | Да | URL вашего проекта Supabase (`https://<ref>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Да | Серверный ключ Supabase (`sb_secret_...` или legacy JWT `service_role`) |
| `SUPABASE_STORAGE_BUCKET` | Да | Имя приватного бакета (по умолчанию `credhub-files`) |
| `SESSION_SECRET` | Да | Случайная строка ≥ 32 символов (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`) |

### 3. Включение RLS после первого деплоя
Откройте **Supabase → SQL Editor** и выполните [`prisma/supabase-rls.sql`](./prisma/supabase-rls.sql). Это закроет публичный PostgREST-доступ к таблицам, сохранив работу серверного Prisma-клиента.

> При наличии `SUPABASE_URL` и `SUPABASE_SERVICE_ROLE_KEY` фабрика `getStorageProvider()` автоматически переключается на `SupabaseStorageProvider`. Все загрузки выполняются через защищённый серверный эндпоинт `POST /api/files`.

---

## 🔌 API-эндпоинты

<details>
<summary><strong>Показать полный список REST API</strong></summary>

### Аутентификация
| Метод | Путь | Описание |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Регистрация пользователя и выдача сессии |
| `POST` | `/api/auth/login` | Вход по email и паролю (с rate-limiting) |
| `POST` | `/api/auth/logout` | Завершение сессии и очистка cookie |
| `GET` | `/api/auth/me` | Получение данных текущего пользователя |

### Профиль
| Метод | Путь | Описание |
| --- | --- | --- |
| `GET` / `PATCH` | `/api/profile` | Профиль пользователя + статистика хранилища / обновление имени и email |
| `PATCH` | `/api/profile/password` | Смена пароля с проверкой текущего |
| `GET` / `POST` / `DELETE` | `/api/profile/avatar` | Получение, загрузка (до 5 МБ) и удаление аватара |

### Файлы, корзина, ZIP и обмен
| Метод | Путь | Описание |
| --- | --- | --- |
| `GET` / `POST` | `/api/files` | Список файлов (фильтры: категория, поиск, теги, сортировка, сроки, корзина) / загрузка файла |
| `GET` / `PATCH` / `DELETE` | `/api/files/[id]` | Получение, редактирование метаданных (имя, заметка, теги, избранное, срок) / удаление (`?soft=1` в корзину) |
| `GET` | `/api/files/[id]/preview` | Безопасный предпросмотр (`PDF`, изображения, `.docx`, `.xlsx`, текст) |
| `GET` | `/api/files/[id]/download` | Скачивание оригинального файла |
| `POST` | `/api/files/[id]/restore` | Восстановление файла из корзины |
| `DELETE` | `/api/files/trash` | Полная очистка корзины |
| `POST` | `/api/files/batch` | Массовые операции с выбранными файлами |
| `POST` | `/api/files/batch-zip` | Скачивание выбранных файлов единым UTF-8 ZIP-архивом |
| `GET` / `POST` / `DELETE` | `/api/files/[id]/share` | Просмотр, создание и отзыв временной ссылки «Поділитися» |
| `GET` | `/api/share/[token]` | Публичные метаданные расшаренного документа |
| `GET` | `/api/share/[token]/download` | Публичное скачивание документа по токену |

</details>

---

## 📁 Структура проекта

```text
CredHub/
├── prisma/
│   ├── schema.prisma              # Схема SQLite для локальной разработки и тестов
│   ├── schema.postgresql.prisma   # Схема PostgreSQL для Vercel + Supabase
│   ├── supabase-rls.sql           # SQL-скрипт включения RLS в Supabase
│   └── migrations/                # История миграций Prisma
├── src/
│   ├── middleware.ts              # Edge-защита приватных страниц и API
│   ├── app/
│   │   ├── icon.svg               # Минималистичный SVG-фавикон
│   │   ├── page.tsx               # Главный дашборд документов
│   │   ├── login/ & register/     # Страницы аутентификации
│   │   ├── profile/               # Личный кабинет и статистика
│   │   ├── share/[token]/         # Публичная страница расшаренного файла
│   │   └── api/                   # REST API Route Handlers
│   ├── components/                # DashboardShell, FileUploadZone, Modals, Theme & Language UI
│   └── lib/                       # storage, auth, session, preview, i18n, zip, rate-limit, compression
├── tests/                         # 20 наборов автотестов Vitest (unit, API, E2E, security)
├── next.config.mjs                # Security headers и rewrite /favicon.ico -> /icon.svg
└── vercel.json                    # Команда сборки для Vercel
```

---

## 🧪 Тестирование и скрипты

Все автотесты выполняются на изолированной тестовой базе `prisma/test.db` и **не затрагивают** локальную `prisma/dev.db`.

| Команда | Описание |
| --- | --- |
| `npm run dev` | Запуск локального dev-сервера на `http://localhost:3000` |
| `npm test` | Единоразовый прогон всех **20 тест-наборов (58 тестов)** в Vitest |
| `npm run test:watch` | Запуск тестов в watch-режиме |
| `npm run build` | Production-сборка Next.js |
| `npm run start` | Запуск собранного production-сервера локально |
| `npm run vercel-build` | Сборка для Vercel (Prisma PostgreSQL generate + db push + Next.js build) |

Покрытие тестами включает: авторизацию и middleware, профиль и аватары, CRUD файлов и изоляцию пользователей, предпросмотр всех форматов, мультиязычность, теги/избранное/сортировку, сроки действия, корзину, ZIP-архивы, публичные ссылки, сжатие изображений, безопасность/Supabase-заголовки, адаптивные фиксы и полный E2E-цикл сервера.
