"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Leaf,
  Loader2,
  Pill,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  DailyLogDTO,
  NutritionGapItem,
  SupplementItemDTO,
} from "@/types/fitness";

interface NutritionFeedbackPanelProps {
  daily: DailyLogDTO;
  geminiConfigured: boolean;
  supplements: SupplementItemDTO[];
  onSupplementsChange: (supplements: SupplementItemDTO[]) => void;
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

const QUICK_SUPP_PRESETS = [
  {
    label: "高纯鱼油",
    name: "Omega-3 高纯度鱼油",
    dosage: "有效 EPA+DHA 1000mg（rTG形态）",
    timing: "随餐",
  },
  {
    label: "维D3+K2",
    name: "维生素 D3 + K2",
    dosage: "D3 2000 IU + K2(MK-7) 90µg",
    timing: "随早/午餐",
  },
  {
    label: "甘氨酸镁",
    name: "甘氨酸镁",
    dosage: "元素镁 200-300mg",
    timing: "睡前",
  },
  {
    label: "一水肌酸",
    name: "一水肌酸",
    dosage: "5g",
    timing: "每日任意时间",
  },
  {
    label: "钙镁锌",
    name: "钙镁锌复合片",
    dosage: "钙 333mg + 镁 133mg + 锌 8.3mg",
    timing: "随晚餐",
  },
];

export function NutritionFeedbackPanel({
  daily,
  geminiConfigured,
  supplements,
  onSupplementsChange,
  onDailyUpdated,
  onNotice,
}: NutritionFeedbackPanelProps) {
  const [analyzing, setAnalyzing] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [supplementsOpen, setSupplementsOpen] = useState(false);

  const [suppName, setSuppName] = useState("");
  const [suppDosage, setSuppDosage] = useState("");
  const [suppTiming, setSuppTiming] = useState("");
  const [savingSupp, setSavingSupp] = useState(false);
  const [busySuppId, setBusySuppId] = useState<string | null>(null);

  const review = daily.nutritionReview;
  const activeSupplements = useMemo(
    () => supplements.filter((s) => s.enabled),
    [supplements]
  );

  // 若生成反馈之后新增了饮食，或调整了常驻补剂清单，提示可重新分析
  const staleReason = useMemo<"meals" | "supplements" | null>(() => {
    if (!daily.nutritionReviewAt || !review) return null;
    const reviewMs = new Date(daily.nutritionReviewAt).getTime();

    if (daily.meals.some((m) => new Date(m.createdAt).getTime() > reviewMs)) {
      return "meals";
    }

    if (supplements.some((s) => new Date(s.updatedAt).getTime() > reviewMs)) {
      return "supplements";
    }

    const prevNames = [...(review.consideredSupplements ?? [])].sort().join("|");
    const currNames = activeSupplements
      .map((s) => s.name)
      .sort()
      .join("|");
    if (prevNames !== currNames) {
      return "supplements";
    }

    return null;
  }, [activeSupplements, daily.meals, daily.nutritionReviewAt, review, supplements]);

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
      onNotice(
        activeSupplements.length > 0
          ? `已结合 ${activeSupplements.length} 项常驻补剂生成营养科普反馈`
          : "已生成今日微量元素与营养科普反馈"
      );
    } catch (err) {
      onNotice(
        err instanceof Error ? err.message : "生成营养反馈失败，请重试",
        true
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAddSupplement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suppName.trim() || !suppDosage.trim() || savingSupp) return;

    setSavingSupp(true);
    try {
      const res = await fetch("/api/supplements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: suppName.trim(),
          dosage: suppDosage.trim(),
          timing: suppTiming.trim() || null,
          enabled: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "添加补剂失败");
      onSupplementsChange(data.supplements ?? []);
      setSuppName("");
      setSuppDosage("");
      setSuppTiming("");
      onNotice("已添加到常驻补剂，下次营养分析将自动计入");
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "添加补剂失败", true);
    } finally {
      setSavingSupp(false);
    }
  };

  const handleToggleSupplement = async (item: SupplementItemDTO) => {
    if (busySuppId) return;
    setBusySuppId(item.id);
    try {
      const res = await fetch(`/api/supplements/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !item.enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "更新补剂状态失败");
      onSupplementsChange(data.supplements ?? []);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "更新失败", true);
    } finally {
      setBusySuppId(null);
    }
  };

  const handleDeleteSupplement = async (id: string) => {
    if (busySuppId) return;
    setBusySuppId(id);
    try {
      const res = await fetch(`/api/supplements/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "删除补剂失败");
      onSupplementsChange(data.supplements ?? []);
      onNotice("已移除该常驻补剂");
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "删除失败", true);
    } finally {
      setBusySuppId(null);
    }
  };

  const supplementsDrawer = supplementsOpen && (
    <div className="mt-2.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
          <Pill className="h-3.5 w-3.5 text-emerald-400" />
          <span>我的常驻补剂</span>
        </div>
        <span className="text-[10px] text-zinc-500">
          启用项会自动计入营养缺口分析
        </span>
      </div>

      {/* 已配置的常驻补剂列表 */}
      {supplements.length > 0 ? (
        <ul className="mt-2 space-y-1.5">
          {supplements.map((item) => {
            const busy = busySuppId === item.id;
            return (
              <li
                key={item.id}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                  item.enabled
                    ? "border-zinc-800 bg-zinc-900/80"
                    : "border-zinc-800/50 bg-zinc-950/60 opacity-55"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleToggleSupplement(item)}
                  disabled={busy}
                  aria-label={item.enabled ? "暂停此补剂" : "启用此补剂"}
                  className="flex min-w-0 flex-1 items-start gap-2 text-left"
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                      item.enabled
                        ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                        : "border-zinc-700 bg-zinc-900 text-transparent"
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-xs font-medium ${
                          item.enabled
                            ? "text-zinc-100"
                            : "text-zinc-400 line-through"
                        }`}
                      >
                        {item.name}
                      </span>
                      {item.timing && (
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                          {item.timing}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {item.dosage}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteSupplement(item.id)}
                  disabled={busy}
                  aria-label={`删除 ${item.name}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-400 disabled:opacity-40"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-[11px] text-zinc-500">
          暂未添加常驻补剂，可点下方快捷模板或手动输入正在吃的鱼油、维 D3、镁等。
        </p>
      )}

      {/* 快捷填充标签 */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {QUICK_SUPP_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setSuppName(preset.name);
              setSuppDosage(preset.dosage);
              setSuppTiming(preset.timing);
            }}
            className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            + {preset.label}
          </button>
        ))}
      </div>

      {/* 新增常驻补剂表单 */}
      <form onSubmit={handleAddSupplement} className="mt-2.5 space-y-2">
        <div className="flex gap-2">
          <input
            type="text"
            value={suppName}
            onChange={(e) => setSuppName(e.target.value)}
            placeholder="补剂名称（如：Omega-3 鱼油）"
            className="h-10 min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
          <input
            type="text"
            value={suppTiming}
            onChange={(e) => setSuppTiming(e.target.value)}
            placeholder="时机（如：随餐）"
            className="h-10 w-24 shrink-0 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={suppDosage}
            onChange={(e) => setSuppDosage(e.target.value)}
            placeholder="剂量/有效成分（如：1500mg含375mg EPA+DHA × 2粒）"
            className="h-10 min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingSupp || !suppName.trim() || !suppDosage.trim()}
            className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-zinc-100 px-3 text-xs font-medium text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-40"
          >
            {savingSupp ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>添加</span>
          </button>
        </div>
      </form>
    </div>
  );

  // 今天还没录饭也没有旧反馈时，只保留极简一行“常驻补剂”入口
  if (daily.meals.length === 0 && !review) {
    return (
      <div className="mt-3.5 border-t border-zinc-800/80 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-500">
            录完今日饮食后可生成营养缺口与科普
          </span>
          <button
            type="button"
            onClick={() => setSupplementsOpen((v) => !v)}
            className={`flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] transition ${
              supplementsOpen
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
            }`}
          >
            <Pill className="h-3 w-3 text-emerald-400" />
            <span>
              常驻补剂
              {activeSupplements.length > 0
                ? ` (${activeSupplements.length})`
                : ""}
            </span>
          </button>
        </div>
        {supplementsDrawer}
      </div>
    );
  }

  if (!review) {
    return (
      <div className="mt-3.5 border-t border-zinc-800/80 pt-3">
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing || !geminiConfigured}
            className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/25 px-3.5 py-2.5 text-left transition hover:border-emerald-500/45 hover:bg-emerald-950/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>今日营养反馈与元素科普</span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                {analyzing
                  ? "正在结合食谱与补剂分析微量元素缺口..."
                  : activeSupplements.length > 0
                    ? `自动计入 ${activeSupplements.length} 项常驻补剂，排查真正缺口`
                    : "分析还缺哪些维生素/矿物质、身体作用及食物来源"}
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

          <button
            type="button"
            onClick={() => setSupplementsOpen((v) => !v)}
            title="管理我的常驻补剂"
            aria-label="管理我的常驻补剂"
            className={`flex min-h-[44px] shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 text-[10px] transition ${
              supplementsOpen
                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
            }`}
          >
            <Pill className="h-3.5 w-3.5 text-emerald-400" />
            <span className="mt-0.5">
              补剂
              {activeSupplements.length > 0
                ? `(${activeSupplements.length})`
                : ""}
            </span>
          </button>
        </div>
        {supplementsDrawer}
      </div>
    );
  }

  return (
    <div className="mt-3.5 border-t border-zinc-800/80 pt-3">
      <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/65 p-3">
        {/* 标题与补剂/刷新/折叠控制栏 */}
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
                {staleReason && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                    {staleReason === "supplements" ? "补剂有更新" : "饮食有更新"}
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
              onClick={() => setSupplementsOpen((v) => !v)}
              title="管理我的常驻补剂"
              aria-label="管理我的常驻补剂"
              className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] transition ${
                supplementsOpen
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              }`}
            >
              <Pill className="h-3 w-3 text-emerald-400" />
              <span>
                补剂
                {activeSupplements.length > 0
                  ? `(${activeSupplements.length})`
                  : ""}
              </span>
            </button>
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
              <span>
                {analyzing ? "分析中" : staleReason ? "更新" : "重测"}
              </span>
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

        {/* 常驻补剂内嵌管理区 */}
        {supplementsDrawer}

        {expanded && (
          <div className="mt-2.5 space-y-2.5">
            {/* 已计入补剂提示条 */}
            {review.consideredSupplements &&
              review.consideredSupplements.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-2.5 py-1.5 text-[10px] text-zinc-400">
                  <Pill className="h-3 w-3 shrink-0 text-emerald-400" />
                  <span>已计入常驻补剂：</span>
                  <span className="text-zinc-200">
                    {review.consideredSupplements.join(" · ")}
                  </span>
                </div>
              )}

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
              基于当日食物成分表与已启用常驻补剂估算，仅供健康饮食科普参考。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
