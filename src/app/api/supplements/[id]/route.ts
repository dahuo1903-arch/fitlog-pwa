import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth";
import { getUserSupplements } from "@/lib/supplements";

const updateSupplementSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "补剂名称不能为空")
    .max(60, "补剂名称不能超过 60 字")
    .optional(),
  dosage: z
    .string()
    .trim()
    .min(1, "剂量说明不能为空")
    .max(100, "剂量说明不能超过 100 字")
    .optional(),
  timing: z
    .string()
    .trim()
    .max(40, "服用时机不能超过 40 字")
    .optional()
    .nullable(),
  enabled: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getCurrentUserId();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateSupplementSchema.safeParse(body);
    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message || "更新补剂参数不正确";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const existing = await prisma.userSupplement.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "未找到该补剂记录" }, { status: 404 });
    }

    const data: {
      name?: string;
      dosage?: string;
      timing?: string | null;
      enabled?: boolean;
    } = {};

    if (parsed.data.name !== undefined) data.name = parsed.data.name;
    if (parsed.data.dosage !== undefined) data.dosage = parsed.data.dosage;
    if (parsed.data.timing !== undefined) {
      data.timing = parsed.data.timing ? parsed.data.timing.trim() || null : null;
    }
    if (parsed.data.enabled !== undefined) data.enabled = parsed.data.enabled;

    await prisma.userSupplement.update({
      where: { id: existing.id },
      data,
    });

    const supplements = await getUserSupplements(userId);
    return NextResponse.json({ supplements });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "更新常驻补剂失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getCurrentUserId();
    const { id } = await context.params;

    const existing = await prisma.userSupplement.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "未找到该补剂记录" }, { status: 404 });
    }

    await prisma.userSupplement.delete({
      where: { id: existing.id },
    });

    const supplements = await getUserSupplements(userId);
    return NextResponse.json({ supplements });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "删除常驻补剂失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
