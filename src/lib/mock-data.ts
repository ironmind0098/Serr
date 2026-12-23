import type {
  ClientIdentity,
  ClinicalSession,
  DecryptedNotePayload,
} from "@/types/clinical";

export interface SeedSessionBundle {
  session: ClinicalSession;
  payload: DecryptedNotePayload;
}

const now = new Date();
const daysOffset = (days: number) =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
const daysAgo = (days: number) => daysOffset(-days);

/**
 * 3 fictional clients for immediate demo presentation.
 * Note: CL-001 ("حسین احمدی") and CL-002 ("حمید امیری") intentionally share
 * the Persian initials "ح ا" so the therapist can test initials search & disambiguation.
 */
export const MOCK_CLIENTS: ClientIdentity[] = [
  {
    id: "client-demo-1",
    client_code: "CL-001",
    full_name: "حسین احمدی",
    phone: "۰۹۱۲۳۴۵۶۷۸۹",
    birth_date: "۱۳۷۰/۰۵/۱۲",
    status: "active",
    treatment_goals:
      "رویکرد CBT: کاهش اضطراب شغلی، بهبود بهداشت خواب و تقویت مهارت مرزبندی سالم در محیط کار.",
    created_at: daysAgo(45),
  },
  {
    id: "client-demo-2",
    client_code: "CL-002",
    full_name: "حمید امیری",
    phone: "۰۹۳۵۹۸۷۶۵۴۳",
    birth_date: "۱۳۶۷/۱۱/۲۴",
    status: "active",
    treatment_goals:
      "مراجع آنلاین (خارج از کشور): تنظیم هیجان خشم، تمرین تکنیک وقفه آگاهانه و بهبود گفت‌وگوی بین‌فردی.",
    created_at: daysAgo(30),
  },
  {
    id: "client-demo-3",
    client_code: "CL-003",
    full_name: "سارا مرادی",
    phone: "۰۹۱۹۱۲۳۴۵۶۷",
    birth_date: "۱۳۷۵/۰۲/۰۸",
    status: "paused",
    treatment_goals:
      "فعال‌سازی رفتاری و پیشگیری از عود خلق پایین؛ جلسات پیگیری هر ۳ هفته یک‌بار.",
    created_at: daysAgo(60),
  },
];

