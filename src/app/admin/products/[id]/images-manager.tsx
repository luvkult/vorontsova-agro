"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { ImagePlus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  attachProductImageAction,
  deleteProductImageAction,
  setPrimaryProductImageAction,
} from "../actions";

type ProductImageRow = {
  id: string;
  url: string;
  isPrimary: boolean;
  sortOrder: number;
};

export function ImagesManager({
  productId,
  images,
}: {
  productId: string;
  images: ProductImageRow[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, startUpload] = useTransition();
  const [, startMutation] = useTransition();
  const [optimisticImages, setOptimisticImages] = useState(images);

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    startUpload(async () => {
      for (const file of Array.from(files)) {
        try {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("productId", productId);
          const res = await fetch("/api/admin/products/upload-image", {
            method: "POST",
            body: fd,
          });
          if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as {
              error?: string;
            };
            toast.error("Не удалось загрузить", {
              description: body.error ?? `Сервер вернул ${res.status}`,
            });
            continue;
          }
          const data = (await res.json()) as { fullUrl: string };
          // Persist as ProductImage row.
          await attachProductImageAction({
            productId,
            url: data.fullUrl,
          });
          setOptimisticImages((prev) => [
            ...prev,
            {
              id: `optimistic-${Date.now()}`,
              url: data.fullUrl,
              isPrimary: prev.length === 0,
              sortOrder: prev.length,
            },
          ]);
          toast.success("Фото добавлено");
        } catch (e) {
          toast.error("Не удалось загрузить", {
            description: e instanceof Error ? e.message : String(e),
          });
        }
      }
    });
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleDelete(id: string) {
    startMutation(async () => {
      const r = await deleteProductImageAction(id);
      if (r.error) {
        toast.error(r.error);
      } else {
        setOptimisticImages((prev) => prev.filter((i) => i.id !== id));
        toast.success("Фото удалено");
      }
    });
  }

  function handleMakePrimary(id: string) {
    startMutation(async () => {
      const r = await setPrimaryProductImageAction(id);
      if (r.error) {
        toast.error(r.error);
      } else {
        setOptimisticImages((prev) =>
          prev.map((i) => ({ ...i, isPrimary: i.id === id }))
        );
        toast.success("Главное фото обновлено");
      }
    });
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold">Фотографии</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            JPEG / PNG / WebP / HEIC до 10 МБ. EXIF удаляется, картинка
            конвертируется в WebP.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          <ImagePlus className="size-4" />
          {uploading ? "Загружаем…" : "Загрузить"}
        </Button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {optimisticImages.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Пока нет фотографий. Без главного фото товар не показывается красиво.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {optimisticImages.map((img) => (
            <li
              key={img.id}
              className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-secondary/40"
            >
              <Image
                src={img.url}
                alt="Фото товара"
                fill
                sizes="(min-width:768px) 25vw, 50vw"
                className="object-cover"
              />
              {img.isPrimary && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-ochre px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
                  <Star className="size-3" />
                  Главное
                </span>
              )}
              <div className="absolute right-2 top-2 flex flex-col gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                {!img.isPrimary && (
                  <button
                    type="button"
                    onClick={() => handleMakePrimary(img.id)}
                    aria-label="Сделать главным"
                    className="grid size-8 place-items-center rounded-full bg-background/95 text-foreground shadow hover:bg-ochre hover:text-white"
                  >
                    <Star className="size-4" />
                  </button>
                )}
                <ConfirmDialog
                  title="Удалить фото?"
                  description="Файл будет удалён из бакета."
                  confirmLabel="Удалить"
                  destructive
                  onConfirm={() => handleDelete(img.id)}
                  trigger={
                    <button
                      type="button"
                      aria-label="Удалить"
                      className="grid size-8 place-items-center rounded-full bg-background/95 text-foreground shadow hover:bg-destructive hover:text-white"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
