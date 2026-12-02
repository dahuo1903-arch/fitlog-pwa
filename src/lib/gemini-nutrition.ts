import { GoogleGenAI } from "@google/genai";
import { getGeminiModel } from "@/lib/gemini-diet";
import type {
  DailyLogDTO,
  NutritionReviewDTO,
  SupplementItemDTO,
} from "@/types/fitness";

const FALLBACK_GEMINI_MODEL = "gemini-3.5-flash-lite";

const NUTRITION_REVIEW_SCHEMA = {
  type: "object",
  properties: {
    headline: {
      type: "string",
      description:
        "简短中文概括标签（10-18字），例如：蛋白充足 · 重点补 Omega-3、钙与维生素C",
    },
    summary: {
      type: "string",
      description:
        "1-2 句结合今日全天餐食、脂肪/碳蛋比例和训练恢复情况的简洁总体反馈",
    },
    highlights: {
      type: "array",
      items: { type: "string" },
      description: "今日饮食已经做得比较好的 1-2 个亮点（每条简短一句话）",
    },
    missingNutrients: {
      type: "array",
      description:
        "最可能缺乏或偏低的 3-5 项关键营养素/微量元素（重点关注矿物质如镁/钙/锌/钾/铁、维生素如D/C/B族/叶酸/E、功能营养如Omega-3/膳食纤维等）",
      items: {
        type: "object",
        properties: {
          nutrient: {
            type: "string",
            description:
              "元素或营养素中文名称（可附常见符号/英文简称），如：Omega-3 脂肪酸（EPA/DHA）、钙（Ca）、镁（Mg）、维生素 C",
          },
          priority: {
            type: "string",
            enum: ["high", "medium", "tip"],
            description:
              "缺口优先级：high=今日明显偏低建议重点补，medium=略显不足建议兼顾，tip=可进一步优化",
          },
          whyLacking: {
            type: "string",
            description:
              "结合用户今天实际吃的食物，用 1 句大白话说明为什么可能缺这项营养素",
          },
          functionRole: {
            type: "string",
            description:
              "通俗科普该营养素在人体中的核心作用（1-2 句，贴近健身恢复、神经睡眠、代谢、抗炎、免疫、骨骼等实际体验）",
          },
          foodSources: {
            type: "array",
            items: { type: "string" },
            description:
              "2-4 个日常超市容易买到的具体食物来源与参考份量，如：三文鱼 100g、无糖希腊酸奶 200g、菠菜 200g、南瓜籽 20g",
          },
        },
        required: [
          "nutrient",
          "priority",
          "whyLacking",
          "functionRole",
          "foodSources",
        ],
      },
    },
    nextMealTip: {
      type: "string",
      description:
        "一句具体、低门槛的下一餐或明天实操微调建议（直接说换什么/加什么）",
    },
  },
  required: [
    "headline",
    "summary",
    "highlights",
    "missingNutrients",
    "nextMealTip",
  ],
} as const;

const SYSTEM_INSTRUCTION = `你是一位严谨、温和、擅长科普的运动营养师，服务于健身记录 App FitLog。
你的任务是根据用户当天实际摄入的全部食物，以及用户正在每日服用的常驻补剂清单（如有），综合分析除了碳水/蛋白质/脂肪之外，身体还可能缺乏哪些关键微量元素与功能性营养（如镁、钙、钾、锌、铁、硒、维生素D/K2/C/B族/A/E、Omega-3 脂肪酸、膳食纤维、益生元/电解质等），并做通俗易懂的营养知识科普。

要求：
1. 必须严格结合用户当天实际吃的食材与「已启用常驻补剂」合并计算来判断，不要泛泛套模板：
   - 若用户已通过常驻补剂补足了某项营养（例如每日吃足量维生素 D3），不要机械重复将其列为缺乏项，而是把重点放到“食物+补剂都尚未覆盖”的真正盲区（例如维生素 K2、钾、维生素 E、膳食纤维多样性、铁、B族、或大重量训练相关的电解质/恢复营养等）；
   - 但如果用户吃的补剂**有效含量依然明显偏低或吸收形态较弱**（例如低浓度鱼油 EPA+DHA 偏低、氧化镁吸收率低、单粒钙离每日 800-1000mg 仍有明显缺口），可以精准指出“即使算上现有补剂，有效摄入/吸收仍偏低”，并说明如何靠食物或调整来补齐；
   - 若补剂存在高剂量叠加（如高剂量 D3 叠加复合片里的 D3）需要搭配协同营养（如 K2）或注意服用时机，可在 summary 或 nextMealTip 中温和提醒。
2. missingNutrients 控制在 3-5 项最有价值的缺口，按重要性从高到低排列（priority: high -> medium -> tip）。
3. functionRole 必须用清晰、生动、接地气的中文做营养科普，让普通人看完立刻明白“身体缺了它会怎样、补足了对训练/睡眠/精力有什么帮助”。
4. foodSources 给出 2-4 个具体、常见、带大致份量的食物来源（健身人士友好，避免生僻昂贵食材）。
5. 语气客观克制、不制造焦虑、不替代医学诊断，全部使用简体中文，严格输出符合 JSON Schema 的纯 JSON。`;

function isRetryableGeminiError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("overloaded") ||
    msg.includes("RESOURCE_EXHAUSTED")
  );
}

