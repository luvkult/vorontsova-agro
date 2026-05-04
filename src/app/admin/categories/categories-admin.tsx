"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  deleteCategoryAction,
  saveCategoryAction,
  type CategoryActionState,
} from "./actions";

const initial: CategoryActionState = {};

export type CategoryRow = {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  productsCount: number;
};

export function CategoriesAdmin({
  categories,
}: {
  categories: CategoryRow[];
}) {
  const [editing, setEditing] = useState<CategoryRow | "new" | null>(null);
  const [pendingDelete, startDelete] = useTransition();

  const roots = categories.filter((c) => !c.parentId);
  const childrenByParent = new Map<string, CategoryRow[]>();
  for (const c of categories) {
    if (c.parentId) {
      const arr = childrenByParent.get(c.parentId) ?? [];
      arr.push(c);
      childrenByParent.set(c.parentId, arr);
    }
  }

  function handleDelete(id: string) {
    startDelete(async () => {
      const r = await deleteCategoryAction(id);
      if (r.error) toast.error(r.error);
      else toast.success("Категория удалена");
    });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
            Категории
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Всего {categories.length}{" "}
            {categories.length === 1
              ? "категория"
              : categories.length < 5
                ? "категории"
                : "категорий"}
            .
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setEditing("new")}
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          <Plus className="size-4" />
          Новая категория
        </Button>
      </header>

      <div className="space-y-3">
        {roots.map((c) => {
          const children = childrenByParent.get(c.id) ?? [];
          return (
            <div
              key={c.id}
              className="rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading font-semibold">{c.name}</h2>
                    {!c.isActive && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                        Скрыта
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    {c.slug} · {c.productsCount} тов.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditing(c)}
                    className="rounded-full"
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <ConfirmDialog
                    title={`Удалить «${c.name}»?`}
                    description="Удаление возможно только если в категории нет товаров и подкатегорий."
                    confirmLabel="Удалить"
                    destructive
                    onConfirm={() => handleDelete(c.id)}
                    trigger={
                      <Button
                        type="button"
                        variant="outline"
                        disabled={pendingDelete}
                        className="rounded-full"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    }
                  />
                </div>
              </div>

              {children.length > 0 && (
                <ul className="mt-4 space-y-2 border-t border-border pt-3">
                  {children.map((ch) => (
                    <li
                      key={ch.id}
                      className="flex flex-wrap items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-medium">{ch.name}</span>
                        {!ch.isActive && (
                          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                            Скрыта
                          </span>
                        )}
                        <span className="ml-2 font-mono text-xs text-muted-foreground">
                          {ch.slug} · {ch.productsCount} тов.
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setEditing(ch)}
                          className="rounded-full"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <ConfirmDialog
                          title={`Удалить «${ch.name}»?`}
                          description="Удаление возможно только если в категории нет товаров."
                          confirmLabel="Удалить"
                          destructive
                          onConfirm={() => handleDelete(ch.id)}
                          trigger={
                            <Button
                              type="button"
                              variant="outline"
                              disabled={pendingDelete}
                              className="rounded-full"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          }
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <CategoryDialog
        editing={editing}
        roots={roots}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function CategoryDialog({
  editing,
  roots,
  onClose,
}: {
  editing: CategoryRow | "new" | null;
  roots: CategoryRow[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(saveCategoryAction, initial);

  useEffect(() => {
    if (state.ok) {
      toast.success(editing === "new" ? "Категория создана" : "Сохранено");
      onClose();
    } else if (state.error) {
      toast.error("Не удалось сохранить", { description: state.error });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Sticky last-mode: keeps the dialog body identical during the close
  // animation. Without this React would flip `editing` to null mid-anim and
  // the title would visibly switch to "Новая категория" before fading out.
  const lastEditingRef = useRef<typeof editing>(null);
  if (editing !== null) lastEditingRef.current = editing;
  const renderEditing = editing ?? lastEditingRef.current;
  const open = editing !== null;
  const isEdit = renderEditing !== null && renderEditing !== "new";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Редактирование категории" : "Новая категория"}
          </DialogTitle>
          <DialogDescription>
            Slug — латиница и дефисы. Используется в URL.
          </DialogDescription>
        </DialogHeader>
        <form
          action={action}
          // Remount form on edit-target change so each input re-reads its
          // own `defaultValue` cleanly. Avoids Base UI's "uncontrolled
          // FieldControl default value changed" warning that fires when a
          // single mounted input keeps receiving new defaults.
          key={isEdit ? renderEditing.id : "new"}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={renderEditing.id} />}

          <div className="space-y-1.5">
            <Label htmlFor="cat-name">
              Название <span className="text-destructive">*</span>
            </Label>
            <Input
              id="cat-name"
              name="name"
              required
              defaultValue={isEdit ? renderEditing.name : ""}
              maxLength={120}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-slug">
              Slug <span className="text-destructive">*</span>
            </Label>
            <Input
              id="cat-slug"
              name="slug"
              required
              defaultValue={isEdit ? renderEditing.slug : ""}
              maxLength={80}
              pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
              placeholder="silovaja-tehnika"
            />
            {state.fieldErrors?.slug && (
              <p className="text-xs text-destructive">{state.fieldErrors.slug}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-parent">Родительская категория</Label>
            <Select
              name="parentId"
              defaultValue={isEdit ? renderEditing.parentId ?? "" : ""}
            >
              <SelectTrigger id="cat-parent" className="h-10 rounded-lg">
                <SelectValue placeholder="Без родителя (root)">
                  {(v) =>
                    !v
                      ? "Без родителя (root)"
                      : (roots.find((r) => r.id === v)?.name ?? String(v))
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Без родителя (root)</SelectItem>
                {roots
                  .filter((r) => !isEdit || r.id !== renderEditing.id)
                  .map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-desc">Описание</Label>
            <Textarea
              id="cat-desc"
              name="description"
              rows={3}
              maxLength={2000}
              defaultValue={isEdit ? renderEditing.description ?? "" : ""}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-image">URL изображения</Label>
            <Input
              id="cat-image"
              name="imageUrl"
              type="url"
              defaultValue={isEdit ? renderEditing.imageUrl ?? "" : ""}
              placeholder="https://storage.yandexcloud.net/…"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cat-sort">Сортировка</Label>
              <Input
                id="cat-sort"
                name="sortOrder"
                type="number"
                min={0}
                defaultValue={isEdit ? renderEditing.sortOrder : 0}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={isEdit ? renderEditing.isActive : true}
                className="size-4 rounded"
              />
              Активна
            </label>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-full"
            >
              Отмена
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="rounded-full bg-foreground text-background hover:bg-foreground/85"
            >
              {pending ? "Сохраняем…" : isEdit ? "Сохранить" : "Создать"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
