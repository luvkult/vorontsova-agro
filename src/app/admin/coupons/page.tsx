import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-guard";
import { CouponsAdmin } from "./coupons-admin";

export const metadata = { title: "Админ · Купоны" };

export default async function AdminCouponsPage() {
  await requireAdmin();
  const coupons = await db.coupon.findMany({ orderBy: { code: "asc" } });
  return (
    <CouponsAdmin
      coupons={coupons.map((c) => ({
        id: c.id,
        code: c.code,
        type: c.type,
        value: c.value,
        minOrderTotal: c.minOrderTotal,
        maxDiscount: c.maxDiscount,
        usageLimit: c.usageLimit,
        usageCount: c.usageCount,
        perUserLimit: c.perUserLimit,
        validFrom: c.validFrom?.toISOString().slice(0, 10) ?? null,
        validTo: c.validTo?.toISOString().slice(0, 10) ?? null,
        description: c.description,
        isActive: c.isActive,
      }))}
    />
  );
}
