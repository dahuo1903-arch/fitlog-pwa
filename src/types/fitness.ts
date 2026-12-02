export interface PlanExerciseItem {
  id: string;
  name: string;
  target: string; // e.g. "4组 × 10次 · 60kg" 或 "4×12"
  done: boolean;
}

export interface XunjiSetDetail {
  weight: number;
  reps: number;
  unit: string;
  selfWeight?: boolean;
  durationLabel?: string;
  done: boolean;
}

export interface XunjiMovementSummary {
  name: string;
  sets: number;
  doneSets: number;
  maxWeight: number;
  volume: number;
  unit: string;
  setGroups?: string[];
  setDetails?: XunjiSetDetail[];
}

export interface XunjiWorkoutSummary {
  localId: string;
  title: string;
  durationMinutes: number | null;
  totalVolume: number;
  movements: XunjiMovementSummary[];
}

export interface MealItemDTO {
  id: string;
  date: string;
  mealType: string;
  rawInput: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  source: string;
  createdAt: string;
}

export interface NutritionGapItem {
  nutrient: string; // 如 "Omega-3 脂肪酸（EPA/DHA）"、"镁（Mg）"
  priority: "high" | "medium" | "tip";
  whyLacking: string; // 结合今日食谱说明为何可能摄入不足
  functionRole: string; // 该营养素在身体中的核心功能科普
  foodSources: string[]; // 具体日常食物来源与参考份量
}

export interface NutritionReviewDTO {
  headline: string; // 简短状态标签，如 "高蛋白达标 · 建议补 Omega-3 与钙镁"
  summary: string; // 1-2 句结合今日全天饮食的整体点评
  highlights: string[]; // 今日饮食做得好的亮点（1-3 条）
  missingNutrients: NutritionGapItem[]; // 可能缺乏的营养素/微量元素与科普（3-5 项）
  nextMealTip: string; // 下一餐或明天的具体微调建议
  consideredSupplements?: string[]; // 本次分析已计入的常驻补剂名称列表
}

export interface SupplementItemDTO {
  id: string;
  name: string;
  dosage: string;
  timing: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DailyLogDTO {
  date: string;
  weightKg: number | null;
  weightSource: string | null;
  latestWeightKg: number | null;
  latestWeightDate: string | null;

  sleepMinutes: number | null;
  sleepStart: string | null;
  sleepEnd: string | null;
  sleepPerformance: number | null;
  sleepSource: string | null;

  totalBurnKcal: number | null;
  restingCalories: number | null;
  activeCalories: number | null;
  recoveryScore: number | null;
  strainScore: number | null;
  hrvMs: number | null;
  restingHr: number | null;
  wearableSource: string | null;
  wearableSyncedAt: string | null;

  planTitle: string | null;
  planItems: PlanExerciseItem[];
  planSource: string | null;
  workouts: XunjiWorkoutSummary[];
  totalVolume: number | null;
  workoutSyncedAt: string | null;

  notes: string | null;
  nutritionReview: NutritionReviewDTO | null;
  nutritionReviewAt: string | null;
  meals: MealItemDTO[];
  totals: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  };
}

export interface CalendarDayMarker {
  date: string;
  hasMeals: boolean;
  hasWorkoutOrPlan: boolean;
  hasWeight: boolean;
  hasSleep: boolean;
  calories: number;
}

export interface IntegrationStatusDTO {
  geminiConfigured: boolean;
  geminiModel: string;
  xunjiConfigured: boolean;
  xunjiCustomKeySet: boolean;
  whoopConfigured: boolean;
  whoopConnected: boolean;
  whoopLastSyncedAt: string | null;
  appleWatchWebhookProtected: boolean;
  appleWatchLastSyncedAt: string | null;
  lanUrls: string[];
  mdnsUrl: string | null;
  spaceLabel: string;
  spaceSyncPath: string;
}
