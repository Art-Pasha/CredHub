export type FileCategory = "PDF" | "WORD" | "EXCEL" | "OTHER";

export type CategoryFilter = "ALL" | FileCategory;

export interface CategoryNavItem {
  id: CategoryFilter;
  label: string;
  description: string;
}

export const SIDEBAR_CATEGORIES: readonly CategoryNavItem[] = [
  {
    id: "ALL",
    label: "Все",
    description: "Все загруженные документы и сертификаты",
  },
  {
    id: "PDF",
    label: "PDF",
    description: "Документы в формате .pdf",
  },
  {
    id: "WORD",
    label: "Word",
    description: "Текстовые документы .doc и .docx",
  },
  {
    id: "EXCEL",
    label: "Excel",
    description: "Электронные таблицы .xls и .xlsx",
  },
  {
    id: "OTHER",
    label: "Другие",
    description: "Изображения, текстовые и прочие форматы",
  },
] as const;