export const MOCK_SESSIONS_SEED: SeedSessionBundle[] = [
  {
    session: {
      id: "sess-demo-101",
      client_code: "CL-001",
      session_number: 1,
      session_date: daysAgo(14),
      session_time: "16:00",
      timezone_label: "تهران (IRST)",
      session_status: "completed",
      session_type: "intake",
      summary_tags: ["اضطراب شغلی", "اختلال خواب", "ارزیابی اولیه"],
      created_at: daysAgo(14),
    },
    payload: {
      format: "soap",
      summary: "ارزیابی اولیه پیرامون تنش شغلی و بیدارشدن‌های مکرر شبانه.",
      soap: {
        subjective:
          "مراجع از افزایش فشار کاری در دو ماه اخیر و دشواری در به‌خواب‌رفتن شکایت دارد. احساس نگرانی مداوم درباره ارزیابی عملکرد در محیط کار.",
        objective:
          "هشیار، آراسته، تماس چشمی مناسب. سرعت گفتار کمی بالا هنگام توصیف محیط کار. علائم روان‌پریشی یا افکار آسیب به خود مشاهده نشد.",
        assessment:
          "الگوی اضطراب موقعیتی همراه با کمال‌گرایی شغلی و بهداشت خواب نامناسب.",
        plan: "شروع آموزش بهداشت خواب و معرفی تمرین ثبت افکار خودآیند (CBT) در جلسات بعدی.",
      },
      homework:
        "ثبت ساعت خواب و بیداری به مدت ۷ شب + یادداشت‌برداری از ۳ موقعیت اضطراب‌زا در هفته.",
    },
  },
  {
    session: {
      id: "sess-demo-102",
      client_code: "CL-001",
      session_number: 2,
      session_date: daysAgo(0),
      session_time: "17:30",
      timezone_label: "تهران (IRST)",
      session_status: "completed",
      session_type: "in_person",
      summary_tags: ["بازسازی شناختی", "مرزبندی شغلی", "تنفس دیافراگمی"],
      created_at: daysAgo(0),
    },
    payload: {
      format: "soap",
      summary: "مرور جدول افکار خودآیند و تمرین مهارت تنفس دیافراگمی.",
      soap: {
        subjective:
          "مراجع گزارش داد کیفیت خواب دو شب بهتر بوده، اما هنوز در پاسخ‌گویی به پیام‌های کاری آخر شب دچار تنش می‌شود.",
        objective:
          "آرام‌تر از جلسه قبل، مشارکت فعال در بررسی کاربرگ افکار و پاسخ مثبت به تمرین تنفس.",
        assessment:
          "پیشرفت تدریجی در خودآگاهی هیجانی؛ چالش اصلی همچنان ترس از نه گفتن و مرزبندی با مدیر است.",
        plan: "تمرکز جلسه آینده بر مهارت جرات‌ورزی (Assertiveness) و شبیه‌سازی گفت‌وگوی مرزبندی شغلی.",
      },
      homework:
        "اجرای روزانه ۵ دقیقه تنفس دیافراگمی پیش از خواب + نوشتن یک جمله محترمانه برای تعیین مرز ساعات پاسخ‌گویی.",
    },
  },
  {
    session: {
      id: "sess-demo-201",
      client_code: "CL-002",
      session_number: 1,
      session_date: daysAgo(3),
      session_time: "19:00",
      timezone_label: "اروپا مرکزی (CET)",
      session_status: "completed",
      session_type: "online",
      summary_tags: ["تعارض بین‌فردی", "خشم", "تنظیم هیجان"],
      created_at: daysAgo(3),
    },
    payload: {
      format: "soap",
      summary: "بررسی چرخه تعارض‌های خانوادگی و شناسایی محرک‌های خشم.",
      soap: {
        subjective:
          "مراجع عنوان کرد در بحث‌های خانوادگی به سرعت احساس نادیده‌گرفته‌شدن می‌کند و سپس با عصبانیت واکنش نشان می‌دهد که بعداً باعث پشیمانی می‌شود.",
        objective:
          "همکاری خوب در جلسه آنلاین، بیان شفاف هیجانات، بینش نسبی نسبت به الگوی تکراری واکنش.",
        assessment:
          "دشواری در تنظیم هیجان هنگام احساس بی‌اعتباری؛ نیاز به افزایش فاصله بین محرک و پاسخ.",
        plan: "آموزش تکنیک وقفه آگاهانه (Time-out) و مرور نیازهای هیجانی زیربنایی پشت خشم در جلسه بعد.",
      },
      homework:
        "ثبت ۲ موقعیت تنش‌زا با ذکر احساس بدنی قبل از بروز خشم و تمرین مکث ۲ دقیقه‌ای.",
    },
  },
  {
    session: {
      id: "sess-demo-301",
      client_code: "CL-003",
      session_number: 4,
      session_date: daysAgo(21),
      session_time: "11:00",
      timezone_label: "تهران (IRST)",
      session_status: "completed",
      session_type: "in_person",
      summary_tags: ["خلق پایین", "فعال‌سازی رفتاری", "پیگیری"],
      created_at: daysAgo(21),
    },
    payload: {
      format: "free",
      summary: "مرور برنامه فعال‌سازی رفتاری و تصمیم به فاصله‌گذاری جلسات.",
      freeText:
        "مراجع گزارش داد پیاده‌روی سه‌بار در هفته و ازسرگیری ارتباط با دوستان نزدیک تأثیر محسوسی بر افزایش انرژی روزانه داشته است. با توجه به ثبات نسبی خلق طی چهار هفته اخیر، توافق شد جلسه بعدی با فاصله سه‌هفته‌ای جهت پیگیری و پیشگیری از عود برگزار شود.",
      homework:
        "ادامه روتین پیاده‌روی و ثبت شاخص خلق هفتگی از ۱ تا ۱۰ پیش از جلسه پیگیری.",
    },
  },
  {
    session: {
      id: "sess-demo-202",
      client_code: "CL-002",
      session_number: 2,
      session_date: daysOffset(2),
      session_time: "19:00",
      timezone_label: "اروپا مرکزی (CET)",
      session_status: "scheduled",
      session_type: "online",
      summary_tags: ["نوبت رزروشده", "تنظیم هیجان"],
      created_at: daysAgo(0),
    },
    payload: {
      format: "free",
      summary: "جلسه آینده برنامه‌ریزی‌شده — پیگیری تمرین مکث ۲ دقیقه‌ای.",
      freeText:
        "دستور جلسه پیشنهادی: بررسی کاربرگ موقعیت‌های تنش‌زا و آموزش تکنیک وقفه آگاهانه.",
      homework: "",
    },
  },
];
