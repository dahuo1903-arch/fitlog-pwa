import { prisma } from "@/lib/prisma";
import { DEFAULT_USER_ID } from "@/lib/daily-log";
import type { SupplementItemDTO } from "@/types/fitness";

export async function getUserSupplements(
  userId = DEFAULT_USER_ID
): Promise<SupplementItemDTO[]> {
  const rows = await prisma.userSupplement.findMany({
    where: { userId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    dosage: row.dosage,
    timing: row.timing,
    enabled: row.enabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}
