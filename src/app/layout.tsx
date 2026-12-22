import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CredHub — Личное хранилище документов",
  description:
    "Веб-дашборд для загрузки, хранения, поиска и просмотра дипломов, сертификатов и личных документов.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