function buildDailyContextPrompt(
  daily: DailyLogDTO,
  activeSupplements: SupplementItemDTO[]
): string {
  const mealTypeMap: Record<string, string> = {
    breakfast: "早餐",
    lunch: "午餐",
    dinner: "晚餐",
    snack: "加餐",
    meal: "正餐",
  };

  const mealLines = daily.meals.map((m, idx) => {
    const label = mealTypeMap[m.mealType] ?? "正餐";
    return `${idx + 1}. [${label}] ${m.name}（原始描述：${m.rawInput}；估算 ${m.calories} kcal，蛋白 ${m.protein}g，碳水 ${m.carbs}g，脂肪 ${m.fat}g）`;
  });

  const contextParts: string[] = [
    `日期：${daily.date}`,
    `全天营养汇总：总热量 ${daily.totals.calories} kcal｜蛋白质 ${daily.totals.protein}g｜碳水 ${daily.totals.carbs}g｜脂肪 ${daily.totals.fat}g`,
  ];

  const weight = daily.weightKg ?? daily.latestWeightKg;
  if (weight !== null) {
    contextParts.push(`参考体重：${weight} kg`);
  }
  if (daily.totalBurnKcal !== null) {
    contextParts.push(`穿戴设备当日消耗：${daily.totalBurnKcal} kcal`);
  }
  if (daily.totalVolume !== null && daily.totalVolume > 0) {
    contextParts.push(`当日力量训练总容量：${daily.totalVolume} kg`);
  }
  if (daily.sleepMinutes !== null) {
    const h = Math.floor(daily.sleepMinutes / 60);
    const m = daily.sleepMinutes % 60;
    contextParts.push(
      `当日睡眠：${h}小时${m}分钟${
        daily.recoveryScore !== null ? `（WHOOP 恢复度 ${Math.round(daily.recoveryScore)}%）` : ""
      }`
    );
  }

  const supplementSection =
    activeSupplements.length > 0
      ? `\n\n用户每日固定服用的常驻补剂（请计入今日总营养评估，避免重复报已补足项；若有效剂量/吸收形态偏弱或存在协同需求如 D3 配 K2 请具体指出）：\n${activeSupplements
          .map(
            (s, idx) =>
              `${idx + 1}. ${s.name}｜剂量/成分：${s.dosage}${
                s.timing ? `｜服用时机：${s.timing}` : ""
              }`
          )
          .join("\n")}`
      : "\n\n用户当前未配置任何常驻补剂。";

  return `${contextParts.join("\n")}\n\n今日全部饮食明细：\n${mealLines.join("\n")}${supplementSection}\n\n请综合以上真实饮食、常驻补剂与身体状态，分析今日仍可能缺乏的关键微量元素/营养素、解释对应身体功能并给出具体食物来源。`;
}

export async function analyzeDailyNutritionWithGemini(
  daily: DailyLogDTO,
  activeSupplements: SupplementItemDTO[] = []
): Promise<NutritionReviewDTO> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("尚未配置 GEMINI_API_KEY，无法生成今日营养反馈");
  }

  if (daily.meals.length === 0) {
    throw new Error("今天还没有饮食记录，先记录吃了什么再生成营养反馈吧");
  }

  const ai = new GoogleGenAI({ apiKey });
  const primaryModel = getGeminiModel();
  const modelsToTry =
    primaryModel === FALLBACK_GEMINI_MODEL
      ? [primaryModel]
      : [primaryModel, FALLBACK_GEMINI_MODEL];

  const prompt = buildDailyContextPrompt(daily, activeSupplements);

  let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null =
    null;
  let lastError: unknown = null;

  for (let i = 0; i < modelsToTry.length; i += 1) {
    const model = modelsToTry[i];
    try {
      interaction = await ai.interactions.create({
        model,
        system_instruction: SYSTEM_INSTRUCTION,
        input: prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: NUTRITION_REVIEW_SCHEMA as Record<string, unknown>,
        },
        generation_config: {
          temperature: 0.3,
        },
        store: false,
      });
      break;
    } catch (err) {
      lastError = err;
      if (i < modelsToTry.length - 1 && isRetryableGeminiError(err)) {
        continue;
      }
      throw err;
    }
  }

  if (!interaction) {
    throw lastError instanceof Error
      ? lastError
      : new Error("Gemini 营养分析服务暂时不可用，请稍后重试");
  }

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("Gemini 未返回有效的营养分析内容，请重试");
  }

  let parsed: Partial<NutritionReviewDTO>;
  try {
    parsed = JSON.parse(rawText) as Partial<NutritionReviewDTO>;
  } catch {
    throw new Error("营养反馈结果解析失败，请点击重试");
  }

  const missingNutrients = (parsed.missingNutrients ?? [])
    .filter((item) => item && typeof item.nutrient === "string" && item.nutrient.trim())
    .slice(0, 6)
    .map((item) => ({
      nutrient: item.nutrient.trim(),
      priority:
        item.priority === "high" ||
        item.priority === "medium" ||
        item.priority === "tip"
          ? item.priority
          : "medium",
      whyLacking: String(item.whyLacking || "").trim(),
      functionRole: String(item.functionRole || "").trim(),
      foodSources: Array.isArray(item.foodSources)
        ? item.foodSources
            .map((s) => String(s).trim())
            .filter(Boolean)
            .slice(0, 5)
        : [],
    }));

  if (missingNutrients.length === 0) {
    throw new Error("未生成有效的营养缺口清单，请重试");
  }

  return {
    headline: String(parsed.headline || "今日营养元素体检").trim(),
    summary: String(parsed.summary || "").trim(),
    highlights: Array.isArray(parsed.highlights)
      ? parsed.highlights
          .map((h) => String(h).trim())
          .filter(Boolean)
          .slice(0, 3)
      : [],
    missingNutrients,
    nextMealTip: String(parsed.nextMealTip || "").trim(),
    consideredSupplements: activeSupplements.map((s) => s.name),
  };
}
