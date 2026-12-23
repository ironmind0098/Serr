import { NextResponse } from "next/server";
import type { AiSuggestionResponse, AiTopicSuggestion } from "@/types/clinical";

interface DeidentifiedSessionInput {
  sessionNumber: number;
  sessionType: string;
  tags: string[];
  summary: string;
  planOrFocus: string;
  homework: string;
}

interface SuggestTopicsRequest {
  sessions: DeidentifiedSessionInput[];
}

function buildSmartFallback(
  sessions: DeidentifiedSessionInput[]
): AiSuggestionResponse {
  const sorted = [...sessions].sort((a, b) => b.sessionNumber - a.sessionNumber);
  const latest = sorted[0];
  const allTags = Array.from(new Set(sessions.flatMap((s) => s.tags)));
  const combinedText = sessions
    .map((s) => `${s.summary} ${s.planOrFocus} ${s.homework} ${s.tags.join(" ")}`)
    .join(" ");

  const topics: AiTopicSuggestion[] = [];

  if (latest?.homework?.trim()) {
    topics.push({
      title: "بررسی و پیگیری تکلیف جلسه قبل",
      rationale: `در جلسه شماره ${latest.sessionNumber} تکلیف مشخصی تعیین شده است؛ مرور موانع و دستاوردهای اجرای آن نقطه شروع ساختاریافته‌ای ایجاد می‌کند.`,
      suggestedQuestion:
        "در طول هفته گذشته اجرای تمرین توافق‌شده چطور پیش رفت و در کدام بخش بیشتر احساس راحتی یا دشواری داشتید؟",
      priority: "high",
    });
  }

  if (combinedText.includes("خواب") || combinedText.includes("اضطراب")) {
    topics.push({
      title: "پایش نشانه‌های اضطراب و کیفیت خواب",
      rationale:
        "در یادداشت‌های اخیر الگوهای مرتبط با اضطراب و بهداشت خواب برجسته بوده‌اند و ارزیابی روند تغییر آن‌ها برای تنظیم برنامه درمان مفید است.",
      suggestedQuestion:
        "اگر بخواهید شدت تنش و کیفیت خواب این هفته را نسبت به جلسه قبل مقایسه کنید، چه تفاوتی مشاهده کرده‌اید؟",
      priority: "high",
    });
  }

  if (
    combinedText.includes("مرزبندی") ||
    combinedText.includes("جرات") ||
    combinedText.includes("خشم") ||
    combinedText.includes("تعارض")
  ) {
    topics.push({
      title: "تمرین مهارت‌های ارتباطی و تنظیم هیجان در موقعیت‌های چالش‌برانگیز",
      rationale:
        "برنامه درمان اخیر بر مرزبندی سالم یا ایجاد فاصله میان محرک و واکنش هیجانی تأکید دارد.",
      suggestedQuestion:
        "آیا در روزهای اخیر موقعیتی پیش آمد که بخواهید مرز مشخصی بگذارید یا پیش از واکنش مکث کنید؟ چه احساسی در آن لحظه تجربه کردید؟",
      priority: "medium",
    });
  }

  if (combinedText.includes("خلق") || combinedText.includes("پیاده‌روی")) {
    topics.push({
      title: "ارزیابی ثبات خلق و برنامه پیشگیری از عود",
      rationale:
        "با توجه به گزارش بهبود نسبی در فعال‌سازی رفتاری، بررسی عوامل محافظت‌کننده و نشانه‌های هشدار اولیه اهمیت دارد.",
      suggestedQuestion:
        "کدام بخش از روتین روزانه بیشترین کمک را به حفظ انرژی و تعادل خلق شما در این مدت کرده است؟",
      priority: "medium",
    });
  }

  if (topics.length < 3) {
    topics.push({
      title:
        allTags.length > 0
          ? `ادامه کار روی محور «${allTags[0]}»`
          : "بازنگری اهداف درمانی و اولویت امروز مراجع",
      rationale:
        "هم‌راستاسازی دستور جلسه امروز با هدف اصلی درمان به حفظ انسجام جلسات کمک می‌کند.",
      suggestedQuestion:
        "امروز کدام موضوع برای شما اولویت بالاتری دارد که احساس می‌کنید اگر در پایان جلسه به آن پرداخته باشیم، جلسه مفیدی بوده است؟",
      priority: "low",
    });
  }

  return {
    mode: "demo-heuristic",
    topics: topics.slice(0, 4),
    homeworkFollowUp:
      latest?.homework?.trim() ||
      "برای جلسه قبل تکلیف ثبت‌شده‌ای وجود ندارد؛ می‌توان در پایان جلسه امروز یک اقدام کوچک و قابل اندازه‌گیری تعریف کرد.",
    privacyNote:
      "هیچ نام، شماره تماس، تاریخ تولد یا کد مراجعی ارسال نشده است. (حالت تحلیل هوشمند داخلی دمو فعال است؛ با تنظیم OPENAI_API_KEY یا GEMINI_API_KEY به مدل زنده متصل می‌شود.)",
  };
}

