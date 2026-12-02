import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth";
import { ensureDailyLog, getDailyLogDTO } from "@/lib/daily-log";
import { isValidDateStr } from "@/lib/date";
import { analyzeDailyNutritionWithGemini } from "@/lib/gemini-nutrition";
import { getUserSupplements } from "@/lib/supplements";

const feedbackRequestSchema = z.object({
  date: z.string(),
});

export async function POST(request: Request) {
  try {
    const userId = await getCurrentUserId();
    const body = await request.json().catch(() => null);
    const parsed = feedbackRequestSchema.safeParse(body);
    if (!parsed.success || !isValidDateStr(parsed.data.date)) {
      return NextResponse.json(
        { error: "请提供有效的日期参数 (YYYY-MM-DD)" },
        { status: 400 }
      );
    }

    const { date } = parsed.data;
    await ensureDailyLog(date, userId);
    const [currentDaily, allSupplements] = await Promise.all([
      getDailyLogDTO(date, userId),
      getUserSupplements(userId),
    ]);

    if (currentDaily.meals.length === 0) {
      return NextResponse.json(
        { error: "今天还没有饮食记录，先记录吃了什么再生成营养反馈吧" },
        { status: 400 }
      );
    }

    const activeSupplements = allSupplements.filter((s) => s.enabled);
    const review = await analyzeDailyNutritionWithGemini(
      currentDaily,
      activeSupplements
    );

    await prisma.dailyLog.update({
      where: { userId_date: { userId, date } },
      data: {
        nutritionReviewJson: JSON.stringify(review),
        nutritionReviewAt: new Date(),
      },
    });

    const daily = await getDailyLogDTO(date, userId);
    return NextResponse.json({ daily, review });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "生成今日营养反馈失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
