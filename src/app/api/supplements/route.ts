import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth";
import { getUserSupplements } from "@/lib/supplements";

const createSupplementSchema = z.object({
  name: z.string().trim().min(1, "请填写补剂名称").max(60, "补剂名称不能超过 60 字"),
  dosage: z
    .string()
    .trim()
    .min(1, "请填写剂量或有效成分")
    .max(100, "剂量说明不能超过 100 字"),
  timing: z
    .string()
    .trim()
    .max(40, "服用时机不能超过 40 字")
    .optional()
    .nullable(),
  enabled: z.boolean().optional(),
});

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    const supplements = await getUserSupplements(userId);
    return NextResponse.json({ supplements });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "读取常驻补剂清单失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const userId = await getCurrentUserId();
    const body = await request.json().catch(() => null);
    const parsed = createSupplementSchema.safeParse(body);
    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message || "补剂参数格式不正确";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const existingCount = await prisma.userSupplement.count({
      where: { userId },
    });
    if (existingCount >= 30) {
      return NextResponse.json(
        { error: "常驻补剂最多支持添加 30 项" },
        { status: 400 }
      );
    }

    const { name, dosage, timing, enabled } = parsed.data;
    const created = await prisma.userSupplement.create({
      data: {
        userId,
        name,
        dosage,
        timing: timing?.trim() || null,
        enabled: enabled ?? true,
      },
    });

    const supplements = await getUserSupplements(userId);
    return NextResponse.json({
      supplement: {
        id: created.id,
        name: created.name,
        dosage: created.dosage,
        timing: created.timing,
        enabled: created.enabled,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
      supplements,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "添加常驻补剂失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
