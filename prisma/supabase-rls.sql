-- Выполните этот SQL в Supabase Dashboard -> SQL Editor после первого деплоя (создания таблиц).
-- Включает Row Level Security (RLS) без публичных политик: доступ через PostgREST (anon key)
-- полностью закрыт, а сервер Prisma работает через защищённое подключение БД.

ALTER TABLE public."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."FileRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."ShareLink" ENABLE ROW LEVEL SECURITY;
