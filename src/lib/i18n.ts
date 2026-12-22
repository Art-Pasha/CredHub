import type { CategoryFilter } from "@/lib/categories";
import { CLIENT_MAX_FILE_SIZE_BYTES } from "@/lib/dashboard-helpers";

export type Locale = "uk" | "ru" | "en";

export const DEFAULT_LOCALE: Locale = "uk";
export const LOCALE_STORAGE_KEY = "credhub-locale";

export interface LocaleOption {
  code: Locale;
  shortLabel: string;
  nativeName: string;
}

export const SUPPORTED_LOCALES: readonly LocaleOption[] = [
  { code: "uk", shortLabel: "UA", nativeName: "Українська" },
  { code: "ru", shortLabel: "RU", nativeName: "Русский" },
  { code: "en", shortLabel: "EN", nativeName: "English" },
] as const;

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isValidLocale(value: unknown): value is Locale {
  return value === "uk" || value === "ru" || value === "en";
}

export function resolveInitialLocale(
  storedValue: string | null | undefined
): Locale {
  return isValidLocale(storedValue) ? storedValue : DEFAULT_LOCALE;
}

export function readLocalePreference(
  storage: Pick<SimpleStorage, "getItem">
): Locale | null {
  try {
    const raw = storage.getItem(LOCALE_STORAGE_KEY);
    return isValidLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveLocalePreference(
  storage: Pick<SimpleStorage, "setItem">,
  locale: Locale
): void {
  try {
    storage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ігноруємо помилки доступу до localStorage
  }
}

export function getIntlLocale(locale: Locale): string {
  switch (locale) {
    case "uk":
      return "uk-UA";
    case "ru":
      return "ru-RU";
    case "en":
      return "en-US";
  }
}

export function formatFileSizeLocalized(bytes: number, locale: Locale): string {
  const units =
    locale === "en" ? ["B", "KB", "MB"] : ["Б", "КБ", "МБ"];
  if (bytes < 1024) return `${bytes} ${units[0]}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${units[1]}`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ${units[2]}`;
}

export function formatShortDateLocalized(
  isoDate: string,
  locale: Locale
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatDateLocalized(isoDate: string, locale: Locale): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function validateUploadFileLocalized(
  file: { name: string; size: number },
  locale: Locale
): string | null {
  if (file.size <= 0) {
    if (locale === "uk") return `Файл «${file.name}» порожній і не може бути завантажений.`;
    if (locale === "ru") return `Файл «${file.name}» пустой и не может быть загружен.`;
    return `File "${file.name}" is empty and cannot be uploaded.`;
  }
  if (file.size > CLIENT_MAX_FILE_SIZE_BYTES) {
    if (locale === "uk") return `Файл «${file.name}» перевищує допустимий ліміт 5 МБ.`;
    if (locale === "ru") return `Файл «${file.name}» превышает допустимый лимит 5 МБ.`;
    return `File "${file.name}" exceeds the 5 MB size limit.`;
  }
  return null;
}

const API_ERROR_MAP: Record<string, { uk: string; ru: string; en: string }> = {
  "Требуется авторизация": {
    uk: "Потрібна авторизація",
    ru: "Требуется авторизация",
    en: "Authentication required",
  },
  "Некорректный формат запроса": {
    uk: "Некоректний формат запиту",
    ru: "Некорректный формат запроса",
    en: "Invalid request format",
  },
  "Имя обязательно для заполнения": {
    uk: "Ім'я обов'язкове для заповнення",
    ru: "Имя обязательно для заполнения",
    en: "Name is required",
  },
  "Имя должно содержать минимум 2 символа": {
    uk: "Ім'я повинно містити щонайменше 2 символи",
    ru: "Имя должно содержать минимум 2 символа",
    en: "Name must be at least 2 characters",
  },
  "Имя не должно превышать 100 символов": {
    uk: "Ім'я не повинно перевищувати 100 символів",
    ru: "Имя не должно превышать 100 символов",
    en: "Name must not exceed 100 characters",
  },
  "Укажите корректный email": {
    uk: "Вкажіть коректний email",
    ru: "Укажите корректный email",
    en: "Please enter a valid email",
  },
  "Пароль должен содержать минимум 6 символов": {
    uk: "Пароль повинен містити щонайменше 6 символів",
    ru: "Пароль должен содержать минимум 6 символов",
    en: "Password must be at least 6 characters",
  },
  "Пароль не должен превышать 128 символов": {
    uk: "Пароль не повинен перевищувати 128 символів",
    ru: "Пароль не должен превышать 128 символов",
    en: "Password must not exceed 128 characters",
  },
  "Пользователь с таким email уже зарегистрирован": {
    uk: "Користувач із таким email вже зареєстрований",
    ru: "Пользователь с таким email уже зарегистрирован",
    en: "A user with this email already exists",
  },
  "Введите корректный email и пароль": {
    uk: "Введіть коректний email та пароль",
    ru: "Введите корректный email и пароль",
    en: "Enter a valid email and password",
  },
  "Неверный email или пароль": {
    uk: "Невірний email або пароль",
    ru: "Неверный email или пароль",
    en: "Invalid email or password",
  },
  "Этот email уже используется другим пользователем": {
    uk: "Цей email вже використовується іншим користувачем",
    ru: "Этот email уже используется другим пользователем",
    en: "This email is already in use by another account",
  },
  "Введите текущий пароль": {
    uk: "Введіть поточний пароль",
    ru: "Введите текущий пароль",
    en: "Enter your current password",
  },
  "Текущий пароль указан неверно": {
    uk: "Поточний пароль вказано невірно",
    ru: "Текущий пароль указан неверно",
    en: "Current password is incorrect",
  },
  "Размер изображения превышает допустимый лимит 5 МБ": {
    uk: "Розмір зображення перевищує допустимий ліміт 5 МБ",
    ru: "Размер изображения превышает допустимый лимит 5 МБ",
    en: "Image size exceeds the 5 MB limit",
  },
  "Допустимы только изображения (JPG, PNG, WebP, GIF)": {
    uk: "Допустимі лише зображення (JPG, PNG, WebP, GIF)",
    ru: "Допустимы только изображения (JPG, PNG, WebP, GIF)",
    en: "Only image files are allowed (JPG, PNG, WebP, GIF)",
  },
  "Размер файла превышает допустимый лимит 5 МБ": {
    uk: "Розмір файлу перевищує допустимий ліміт 5 МБ",
    ru: "Размер файла превышает допустимый лимит 5 МБ",
    en: "File size exceeds the 5 MB limit",
  },
  "Выберите непустой файл для загрузки": {
    uk: "Оберіть непорожній файл для завантаження",
    ru: "Выберите непустой файл для загрузки",
    en: "Select a non-empty file to upload",
  },
  "Файл не найден": {
    uk: "Файл не знайдено",
    ru: "Файл не найден",
    en: "File not found",
  },
  "Нет доступа к этому файлу": {
    uk: "Немає доступу до цього файлу",
    ru: "Нет доступа к этому файлу",
    en: "You do not have access to this file",
  },
  "Нет прав на удаление этого файла": {
    uk: "Немає прав на видалення цього файлу",
    ru: "Нет прав на удаление этого файла",
    en: "You do not have permission to delete this file",
  },
  "Название файла должно содержать от 1 до 200 символов": {
    uk: "Назва файлу повинна містити від 1 до 200 символів",
    ru: "Название файла должно содержать от 1 до 200 символов",
    en: "File name must be between 1 and 200 characters",
  },
  "Описание не должно превышать 500 символов": {
    uk: "Нотатка не повинна перевищувати 500 символів",
    ru: "Описание не должно превышать 500 символов",
    en: "Description must not exceed 500 characters",
  },
  "Слишком много попыток. Повторите позже": {
    uk: "Забагато спроб. Повторіть пізніше",
    ru: "Слишком много попыток. Повторите позже",
    en: "Too many attempts. Please try again later",
  },
};

export function translateApiError(
  serverMessage: string | undefined,
  locale: Locale,
  fallback: string
): string {
  if (!serverMessage) return fallback;
  const mapped = API_ERROR_MAP[serverMessage];
  if (mapped) return mapped[locale];
  return serverMessage;
}

export interface Translations {
  appDescription: string;
  languageLabel: string;
  theme: {
    light: string;
    dark: string;
    toLightAria: string;
    toDarkAria: string;
  };
  shell: {
    categoriesHeading: string;
    categoriesNavAria: string;
    openMobileMenuAria: string;
    closeMobileMenuAria: string;
    collapseSidebarAria: string;
    expandSidebarAria: string;
    profile: string;
    logout: string;
    logoutAria: string;
  };
  categories: Record<CategoryFilter, { label: string; description: string }>;
  dashboard: {
    activeFilterPrefix: string;
    title: string;
    searchPlaceholder: string;
    searchAria: string;
    clearSearchAria: string;
    uploadAria: string;
    uploadDropTitle: string;
    uploadUploadingPrefix: string;
    uploadSubtitle: string;
    uploadChooseButton: string;
    uploadSingleSuccess: string;
    uploadMultiSuccessPrefix: string;
    uploadNetworkError: string;
    uploadUnexpectedResponse: string;
    filesListAria: string;
    loadErrorFallback: string;
    loadNetworkError: string;
    deleteErrorFallback: string;
    deleteNetworkError: string;
    emptySearchTitlePrefix: string;
    emptySearchTitleSuffix: string;
    emptySearchHint: string;
    emptyCategoryPrefix: string;
    emptyCategorySuffix: string;
    emptyCategoryHint: string;
    uploadedPrefix: string;
    previewButton: string;
    downloadButton: string;
    deleteButtonAriaPrefix: string;
    deleteTitle: string;
  };
  preview: {
    downloadOriginal: string;
    closeAria: string;
    loading: string;
    loadErrorFallback: string;
    networkError: string;
    openPdfNewTab: string;
    emptyDocx: string;
    excelTabsAria: string;
    emptySheet: string;
    textTruncatedHint: string;
    unsupportedTitle: string;
  };
  deleteModal: {
    title: string;
    bodyBeforeName: string;
    bodyAfterName: string;
    cancel: string;
    confirm: string;
    deleting: string;
  };
  profile: {
    backToDocuments: string;
    title: string;
    subtitle: string;
    avatarHeading: string;
    uploadAvatar: string;
    uploadingAvatar: string;
    avatarHint: string;
    avatarInvalidType: string;
    avatarTooLarge: string;
    avatarSuccess: string;
    avatarErrorFallback: string;
    avatarNetworkError: string;
    personalHeading: string;
    nameLabel: string;
    emailLabel: string;
    saveChanges: string;
    savingChanges: string;
    profileSuccess: string;
    profileErrorFallback: string;
    profileNetworkError: string;
    passwordHeading: string;
    currentPasswordLabel: string;
    newPasswordLabel: string;
    newPasswordPlaceholder: string;
    confirmNewPasswordLabel: string;
    confirmNewPasswordPlaceholder: string;
    passwordTooShort: string;
    passwordMismatch: string;
    passwordSuccess: string;
    passwordErrorFallback: string;
    passwordNetworkError: string;
    updatePassword: string;
    updatingPassword: string;
  };
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    loginSubmit: string;
    loginSubmitting: string;
    loginErrorFallback: string;
    noAccount: string;
    goToRegister: string;
    registerTitle: string;
    registerSubtitle: string;
    nameLabel: string;
    namePlaceholder: string;
    emailLabel: string;
    passwordLabel: string;
    passwordLoginPlaceholder: string;
    passwordRegisterPlaceholder: string;
    confirmPasswordLabel: string;
    confirmPasswordPlaceholder: string;
    registerSubmit: string;
    registerSubmitting: string;
    registerErrorFallback: string;
    hasAccount: string;
    goToLogin: string;
    networkError: string;
  };
  metadata: {
    favoritesFilter: string;
    tagsHeading: string;
    allTagsClear: string;
    pinAria: string;
    unpinAria: string;
    editButtonTitle: string;
    editButtonAriaPrefix: string;
    modalTitle: string;
    nameLabel: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    tagsLabel: string;
    tagsPlaceholder: string;
    tagsHint: string;
    favoriteCheckbox: string;
    cancel: string;
    save: string;
    saving: string;
    saveErrorFallback: string;
    saveNetworkError: string;
    activeTagPrefix: string;
  };
  viewAndStats: {
    sortAria: string;
    sortNewest: string;
    sortOldest: string;
    sortNameAsc: string;
    sortNameDesc: string;
    sortSizeDesc: string;
    sortSizeAsc: string;
    viewListAria: string;
    viewGridAria: string;
    removeAvatar: string;
    removingAvatar: string;
    avatarRemoved: string;
    avatarRemoveError: string;
    storageHeading: string;
    totalFilesLabel: string;
    totalSizeLabel: string;
    filesCountSuffix: string;
  };
  expiry: {
    sidebarFilter: string;
    fieldLabel: string;
    clearDate: string;
    validUntilPrefix: string;
    expiresToday: string;
    expiresInPrefix: string;
    daysSuffix: string;
    expiredBadge: string;
  };
  trash: {
    sidebarLabel: string;
    title: string;
    description: string;
    emptyTitle: string;
    emptyHint: string;
    restoreButton: string;
    deleteForeverButton: string;
    emptyTrashButton: string;
    emptyTrashConfirm: string;
    moveToTrashTitle: string;
    moveToTrashBodyBefore: string;
    moveToTrashBodyAfter: string;
    moveToTrashConfirm: string;
    deletedPrefix: string;
  };
  batch: {
    selectAll: string;
    selectedPrefix: string;
    downloadZip: string;
    zipping: string;
    moveSelectedToTrash: string;
    clearSelection: string;
    selectFileAriaPrefix: string;
    zipError: string;
  };
  share: {
    buttonTitle: string;
    modalTitle: string;
    modalSubtitle: string;
    durationLabel: string;
    duration24h: string;
    duration3d: string;
    duration7d: string;
    duration30d: string;
    createButton: string;
    creatingButton: string;
    activeLinksHeading: string;
    noLinks: string;
    expiresPrefix: string;
    copyButton: string;
    copiedButton: string;
    revokeButton: string;
    publicBadge: string;
    publicExpiredTitle: string;
    publicExpiredHint: string;
    publicBackHome: string;
    compressedImageNotice: string;
  };
}

const TRANSLATIONS: Record<Locale, Translations> = {
  uk: {
    appDescription:
      "Веб-дашборд для завантаження, зберігання, пошуку та перегляду дипломів, сертифікатів і особистих документів.",
    languageLabel: "Мова інтерфейсу",
    theme: {
      light: "Світла",
      dark: "Темна",
      toLightAria: "Перемкнути на світлу тему",
      toDarkAria: "Перемкнути на темну тему",
    },
    shell: {
      categoriesHeading: "Категорії файлів",
      categoriesNavAria: "Категорії документів",
      openMobileMenuAria: "Відкрити меню категорій",
      closeMobileMenuAria: "Закрити меню категорій",
      collapseSidebarAria: "Згорнути панель фільтрів",
      expandSidebarAria: "Розгорнути панель фільтрів",
      profile: "Профіль",
      logout: "Вийти",
      logoutAria: "Вийти з акаунта",
    },
    categories: {
      ALL: {
        label: "Усі",
        description: "Усі завантажені документи та сертифікати",
      },
      PDF: {
        label: "PDF",
        description: "Документи у форматі .pdf",
      },
      WORD: {
        label: "Word",
        description: "Текстові документи .doc та .docx",
      },
      EXCEL: {
        label: "Excel",
        description: "Електронні таблиці .xls та .xlsx",
      },
      OTHER: {
        label: "Інші",
        description: "Зображення, текстові та інші формати",
      },
    },
    dashboard: {
      activeFilterPrefix: "Активний фільтр",
      title: "Мої документи",
      searchPlaceholder: "Пошук за назвою...",
      searchAria: "Пошук файлів за назвою",
      clearSearchAria: "Очистити пошук",
      uploadAria: "Завантаження документів",
      uploadDropTitle: "Перетягніть файли сюди або оберіть на пристрої",
      uploadUploadingPrefix: "Завантаження",
      uploadSubtitle:
        "PDF, Word (.doc, .docx), Excel (.xls, .xlsx), зображення, текст та інші документи. Максимальний розмір одного файлу — 5 МБ.",
      uploadChooseButton: "Обрати файли",
      uploadSingleSuccess: "Файл успішно завантажено та розподілено за категорією.",
      uploadMultiSuccessPrefix: "Успішно завантажено файлів",
      uploadNetworkError: "Помилка мережі під час завантаження файлу. Спробуйте ще раз.",
      uploadUnexpectedResponse: "Неочікувана відповідь сервера під час завантаження.",
      filesListAria: "Список документів",
      loadErrorFallback: "Не вдалося завантажити список файлів.",
      loadNetworkError: "Помилка з'єднання із сервером під час завантаження списку файлів.",
      deleteErrorFallback: "Не вдалося видалити файл.",
      deleteNetworkError: "Помилка з'єднання під час видалення файлу.",
      emptySearchTitlePrefix: "За запитом «",
      emptySearchTitleSuffix: "» нічого не знайдено",
      emptySearchHint: "Спробуйте змінити запит або перемкнути категорію ліворуч.",
      emptyCategoryPrefix: "У категорії «",
      emptyCategorySuffix: "» поки немає файлів",
      emptyCategoryHint:
        "Завантажте свій перший диплом, сертифікат або документ за допомогою області вище.",
      uploadedPrefix: "Завантажено",
      previewButton: "Перегляд",
      downloadButton: "Завантажити",
      deleteButtonAriaPrefix: "Видалити файл",
      deleteTitle: "Видалити",
    },
    preview: {
      downloadOriginal: "Завантажити оригінал",
      closeAria: "Закрити вікно перегляду",
      loading: "Підготовка попереднього перегляду...",
      loadErrorFallback: "Не вдалося завантажити попередній перегляд файлу.",
      networkError: "Помилка з'єднання під час завантаження перегляду.",
      openPdfNewTab: "Відкрити PDF у новій вкладці",
      emptyDocx: "Документ Word не містить відображуваного тексту.",
      excelTabsAria: "Аркуші книги Excel",
      emptySheet: "Аркуш порожній.",
      textTruncatedHint:
        "Показано перші 200 КБ файлу. Для перегляду повністю завантажте оригінал.",
      unsupportedTitle: "Попередній перегляд недоступний",
    },
    deleteModal: {
      title: "Видалити документ?",
      bodyBeforeName: "Файл ",
      bodyAfterName: " буде безповоротно видалено з бази даних та сховища.",
      cancel: "Скасувати",
      confirm: "Видалити",
      deleting: "Видалення...",
    },
    profile: {
      backToDocuments: "Назад до документів",
      title: "Профіль користувача",
      subtitle: "Керуйте аватаром, особистими даними та паролем акаунта.",
      avatarHeading: "Зображення профілю",
      uploadAvatar: "Завантажити аватар",
      uploadingAvatar: "Завантаження...",
      avatarHint: "Підтримуються JPG, PNG, WebP, GIF розміром до 5 МБ.",
      avatarInvalidType: "Допустимі лише зображення (JPG, PNG, WebP, GIF).",
      avatarTooLarge: "Розмір зображення перевищує ліміт 5 МБ.",
      avatarSuccess: "Аватар профілю оновлено.",
      avatarErrorFallback: "Не вдалося завантажити аватар.",
      avatarNetworkError: "Помилка з'єднання під час завантаження зображення.",
      personalHeading: "Особисті дані",
      nameLabel: "Ім'я",
      emailLabel: "Email",
      saveChanges: "Зберегти зміни",
      savingChanges: "Збереження...",
      profileSuccess: "Ім'я та email успішно збережено.",
      profileErrorFallback: "Не вдалося оновити дані профілю.",
      profileNetworkError: "Помилка з'єднання із сервером.",
      passwordHeading: "Зміна пароля",
      currentPasswordLabel: "Поточний пароль",
      newPasswordLabel: "Новий пароль",
      newPasswordPlaceholder: "Мінімум 6 символів",
      confirmNewPasswordLabel: "Підтвердьте новий пароль",
      confirmNewPasswordPlaceholder: "Повторіть пароль",
      passwordTooShort: "Новий пароль повинен містити щонайменше 6 символів.",
      passwordMismatch: "Нові паролі не збігаються.",
      passwordSuccess: "Пароль успішно змінено.",
      passwordErrorFallback: "Не вдалося змінити пароль.",
      passwordNetworkError: "Помилка з'єднання із сервером.",
      updatePassword: "Оновити пароль",
      updatingPassword: "Оновлення...",
    },
    auth: {
      loginTitle: "Вхід в акаунт",
      loginSubtitle: "Увійдіть, щоб отримати доступ до своїх дипломів і документів.",
      loginSubmit: "Увійти",
      loginSubmitting: "Вхід...",
      loginErrorFallback: "Не вдалося виконати вхід",
      noAccount: "Немає акаунта?",
      goToRegister: "Зареєструватися",
      registerTitle: "Реєстрація",
      registerSubtitle: "Створіть особистий кабінет для зберігання дипломів і сертифікатів.",
      nameLabel: "Ім'я",
      namePlaceholder: "Олександр Коваленко",
      emailLabel: "Email",
      passwordLabel: "Пароль",
      passwordLoginPlaceholder: "Введіть пароль",
      passwordRegisterPlaceholder: "Мінімум 6 символів",
      confirmPasswordLabel: "Підтвердьте пароль",
      confirmPasswordPlaceholder: "Повторіть пароль",
      registerSubmit: "Зареєструватися",
      registerSubmitting: "Створення акаунта...",
      registerErrorFallback: "Не вдалося завершити реєстрацію",
      hasAccount: "Вже є акаунт?",
      goToLogin: "Увійти",
      networkError: "Помилка з'єднання із сервером. Спробуйте ще раз.",
    },
    metadata: {
      favoritesFilter: "Обране",
      tagsHeading: "Теги",
      allTagsClear: "Скинути тег",
      pinAria: "Додати в обране",
      unpinAria: "Прибрати з обраного",
      editButtonTitle: "Редагувати",
      editButtonAriaPrefix: "Редагувати метадані файлу",
      modalTitle: "Редагування документа",
      nameLabel: "Назва документа",
      descriptionLabel: "Нотатка / опис",
      descriptionPlaceholder: "Наприклад: диплом з відзнакою або номер сертифіката",
      tagsLabel: "Теги (через кому)",
      tagsPlaceholder: "ВНЗ, Курси, Робота, 2026",
      tagsHint: "До 10 тегів. Розділяйте комами.",
      favoriteCheckbox: "Закріпити в обраному (завжди зверху списку)",
      cancel: "Скасувати",
      save: "Зберегти",
      saving: "Збереження...",
      saveErrorFallback: "Не вдалося зберегти зміни документа.",
      saveNetworkError: "Помилка з'єднання під час збереження.",
      activeTagPrefix: "Тег",
    },
    viewAndStats: {
      sortAria: "Сортування документів",
      sortNewest: "Спочатку нові",
      sortOldest: "Спочатку старі",
      sortNameAsc: "Назва (А → Я)",
      sortNameDesc: "Назва (Я → А)",
      sortSizeDesc: "Спочатку великі",
      sortSizeAsc: "Спочатку малі",
      viewListAria: "Вигляд списком",
      viewGridAria: "Вигляд плиткою",
      removeAvatar: "Видалити аватар",
      removingAvatar: "Видалення...",
      avatarRemoved: "Аватар профілю видалено.",
      avatarRemoveError: "Не вдалося видалити аватар.",
      storageHeading: "Статистика сховища",
      totalFilesLabel: "Усього файлів",
      totalSizeLabel: "Зайнято місця",
      filesCountSuffix: "шт.",
    },
    expiry: {
      sidebarFilter: "Строк дії",
      fieldLabel: "Дійсний до (необов'язково)",
      clearDate: "Очистити",
      validUntilPrefix: "Дійсний до",
      expiresToday: "Спливає сьогодні",
      expiresInPrefix: "Спливає через",
      daysSuffix: "дн.",
      expiredBadge: "Прострочений",
    },
    trash: {
      sidebarLabel: "Кошик",
      title: "Кошик",
      description: "Видалені документи. Ви можете відновити їх або видалити назавжди.",
      emptyTitle: "Кошик порожній",
      emptyHint: "Тут з'являться документи, які ви перемістите у кошик.",
      restoreButton: "Відновити",
      deleteForeverButton: "Назавжди",
      emptyTrashButton: "Очистити кошик",
      emptyTrashConfirm: "Видалити всі файли з кошика назавжди?",
      moveToTrashTitle: "Перемістити у кошик?",
      moveToTrashBodyBefore: "Файл ",
      moveToTrashBodyAfter: " буде переміщено у кошик. Ви зможете відновити його пізніше.",
      moveToTrashConfirm: "У кошик",
      deletedPrefix: "Видалено",
    },
    batch: {
      selectAll: "Обрати всі",
      selectedPrefix: "Обрано",
      downloadZip: "Завантажити ZIP",
      zipping: "Архівація...",
      moveSelectedToTrash: "У кошик",
      clearSelection: "Зняти вибір",
      selectFileAriaPrefix: "Обрати файл",
      zipError: "Не вдалося сформувати ZIP-архів.",
    },
    share: {
      buttonTitle: "Поділитися",
      modalTitle: "Тимчасове посилання на документ",
      modalSubtitle: "Отримувач зможе переглянути та завантажити цей файл без входу в акаунт.",
      durationLabel: "Термін дії посилання",
      duration24h: "24 години",
      duration3d: "3 дні",
      duration7d: "7 днів",
      duration30d: "30 днів",
      createButton: "Створити посилання",
      creatingButton: "Створення...",
      activeLinksHeading: "Активні посилання",
      noLinks: "Активних посилань поки немає.",
      expiresPrefix: "Діє до",
      copyButton: "Копіювати",
      copiedButton: "Скопійовано",
      revokeButton: "Відкликати",
      publicBadge: "Публічний доступ лише для читання",
      publicExpiredTitle: "Посилання недійсне або термін його дії минув",
      publicExpiredHint: "Власник документа міг відкликати доступ або строк посилання завершився.",
      publicBackHome: "На головну CredHub",
      compressedImageNotice: "Великі зображення автоматично стиснуто до ліміту 5 МБ.",
    },
  },
  ru: {
    appDescription:
      "Веб-дашборд для загрузки, хранения, поиска и просмотра дипломов, сертификатов и личных документов.",
    languageLabel: "Язык интерфейса",
    theme: {
      light: "Светлая",
      dark: "Тёмная",
      toLightAria: "Переключить на светлую тему",
      toDarkAria: "Переключить на тёмную тему",
    },
    shell: {
      categoriesHeading: "Категории файлов",
      categoriesNavAria: "Категории документов",
      openMobileMenuAria: "Открыть меню категорий",
      closeMobileMenuAria: "Закрыть меню категорий",
      collapseSidebarAria: "Свернуть панель фильтров",
      expandSidebarAria: "Развернуть панель фильтров",
      profile: "Профиль",
      logout: "Выйти",
      logoutAria: "Выйти из аккаунта",
    },
    categories: {
      ALL: {
        label: "Все",
        description: "Все загруженные документы и сертификаты",
      },
      PDF: {
        label: "PDF",
        description: "Документы в формате .pdf",
      },
      WORD: {
        label: "Word",
        description: "Текстовые документы .doc и .docx",
      },
      EXCEL: {
        label: "Excel",
        description: "Электронные таблицы .xls и .xlsx",
      },
      OTHER: {
        label: "Другие",
        description: "Изображения, текстовые и прочие форматы",
      },
    },
    dashboard: {
      activeFilterPrefix: "Активный фильтр",
      title: "Мои документы",
      searchPlaceholder: "Поиск по названию...",
      searchAria: "Поиск файлов по названию",
      clearSearchAria: "Очистить поиск",
      uploadAria: "Загрузка документов",
      uploadDropTitle: "Перетащите файлы сюда или выберите на устройстве",
      uploadUploadingPrefix: "Загрузка",
      uploadSubtitle:
        "PDF, Word (.doc, .docx), Excel (.xls, .xlsx), изображения, текст и прочие документы. Максимальный размер одного файла — 5 МБ.",
      uploadChooseButton: "Выбрать файлы",
      uploadSingleSuccess: "Файл успешно загружен и распределён по категории.",
      uploadMultiSuccessPrefix: "Успешно загружено файлов",
      uploadNetworkError: "Ошибка сети при загрузке файла. Попробуйте ещё раз.",
      uploadUnexpectedResponse: "Неожиданный ответ сервера при загрузке.",
      filesListAria: "Список документов",
      loadErrorFallback: "Не удалось загрузить список файлов.",
      loadNetworkError: "Ошибка соединения с сервером при загрузке списка файлов.",
      deleteErrorFallback: "Не удалось удалить файл.",
      deleteNetworkError: "Ошибка соединения при удалении файла.",
      emptySearchTitlePrefix: "По запросу «",
      emptySearchTitleSuffix: "» ничего не найдено",
      emptySearchHint: "Попробуйте изменить запрос или переключить категорию слева.",
      emptyCategoryPrefix: "В категории «",
      emptyCategorySuffix: "» пока нет файлов",
      emptyCategoryHint:
        "Загрузите свой первый диплом, сертификат или документ с помощью области выше.",
      uploadedPrefix: "Загружен",
      previewButton: "Просмотр",
      downloadButton: "Скачать",
      deleteButtonAriaPrefix: "Удалить файл",
      deleteTitle: "Удалить",
    },
    preview: {
      downloadOriginal: "Скачать оригинал",
      closeAria: "Закрыть окно просмотра",
      loading: "Подготовка предпросмотра...",
      loadErrorFallback: "Не удалось загрузить предпросмотр файла.",
      networkError: "Ошибка соединения при загрузке предпросмотра.",
      openPdfNewTab: "Открыть PDF в новой вкладке",
      emptyDocx: "Документ Word не содержит отображаемого текста.",
      excelTabsAria: "Листы книги Excel",
      emptySheet: "Лист пустой.",
      textTruncatedHint:
        "Показаны первые 200 КБ файла. Для просмотра целиком скачайте оригинал.",
      unsupportedTitle: "Предпросмотр недоступен",
    },
    deleteModal: {
      title: "Удалить документ?",
      bodyBeforeName: "Файл ",
      bodyAfterName: " будет безвозвратно удалён из базы данных и хранилища.",
      cancel: "Отмена",
      confirm: "Удалить",
      deleting: "Удаление...",
    },
    profile: {
      backToDocuments: "Назад к документам",
      title: "Профиль пользователя",
      subtitle: "Управляйте аватаром, личными данными и паролем аккаунта.",
      avatarHeading: "Изображение профиля",
      uploadAvatar: "Загрузить аватар",
      uploadingAvatar: "Загрузка...",
      avatarHint: "Поддерживаются JPG, PNG, WebP, GIF размером до 5 МБ.",
      avatarInvalidType: "Допустимы только изображения (JPG, PNG, WebP, GIF).",
      avatarTooLarge: "Размер изображения превышает лимит 5 МБ.",
      avatarSuccess: "Аватар профиля обновлён.",
      avatarErrorFallback: "Не удалось загрузить аватар.",
      avatarNetworkError: "Ошибка соединения при загрузке изображения.",
      personalHeading: "Личные данные",
      nameLabel: "Имя",
      emailLabel: "Email",
      saveChanges: "Сохранить изменения",
      savingChanges: "Сохранение...",
      profileSuccess: "Имя и email успешно сохранены.",
      profileErrorFallback: "Не удалось обновить данные профиля.",
      profileNetworkError: "Ошибка соединения с сервером.",
      passwordHeading: "Смена пароля",
      currentPasswordLabel: "Текущий пароль",
      newPasswordLabel: "Новый пароль",
      newPasswordPlaceholder: "Минимум 6 символов",
      confirmNewPasswordLabel: "Подтвердите новый пароль",
      confirmNewPasswordPlaceholder: "Повторите пароль",
      passwordTooShort: "Новый пароль должен содержать минимум 6 символов.",
      passwordMismatch: "Новые пароли не совпадают.",
      passwordSuccess: "Пароль успешно изменён.",
      passwordErrorFallback: "Не удалось изменить пароль.",
      passwordNetworkError: "Ошибка соединения с сервером.",
      updatePassword: "Обновить пароль",
      updatingPassword: "Обновляем...",
    },
    auth: {
      loginTitle: "Вход в аккаунт",
      loginSubtitle: "Войдите, чтобы получить доступ к своим дипломам и документам.",
      loginSubmit: "Войти",
      loginSubmitting: "Входим...",
      loginErrorFallback: "Не удалось выполнить вход",
      noAccount: "Нет аккаунта?",
      goToRegister: "Зарегистрироваться",
      registerTitle: "Регистрация",
      registerSubtitle: "Создайте личный кабинет для хранения дипломов и сертификатов.",
      nameLabel: "Имя",
      namePlaceholder: "Иван Петров",
      emailLabel: "Email",
      passwordLabel: "Пароль",
      passwordLoginPlaceholder: "Введите пароль",
      passwordRegisterPlaceholder: "Минимум 6 символов",
      confirmPasswordLabel: "Подтвердите пароль",
      confirmPasswordPlaceholder: "Повторите пароль",
      registerSubmit: "Зарегистрироваться",
      registerSubmitting: "Создаём аккаунт...",
      registerErrorFallback: "Не удалось завершить регистрацию",
      hasAccount: "Уже есть аккаунт?",
      goToLogin: "Войти",
      networkError: "Ошибка соединения с сервером. Попробуйте снова.",
    },
    metadata: {
      favoritesFilter: "Избранное",
      tagsHeading: "Теги",
      allTagsClear: "Сбросить тег",
      pinAria: "Добавить в избранное",
      unpinAria: "Убрать из избранного",
      editButtonTitle: "Редактировать",
      editButtonAriaPrefix: "Редактировать метаданные файла",
      modalTitle: "Редактирование документа",
      nameLabel: "Название документа",
      descriptionLabel: "Заметка / описание",
      descriptionPlaceholder: "Например: диплом с отличием или номер сертификата",
      tagsLabel: "Теги (через запятую)",
      tagsPlaceholder: "ВУЗ, Курсы, Работа, 2026",
      tagsHint: "До 10 тегов. Разделяйте запятыми.",
      favoriteCheckbox: "Закрепить в избранном (всегда сверху списка)",
      cancel: "Отмена",
      save: "Сохранить",
      saving: "Сохранение...",
      saveErrorFallback: "Не удалось сохранить изменения документа.",
      saveNetworkError: "Ошибка соединения при сохранении.",
      activeTagPrefix: "Тег",
    },
    viewAndStats: {
      sortAria: "Сортировка документов",
      sortNewest: "Сначала новые",
      sortOldest: "Сначала старые",
      sortNameAsc: "Название (А → Я)",
      sortNameDesc: "Название (Я → А)",
      sortSizeDesc: "Сначала большие",
      sortSizeAsc: "Сначала маленькие",
      viewListAria: "Вид списком",
      viewGridAria: "Вид плиткой",
      removeAvatar: "Удалить аватар",
      removingAvatar: "Удаление...",
      avatarRemoved: "Аватар профиля удалён.",
      avatarRemoveError: "Не удалось удалить аватар.",
      storageHeading: "Статистика хранилища",
      totalFilesLabel: "Всего файлов",
      totalSizeLabel: "Занято места",
      filesCountSuffix: "шт.",
    },
    expiry: {
      sidebarFilter: "Срок действия",
      fieldLabel: "Действителен до (необязательно)",
      clearDate: "Очистить",
      validUntilPrefix: "Действителен до",
      expiresToday: "Истекает сегодня",
      expiresInPrefix: "Истекает через",
      daysSuffix: "дн.",
      expiredBadge: "Просрочен",
    },
    trash: {
      sidebarLabel: "Корзина",
      title: "Корзина",
      description: "Удалённые документы. Вы можете восстановить их или удалить навсегда.",
      emptyTitle: "Корзина пуста",
      emptyHint: "Здесь появятся документы, которые вы переместите в корзину.",
      restoreButton: "Восстановить",
      deleteForeverButton: "Навсегда",
      emptyTrashButton: "Очистить корзину",
      emptyTrashConfirm: "Удалить все файлы из корзины навсегда?",
      moveToTrashTitle: "Переместить в корзину?",
      moveToTrashBodyBefore: "Файл ",
      moveToTrashBodyAfter: " будет перемещён в корзину. Вы сможете восстановить его позже.",
      moveToTrashConfirm: "В корзину",
      deletedPrefix: "Удалён",
    },
    batch: {
      selectAll: "Выбрать все",
      selectedPrefix: "Выбрано",
      downloadZip: "Скачать ZIP",
      zipping: "Архивация...",
      moveSelectedToTrash: "В корзину",
      clearSelection: "Снять выбор",
      selectFileAriaPrefix: "Выбрать файл",
      zipError: "Не удалось сформировать ZIP-архив.",
    },
    share: {
      buttonTitle: "Поделиться",
      modalTitle: "Временная ссылка на документ",
      modalSubtitle: "Получатель сможет просмотреть и скачать этот файл без входа в аккаунт.",
      durationLabel: "Срок действия ссылки",
      duration24h: "24 часа",
      duration3d: "3 дня",
      duration7d: "7 дней",
      duration30d: "30 дней",
      createButton: "Создать ссылку",
      creatingButton: "Создание...",
      activeLinksHeading: "Активные ссылки",
      noLinks: "Активных ссылок пока нет.",
      expiresPrefix: "Действует до",
      copyButton: "Копировать",
      copiedButton: "Скопировано",
      revokeButton: "Отозвать",
      publicBadge: "Публичный доступ только для чтения",
      publicExpiredTitle: "Ссылка недействительна или срок её действия истёк",
      publicExpiredHint: "Владелец документа мог отозвать доступ или время действия ссылки закончилось.",
      publicBackHome: "На главную CredHub",
      compressedImageNotice: "Крупные изображения автоматически сжаты до лимита 5 МБ.",
    },
  },
  en: {
    appDescription:
      "Modern dashboard for uploading, storing, searching, and previewing diplomas, certificates, and personal documents.",
    languageLabel: "Interface language",
    theme: {
      light: "Light",
      dark: "Dark",
      toLightAria: "Switch to light theme",
      toDarkAria: "Switch to dark theme",
    },
    shell: {
      categoriesHeading: "File Categories",
      categoriesNavAria: "Document categories",
      openMobileMenuAria: "Open categories menu",
      closeMobileMenuAria: "Close categories menu",
      collapseSidebarAria: "Collapse filter panel",
      expandSidebarAria: "Expand filter panel",
      profile: "Profile",
      logout: "Sign out",
      logoutAria: "Sign out of account",
    },
    categories: {
      ALL: {
        label: "All",
        description: "All uploaded documents and certificates",
      },
      PDF: {
        label: "PDF",
        description: "Documents in .pdf format",
      },
      WORD: {
        label: "Word",
        description: "Word documents (.doc and .docx)",
      },
      EXCEL: {
        label: "Excel",
        description: "Spreadsheets (.xls and .xlsx)",
      },
      OTHER: {
        label: "Other",
        description: "Images, text files, and other formats",
      },
    },
    dashboard: {
      activeFilterPrefix: "Active filter",
      title: "My Documents",
      searchPlaceholder: "Search by filename...",
      searchAria: "Search files by name",
      clearSearchAria: "Clear search",
      uploadAria: "Document upload",
      uploadDropTitle: "Drag and drop files here or choose from your device",
      uploadUploadingPrefix: "Uploading",
      uploadSubtitle:
        "PDF, Word (.doc, .docx), Excel (.xls, .xlsx), images, text, and other files. Maximum size per file is 5 MB.",
      uploadChooseButton: "Choose files",
      uploadSingleSuccess: "File uploaded and categorized successfully.",
      uploadMultiSuccessPrefix: "Files uploaded successfully",
      uploadNetworkError: "Network error while uploading file. Please try again.",
      uploadUnexpectedResponse: "Unexpected server response while uploading.",
      filesListAria: "Document list",
      loadErrorFallback: "Failed to load files list.",
      loadNetworkError: "Connection error while loading files.",
      deleteErrorFallback: "Failed to delete file.",
      deleteNetworkError: "Connection error while deleting file.",
      emptySearchTitlePrefix: 'No results for "',
      emptySearchTitleSuffix: '"',
      emptySearchHint: "Try another search query or switch the category on the left.",
      emptyCategoryPrefix: 'No files in "',
      emptyCategorySuffix: '" yet',
      emptyCategoryHint:
        "Upload your first diploma, certificate, or document using the area above.",
      uploadedPrefix: "Uploaded",
      previewButton: "Preview",
      downloadButton: "Download",
      deleteButtonAriaPrefix: "Delete file",
      deleteTitle: "Delete",
    },
    preview: {
      downloadOriginal: "Download original",
      closeAria: "Close preview modal",
      loading: "Preparing preview...",
      loadErrorFallback: "Failed to load file preview.",
      networkError: "Connection error while loading preview.",
      openPdfNewTab: "Open PDF in new tab",
      emptyDocx: "This Word document contains no displayable text.",
      excelTabsAria: "Excel worksheets",
      emptySheet: "This sheet is empty.",
      textTruncatedHint:
        "Showing the first 200 KB of the file. Download the original to view everything.",
      unsupportedTitle: "Preview unavailable",
    },
    deleteModal: {
      title: "Delete document?",
      bodyBeforeName: "File ",
      bodyAfterName: " will be permanently removed from the database and storage.",
      cancel: "Cancel",
      confirm: "Delete",
      deleting: "Deleting...",
    },
    profile: {
      backToDocuments: "Back to documents",
      title: "User Profile",
      subtitle: "Manage your avatar, personal information, and account password.",
      avatarHeading: "Profile Picture",
      uploadAvatar: "Upload avatar",
      uploadingAvatar: "Uploading...",
      avatarHint: "Supported formats: JPG, PNG, WebP, GIF up to 5 MB.",
      avatarInvalidType: "Only image files are allowed (JPG, PNG, WebP, GIF).",
      avatarTooLarge: "Image size exceeds the 5 MB limit.",
      avatarSuccess: "Profile avatar updated.",
      avatarErrorFallback: "Failed to upload avatar.",
      avatarNetworkError: "Connection error while uploading image.",
      personalHeading: "Personal Information",
      nameLabel: "Name",
      emailLabel: "Email",
      saveChanges: "Save changes",
      savingChanges: "Saving...",
      profileSuccess: "Name and email saved successfully.",
      profileErrorFallback: "Failed to update profile information.",
      profileNetworkError: "Connection error with the server.",
      passwordHeading: "Change Password",
      currentPasswordLabel: "Current password",
      newPasswordLabel: "New password",
      newPasswordPlaceholder: "At least 6 characters",
      confirmNewPasswordLabel: "Confirm new password",
      confirmNewPasswordPlaceholder: "Repeat password",
      passwordTooShort: "New password must be at least 6 characters.",
      passwordMismatch: "New passwords do not match.",
      passwordSuccess: "Password updated successfully.",
      passwordErrorFallback: "Failed to change password.",
      passwordNetworkError: "Connection error with the server.",
      updatePassword: "Update password",
      updatingPassword: "Updating...",
    },
    auth: {
      loginTitle: "Sign in",
      loginSubtitle: "Sign in to access your diplomas, certificates, and documents.",
      loginSubmit: "Sign in",
      loginSubmitting: "Signing in...",
      loginErrorFallback: "Failed to sign in",
      noAccount: "Don't have an account?",
      goToRegister: "Sign up",
      registerTitle: "Create account",
      registerSubtitle: "Create your personal hub for diplomas and certificates.",
      nameLabel: "Name",
      namePlaceholder: "Alex Johnson",
      emailLabel: "Email",
      passwordLabel: "Password",
      passwordLoginPlaceholder: "Enter your password",
      passwordRegisterPlaceholder: "At least 6 characters",
      confirmPasswordLabel: "Confirm password",
      confirmPasswordPlaceholder: "Repeat your password",
      registerSubmit: "Sign up",
      registerSubmitting: "Creating account...",
      registerErrorFallback: "Failed to complete registration",
      hasAccount: "Already have an account?",
      goToLogin: "Sign in",
      networkError: "Connection error with the server. Please try again.",
    },
    metadata: {
      favoritesFilter: "Favorites",
      tagsHeading: "Tags",
      allTagsClear: "Clear tag",
      pinAria: "Add to favorites",
      unpinAria: "Remove from favorites",
      editButtonTitle: "Edit",
      editButtonAriaPrefix: "Edit metadata for",
      modalTitle: "Edit Document",
      nameLabel: "Document name",
      descriptionLabel: "Note / description",
      descriptionPlaceholder: "E.g. graduated with honors or certificate ID",
      tagsLabel: "Tags (comma-separated)",
      tagsPlaceholder: "University, Courses, Work, 2026",
      tagsHint: "Up to 10 tags, separated by commas.",
      favoriteCheckbox: "Pin to favorites (always at the top)",
      cancel: "Cancel",
      save: "Save",
      saving: "Saving...",
      saveErrorFallback: "Failed to save document changes.",
      saveNetworkError: "Connection error while saving.",
      activeTagPrefix: "Tag",
    },
    viewAndStats: {
      sortAria: "Sort documents",
      sortNewest: "Newest first",
      sortOldest: "Oldest first",
      sortNameAsc: "Name (A → Z)",
      sortNameDesc: "Name (Z → A)",
      sortSizeDesc: "Largest first",
      sortSizeAsc: "Smallest first",
      viewListAria: "List view",
      viewGridAria: "Grid view",
      removeAvatar: "Remove avatar",
      removingAvatar: "Removing...",
      avatarRemoved: "Profile avatar removed.",
      avatarRemoveError: "Failed to remove avatar.",
      storageHeading: "Storage Overview",
      totalFilesLabel: "Total files",
      totalSizeLabel: "Space used",
      filesCountSuffix: "files",
    },
    expiry: {
      sidebarFilter: "Expiring",
      fieldLabel: "Valid until (optional)",
      clearDate: "Clear",
      validUntilPrefix: "Valid until",
      expiresToday: "Expires today",
      expiresInPrefix: "Expires in",
      daysSuffix: "d.",
      expiredBadge: "Expired",
    },
    trash: {
      sidebarLabel: "Trash",
      title: "Trash",
      description: "Deleted documents. Restore them anytime or delete permanently.",
      emptyTitle: "Trash is empty",
      emptyHint: "Documents you move to Trash will appear here.",
      restoreButton: "Restore",
      deleteForeverButton: "Delete forever",
      emptyTrashButton: "Empty trash",
      emptyTrashConfirm: "Permanently delete all files in Trash?",
      moveToTrashTitle: "Move to Trash?",
      moveToTrashBodyBefore: "File ",
      moveToTrashBodyAfter: " will be moved to Trash. You can restore it later.",
      moveToTrashConfirm: "Move to Trash",
      deletedPrefix: "Deleted",
    },
    batch: {
      selectAll: "Select all",
      selectedPrefix: "Selected",
      downloadZip: "Download ZIP",
      zipping: "Archiving...",
      moveSelectedToTrash: "Move to Trash",
      clearSelection: "Clear",
      selectFileAriaPrefix: "Select file",
      zipError: "Failed to build ZIP archive.",
    },
    share: {
      buttonTitle: "Share",
      modalTitle: "Temporary Share Link",
      modalSubtitle: "Anyone with this link can view and download this document without signing in.",
      durationLabel: "Link expiration",
      duration24h: "24 hours",
      duration3d: "3 days",
      duration7d: "7 days",
      duration30d: "30 days",
      createButton: "Create link",
      creatingButton: "Creating...",
      activeLinksHeading: "Active links",
      noLinks: "No active share links yet.",
      expiresPrefix: "Expires",
      copyButton: "Copy",
      copiedButton: "Copied",
      revokeButton: "Revoke",
      publicBadge: "Read-only public link",
      publicExpiredTitle: "This link is invalid or has expired",
      publicExpiredHint: "The document owner may have revoked access or the link expired.",
      publicBackHome: "Go to CredHub",
      compressedImageNotice: "Large images were automatically compressed to fit the 5 MB limit.",
    },
  },
};

export function getTranslations(locale: Locale): Translations {
  return TRANSLATIONS[locale] ?? TRANSLATIONS[DEFAULT_LOCALE];
}