function buildPrompt(sessions: DeidentifiedSessionInput[]): string {
  const serialized = sessions
    .slice(0, 5)
    .map(
      (s) =>
        `جلسه ${s.sessionNumber} (${s.sessionType}):\nبرچسب‌ها: ${s.tags.join("، ") || "ندارد"}\nخلاصه: ${s.summary}\nبرنامه/تمرکز: ${s.planOrFocus}\nتکلیف: ${s.homework}`
    )
    .join("\n---\n");

  return `تو یک دستیار تخصصی بالینی برای رواندرمانگر هستی. داده‌های زیر کاملاً ناشناس‌سازی شده‌اند و صرفاً خلاصه جلسات قبلی یک مراجع هستند.
بر اساس این خلاصه‌ها، ۳ تا ۴ موضوع پیشنهادی برای جلسه بعدی به زبان فارسی روان و حرفه‌ای پیشنهاد بده.
خروجی باید دقیقاً یک JSON معتبر با ساختار زیر باشد (بدون هیچ متن اضافه یا markdown):
{
  "topics": [
    {
      "title": "عنوان کوتاه موضوع",
      "rationale": "دلیل بالینی کوتاه (۱ تا ۲ جمله)",
      "suggestedQuestion": "یک سوال باز و همدلانه برای شروع گفتگو",
      "priority": "high" | "medium" | "low"
    }
  ],
  "homeworkFollowUp": "یک جمله کوتاه درباره پیگیری تکلیف جلسه قبل"
}

خلاصه جلسات ناشناس‌شده:
${serialized}`;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SuggestTopicsRequest;
    const sessions = Array.isArray(body?.sessions) ? body.sessions : [];

    if (sessions.length === 0) {
      return NextResponse.json(
        { error: "برای پیشنهاد موضوع، حداقل یک جلسه قبلی لازم است." },
        { status: 400 }
      );
    }

    const openAiKey = process.env.OPENAI_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const prompt = buildPrompt(sessions);

    if (openAiKey) {
      const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are a concise Persian clinical supervision assistant. Always respond with valid JSON.",
            },
            { role: "user", content: prompt },
          ],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content) as {
            topics: AiTopicSuggestion[];
            homeworkFollowUp: string;
          };
          const response: AiSuggestionResponse = {
            mode: "live-openai",
            topics: parsed.topics ?? [],
            homeworkFollowUp: parsed.homeworkFollowUp ?? "",
            privacyNote:
              "فقط خلاصه ناشناس‌شده (بدون نام، کد مراجع یا اطلاعات هویتی) به سرویس OpenAI ارسال شد.",
          };
          return NextResponse.json(response);
        }
      }
    }

    if (geminiKey) {
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.4,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const content = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (content) {
          const parsed = JSON.parse(content) as {
            topics: AiTopicSuggestion[];
            homeworkFollowUp: string;
          };
          const response: AiSuggestionResponse = {
            mode: "live-gemini",
            topics: parsed.topics ?? [],
            homeworkFollowUp: parsed.homeworkFollowUp ?? "",
            privacyNote:
              "فقط خلاصه ناشناس‌شده (بدون نام، کد مراجع یا اطلاعات هویتی) به سرویس Gemini ارسال شد.",
          };
          return NextResponse.json(response);
        }
      }
    }

    return NextResponse.json(buildSmartFallback(sessions));
  } catch (error) {
    console.error("suggest-topics error:", error);
    return NextResponse.json(
      { error: "خطا در تولید پیشنهاد موضوع جلسه." },
      { status: 500 }
    );
  }
}
