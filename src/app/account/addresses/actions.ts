"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";

// Cap address-book size: helps with carding/fraud patterns where attackers
// stuff thousands of test shipping addresses through one account.
const MAX_ADDRESSES_PER_USER = 10;

export type AddressActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
};

const addressSchema = z.object({
  id: z.string().optional(),
  fullName: z.string().trim().min(2, "Минимум 2 символа").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s\-()]{7,20}$/, "Некорректный номер телефона"),
  cityName: z.string().trim().min(2, "Введите город"),
  region: z.string().trim().optional().transform((v) => v || null),
  postalCode: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^\d{6}$/.test(v), {
      message: "Индекс — 6 цифр",
    }),
  street: z.string().trim().min(2, "Введите улицу"),
  house: z.string().trim().optional().transform((v) => v || null),
  apartment: z.string().trim().optional().transform((v) => v || null),
  comment: z.string().trim().max(500).optional().transform((v) => v || null),
  isDefault: z.string().optional().transform((v) => v === "on"),
});

export async function saveAddressAction(
  _prev: AddressActionState,
  formData: FormData
): Promise<AddressActionState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const parsed = addressSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Проверьте поля",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0], i.message])
      ),
    };
  }
  const data = parsed.data;

  // If marking as default, clear other defaults first.
  if (data.isDefault) {
    await db.address.updateMany({
      where: { userId: session.user.id, isDefault: true },
      data: { isDefault: false },
    });
  }

  if (data.id) {
    const existing = await db.address.findUnique({ where: { id: data.id } });
    if (!existing || existing.userId !== session.user.id) {
      return { error: "Адрес не найден" };
    }
    await db.address.update({
      where: { id: data.id },
      data: {
        fullName: data.fullName,
        phone: data.phone,
        cityName: data.cityName,
        region: data.region,
        postalCode: data.postalCode,
        street: data.street,
        house: data.house,
        apartment: data.apartment,
        comment: data.comment,
        isDefault: data.isDefault,
      },
    });
  } else {
    const count = await db.address.count({
      where: { userId: session.user.id },
    });
    if (count >= MAX_ADDRESSES_PER_USER) {
      return {
        error: `Максимум ${MAX_ADDRESSES_PER_USER} адресов в адресной книге. Удалите неиспользуемые.`,
      };
    }
    await db.address.create({
      data: {
        userId: session.user.id,
        fullName: data.fullName,
        phone: data.phone,
        countryCode: "RU",
        cityName: data.cityName,
        region: data.region,
        postalCode: data.postalCode,
        street: data.street,
        house: data.house,
        apartment: data.apartment,
        comment: data.comment,
        isDefault: data.isDefault,
      },
    });
  }

  revalidatePath("/account/addresses");
  return { ok: true };
}

export async function deleteAddressAction(addressId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };
  const existing = await db.address.findUnique({ where: { id: addressId } });
  if (!existing || existing.userId !== session.user.id) {
    return { error: "Адрес не найден" };
  }
  await db.address.delete({ where: { id: addressId } });
  revalidatePath("/account/addresses");
  return { ok: true };
}

export async function setDefaultAddressAction(addressId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };
  const existing = await db.address.findUnique({ where: { id: addressId } });
  if (!existing || existing.userId !== session.user.id) {
    return { error: "Адрес не найден" };
  }
  await db.address.updateMany({
    where: { userId: session.user.id, isDefault: true },
    data: { isDefault: false },
  });
  await db.address.update({
    where: { id: addressId },
    data: { isDefault: true },
  });
  revalidatePath("/account/addresses");
  return { ok: true };
}
