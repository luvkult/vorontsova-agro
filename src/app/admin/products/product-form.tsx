"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveProductAction, type ProductActionState } from "./actions";

const initial: ProductActionState = {};

type Option = { id: string; name: string };

type Props = {
  mode: "create" | "edit";
  defaults?: {
    id?: string;
    slug?: string;
    sku?: string;
    name?: string;
    shortDesc?: string | null;
    description?: string | null;
    categoryId?: string;
    brandId?: string | null;
    basePrice?: number;
    comparePrice?: number | null;
    isActive?: boolean;
    isFeatured?: boolean;
    isHit?: boolean;
    isNew?: boolean;
    isTechnicallyComplex?: boolean;
    warranty?: string | null;
    countryOfOrigin?: string | null;
  };
  categories: Option[];
  brands: Option[];
};

// Prices are stored & submitted in копейках (Int) — no float math, no
// rounding surprises. The help text on the inputs reminds the admin.

export function ProductForm({ mode, defaults, categories, brands }: Props) {
  const [state, action, pending] = useActionState(saveProductAction, initial);
  const router = useRouter();

  useEffect(() => {
    if (state.ok) {
      toast.success(
        mode === "create" ? "Товар создан" : "Изменения сохранены"
      );
      if (mode === "create") {
        // Bounce back to list — edit page lives at /admin/products/[id] but we
        // don't have the new id from useActionState; list refresh shows it.
        router.push("/admin/products");
      }
    } else if (state.error) {
      toast.error("Не удалось сохранить", { description: state.error });
    }
  }, [state, mode, router]);

  return (
    <form action={action} className="space-y-6">
      {defaults?.id && <input type="hidden" name="id" value={defaults.id} />}

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-heading text-lg font-semibold">Основное</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="name">
              Название <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              name="name"
              required
              maxLength={200}
              defaultValue={defaults?.name ?? ""}
            />
            {state.fieldErrors?.name && (
              <p className="text-xs text-destructive">{state.fieldErrors.name}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="slug">
              URL-slug <span className="text-destructive">*</span>
            </Label>
            <Input
              id="slug"
              name="slug"
              required
              defaultValue={defaults?.slug ?? ""}
              placeholder="benzopila-stihl-ms-180"
              pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
              maxLength={80}
            />
            {state.fieldErrors?.slug && (
              <p className="text-xs text-destructive">{state.fieldErrors.slug}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sku">
              Артикул (SKU) <span className="text-destructive">*</span>
            </Label>
            <Input
              id="sku"
              name="sku"
              required
              defaultValue={defaults?.sku ?? ""}
              maxLength={60}
              placeholder="STIHL-MS-180"
            />
            {state.fieldErrors?.sku && (
              <p className="text-xs text-destructive">{state.fieldErrors.sku}</p>
            )}
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="shortDesc">Короткое описание</Label>
            <Input
              id="shortDesc"
              name="shortDesc"
              maxLength={500}
              defaultValue={defaults?.shortDesc ?? ""}
              placeholder="Лёгкая бытовая бензопила для дачи"
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="description">Полное описание</Label>
            <Textarea
              id="description"
              name="description"
              rows={6}
              maxLength={10000}
              defaultValue={defaults?.description ?? ""}
              placeholder="Технические характеристики, область применения, комплектация…"
            />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-heading text-lg font-semibold">Категория и бренд</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="categoryId">
              Категория <span className="text-destructive">*</span>
            </Label>
            <Select name="categoryId" defaultValue={defaults?.categoryId}>
              <SelectTrigger id="categoryId" className="h-10">
                <SelectValue placeholder="Выбрать категорию" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {state.fieldErrors?.categoryId && (
              <p className="text-xs text-destructive">
                {state.fieldErrors.categoryId}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="brandId">Бренд</Label>
            <Select name="brandId" defaultValue={defaults?.brandId ?? ""}>
              <SelectTrigger id="brandId" className="h-10">
                <SelectValue placeholder="Без бренда" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Без бренда</SelectItem>
                {brands.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-heading text-lg font-semibold">Цена</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="basePrice">
              Цена ₽ (в копейках) <span className="text-destructive">*</span>
            </Label>
            <Input
              id="basePrice"
              name="basePrice"
              required
              type="number"
              min={0}
              max={99_999_999}
              defaultValue={defaults?.basePrice ?? ""}
              placeholder="599000  (= 5 990 ₽)"
            />
            <p className="text-xs text-muted-foreground">
              Цены хранятся в копейках. 599000 = 5 990 ₽.
            </p>
            {state.fieldErrors?.basePrice && (
              <p className="text-xs text-destructive">
                {state.fieldErrors.basePrice}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="comparePrice">
              Цена «было» ₽ (в копейках)
            </Label>
            <Input
              id="comparePrice"
              name="comparePrice"
              type="number"
              min={0}
              max={99_999_999}
              defaultValue={defaults?.comparePrice ?? ""}
              placeholder="699000"
            />
            <p className="text-xs text-muted-foreground">
              Опционально, для отображения скидки. Должна быть выше актуальной.
            </p>
            {state.fieldErrors?.comparePrice && (
              <p className="text-xs text-destructive">
                {state.fieldErrors.comparePrice}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-heading text-lg font-semibold">Флаги и метаданные</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <CheckboxRow
            name="isActive"
            label="Активен в каталоге"
            defaultChecked={defaults?.isActive ?? true}
          />
          <CheckboxRow
            name="isFeatured"
            label="Витрина (главная)"
            defaultChecked={defaults?.isFeatured ?? false}
          />
          <CheckboxRow
            name="isHit"
            label="Хит продаж"
            defaultChecked={defaults?.isHit ?? false}
          />
          <CheckboxRow
            name="isNew"
            label="Новинка"
            defaultChecked={defaults?.isNew ?? false}
          />
          <CheckboxRow
            name="isTechnicallyComplex"
            label="Технически сложный товар (ПП РФ 924)"
            defaultChecked={defaults?.isTechnicallyComplex ?? false}
            hint="Бензоинструмент, мотоблоки и т.п. — особый режим возврата"
          />
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="warranty">Гарантия</Label>
            <Input
              id="warranty"
              name="warranty"
              maxLength={80}
              defaultValue={defaults?.warranty ?? ""}
              placeholder="12 месяцев"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="countryOfOrigin">Страна происхождения</Label>
            <Input
              id="countryOfOrigin"
              name="countryOfOrigin"
              maxLength={80}
              defaultValue={defaults?.countryOfOrigin ?? ""}
              placeholder="Германия"
            />
          </div>
        </div>
      </section>

      {state.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="sticky bottom-4 flex justify-end gap-2">
        <Button
          type="submit"
          disabled={pending}
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          {pending
            ? "Сохраняем…"
            : mode === "create"
              ? "Создать"
              : "Сохранить"}
        </Button>
      </div>
    </form>
  );
}

function CheckboxRow({
  name,
  label,
  defaultChecked,
  hint,
}: {
  name: string;
  label: string;
  defaultChecked: boolean;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3 hover:border-foreground/15">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="mt-0.5 size-4 shrink-0 rounded"
      />
      <span className="flex-1 text-sm">
        <span className="font-medium">{label}</span>
        {hint && (
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}
