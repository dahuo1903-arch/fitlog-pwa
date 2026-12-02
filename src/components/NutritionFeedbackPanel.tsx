"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Leaf,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { DailyLogDTO, NutritionGapItem } from "@/types/fitness";

interface NutritionFeedbackPanelProps {
  daily: DailyLogDTO;
  geminiConfigured: boolean;
  onDailyUpdated: (daily: DailyLogDTO) => void;
  onNotice: (text: string, isError?: boolean) => void;
}

const PRIORITY_BADGE: Record<
  NutritionGapItem["priority"],
  { label: string; className: string }
> = {
  high: {
    label: "重点补充",
    className: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  },
  medium: {
    label: "建议补充",
    className: "border-sky-500/35 bg-sky-500/15 text-sky-300",
  },
  tip: {
    label: "进阶优化",
    className: "border-zinc-700 bg-zinc-800/90 text-zinc-300",
  },
};

export function NutritionFeedbackPanel({
  daily,
  geminiConfigured,
  onDailyUpdated,
  onNotice,
}: NutritionFeedbackPanelProps) {
  const [analyzing, setAnalyzing] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const review = daily.nutritionReview;

  // 若用户在生成反馈之后又新增了饮食，提示可重新分析
  const isStale = useMemo(() => {
    if (!daily.nutritionReviewAt || daily.meals.length === 0) return false;
    const reviewMs = new Date(daily.nutritionReviewAt).getTime();
    return daily.meals.some((m) => new Date(m.createdAt).getTime() > reviewMs);
  }, [daily.meals, daily.nutritionReviewAt]);

  if (daily.meals.length === 0 && !review) {
    return null;
  }

  const handleAnalyze = async () => {
    if (analyzing) return;
    if (!geminiConfigured) {
      onNotice("尚未配置 GEMINI_API_KEY，暂无法生成 AI 营养反馈", true);
      return;
    }
    if (daily.meals.length === 0) {
      onNotice("今天还没有饮食记录，先记下吃了什么再分析吧", true);
      return;
    }

    setAnalyzing(true);
    try {
      const res = await fetch("/api/diet/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: daily.date }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "生成今日营养反馈失败");
      }
      onDailyUpdated(data.daily);
      setExpanded(true);
      onNotice("已生成今日微量元素与营养科普反馈");
    } catch (err) {
      onNotice(
        err instanceof Error ? err.message : "生成营养反馈失败，请重试",
        true
      );
    } finally {
      setAnalyzing(false);
    }
  };

  if (!review) {
    return (
      <div className="mt-3.5 border-t border-zinc-800/80 pt-3">
        <button
          type="button"
          onClick={handleAnalyze}
          disabled={analyzing || !geminiConfigured}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/25 px-3.5 py-2.5 text-left transition hover:border-emerald-500/45 hover:bg-emerald-950/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>今日营养反馈与元素科普</span>
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {analyzing
                ? "正在结合今日食谱分析微量元素缺口与作用..."
                : "分析还缺哪些维生素/矿物质、身体作用及补充食物"}
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300">
            {analyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <span>分析</span>
            )}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3.5 border-t border-zinc-800/80 pt-3">
      <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/65 p-3">
        {/* 标题与折叠/刷新控制栏 */}
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex min-w-0 flex-1 items-start gap-2 text-left"
          >
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-zinc-100">
                  营养缺口与科普
                </span>
                {isStale && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                    饮食有更新
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-emerald-300/90">
                {review.headline}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={analyzing || daily.meals.length === 0}
              title="重新分析今日营养反馈"
              aria-label="重新分析今日营养反馈"
              className="flex h-7 items-center gap-1 rounded-lg bg-zinc-900 px-2 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
            >
              {analyzing ? (
                <Loader2 className="h-3 w-3 animate-spin text-emerald-400" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              <span>{analyzing ? "分析中" : isStale ? "更新" : "重测"}</span>
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? "收起营养反馈" : "展开营养反馈"}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-2.5 space-y-2.5">
            {/* 总体反馈 */}
            {review.summary && (
              <p className="text-xs leading-relaxed text-zinc-300">
                {review.summary}
              </p>
            )}

            {/* 今日亮点 */}
            {review.highlights.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {review.highlights.map((hl, idx) => (
                  <span
                    key={`hl-${idx}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/20 bg-emerald-950/35 px-2 py-1 text-[11px] text-emerald-200/90"
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                    <span>{hl}</span>
                  </span>
                ))}
              </div>
            )}

            {/* 缺乏的元素与科普卡片列表 */}
            <div className="space-y-2">
              {review.missingNutrients.map((gap, idx) => {
                const badge =
                  PRIORITY_BADGE[gap.priority] ?? PRIORITY_BADGE.medium;
                return (
                  <div
                    key={`${gap.nutrient}-${idx}`}
                    className="rounded-xl border border-zinc-800/80 bg-zinc-900/75 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">
                        {gap.nutrient}
                      </span>
                      <span
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {gap.whyLacking && (
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                        {gap.whyLacking}
                      </p>
                    )}

                    {/* 对应功能科普 */}
                    {gap.functionRole && (
                      <div className="mt-2 rounded-lg bg-zinc-950/75 px-2.5 py-2">
                        <div className="flex items-center gap-1 text-[10px] font-medium text-sky-300">
                          <BookOpen className="h-3 w-3 shrink-0" />
                          <span>身体功能科普</span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-300">
                          {gap.functionRole}
                        </p>
                      </div>
                    )}

                    {/* 食物来源 */}
                    {gap.foodSources.length > 0 && (
                      <div className="mt-2">
                        <div className="mb-1 flex items-center gap-1 text-[10px] font-medium text-emerald-300/90">
                          <Leaf className="h-3 w-3 shrink-0" />
                          <span>从哪里获取</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {gap.foodSources.map((src, sIdx) => (
                            <span
                              key={`${gap.nutrient}-src-${sIdx}`}
                              className="rounded-md bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-200 ring-1 ring-zinc-800"
                            >
                              {src}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 下一餐/明日微调建议 */}
            {review.nextMealTip && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/25 px-3 py-2 text-[11px] leading-relaxed text-emerald-100/90">
                <span className="font-medium text-emerald-300">
                  下一餐建议：
                </span>
                {review.nextMealTip}
              </div>
            )}

            <p className="text-[10px] text-zinc-500">
              基于当日食物成分表估算，仅供健康饮食科普参考。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
