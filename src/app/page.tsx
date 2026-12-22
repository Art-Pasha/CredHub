export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-3xl font-bold tracking-tight">CredHub</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          Личный кабинет для хранения, поиска и просмотра дипломов, сертификатов
          и других документов.
        </p>
      </div>
    </main>
  );
}
