"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { ImagePlus, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitReviewAction, type ReviewState } from "./actions";

const initial: ReviewState = {};
const MAX_PHOTOS = 5;

type UploadedImage = {
  fullKey: string;
  thumbKey: string;
  fullUrl: string;
  thumbUrl: string;
};

export function ReviewForm({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState(submitReviewAction, initial);
  const [rating, setRating] = useState(5);
  const [hover, setHover] = useState(0);
  const [photos, setPhotos] = useState<UploadedImage[]>([]);
  const [uploading, startUpload] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("Спасибо!", {
        description: "Отзыв отправлен на модерацию.",
      });
      // Reset photos so user can leave another review on a different product
      // without leftover state.
      setPhotos([]);
    } else if (state.error) {
      toast.error("Не удалось", { description: state.error });
    }
  }, [state]);

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const slotsLeft = MAX_PHOTOS - photos.length;
    if (slotsLeft <= 0) {
      toast.info(`Максимум ${MAX_PHOTOS} фото на отзыв`);
      return;
    }
    const accepted = Array.from(files).slice(0, slotsLeft);

    startUpload(async () => {
      for (const file of accepted) {
        try {
          const fd = new FormData();
          fd.append("file", file);
          const res = await fetch("/api/reviews/upload-image", {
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
          const data = (await res.json()) as UploadedImage;
          setPhotos((prev) => [...prev, data]);
        } catch (e) {
          toast.error("Не удалось загрузить", {
            description: e instanceof Error ? e.message : String(e),
          });
        }
      }
    });

    // Allow re-uploading the same file (e.g. after a remove).
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removePhoto(idx: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  }

  return (
    <form action={action} className="rounded-2xl border border-border bg-card p-5">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      <input
        type="hidden"
        name="images"
        value={JSON.stringify(
          photos.map((p) => ({ fullKey: p.fullKey, thumbKey: p.thumbKey }))
        )}
      />

      <h3 className="font-heading text-lg font-semibold">Оставить отзыв</h3>

      <div className="mt-4 space-y-4">
        <div className="space-y-1.5">
          <Label>Оценка</Label>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(0)}
                className="p-1"
                aria-label={`${n} ${n === 1 ? "звезда" : "звёзд"}`}
              >
                <Star
                  className={`size-6 transition ${
                    (hover || rating) >= n
                      ? "fill-ochre stroke-ochre"
                      : "stroke-muted-foreground"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="review-title">Заголовок (необязательно)</Label>
          <Input
            id="review-title"
            name="title"
            maxLength={120}
            placeholder="Кратко: что больше всего запомнилось"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="review-content">
            Ваш отзыв <span className="text-destructive">*</span>
          </Label>
          <Textarea
            id="review-content"
            name="content"
            required
            rows={4}
            minLength={10}
            maxLength={2000}
            placeholder="Поделитесь впечатлениями: качество, удобство, упаковка..."
          />
        </div>

        <div className="space-y-2">
          <Label>Фото (до {MAX_PHOTOS}, опционально)</Label>
          <div className="flex flex-wrap gap-2">
            {photos.map((p, i) => (
              <div
                key={p.fullKey}
                className="group relative size-20 overflow-hidden rounded-xl border border-border"
              >
                <Image
                  src={p.thumbUrl}
                  alt={`Фото ${i + 1}`}
                  fill
                  sizes="80px"
                  className="object-cover"
                  unoptimized
                />
                <button
                  type="button"
                  onClick={() => removePhoto(i)}
                  className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-background/95 text-foreground shadow transition hover:bg-destructive hover:text-white"
                  aria-label="Удалить фото"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="grid size-20 place-items-center rounded-xl border-2 border-dashed border-border text-muted-foreground transition hover:border-foreground/40 hover:text-foreground disabled:opacity-50"
              >
                <ImagePlus className="size-5" />
                <span className="sr-only">Добавить фото</span>
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <p className="text-xs text-muted-foreground">
            JPEG, PNG, WebP или HEIC, до 10 МБ каждое. EXIF-метаданные
            (включая GPS) удаляются автоматически.
          </p>
        </div>

        <Button
          type="submit"
          disabled={pending || uploading}
          className="h-11 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
        >
          {pending
            ? "Отправляем…"
            : uploading
              ? "Загружаем фото…"
              : "Отправить отзыв"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Перед публикацией отзыв проходит модерацию.
        </p>
      </div>
    </form>
  );
}
