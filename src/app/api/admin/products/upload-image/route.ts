import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { processReviewImage, MAX_INPUT_BYTES } from "@/lib/image-processing";
import {
  isStorageConfigured,
  uploadToStorage,
  S3_PUBLIC_URL,
} from "@/lib/storage";

// Admin product image upload. Reuses the review pipeline (sharp re-encode,
// EXIF strip, magic-byte check, polyglot rejection) — same threats apply.
export async function POST(req: NextRequest) {
  if (!isStorageConfigured) {
    return NextResponse.json(
      { error: "Хранилище не настроено" },
      { status: 503 }
    );
  }

  const session = await auth();
  if (
    !session?.user ||
    (session.user.role !== "ADMIN" && session.user.role !== "STAFF")
  ) {
    return NextResponse.json({ error: "Доступ запрещён" }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const file = formData.get("file");
  const productId = String(formData.get("productId") ?? "");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Файл не найден" }, { status: 400 });
  }
  if (!productId || productId.length > 40) {
    return NextResponse.json({ error: "Не указан товар" }, { status: 400 });
  }
  if (file.size > MAX_INPUT_BYTES) {
    return NextResponse.json(
      { error: "Файл больше 10 МБ" },
      { status: 413 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  let processed;
  try {
    processed = await processReviewImage({
      bytes,
      prefix: `products/${productId}`,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Не удалось обработать фото" },
      { status: 400 }
    );
  }

  await Promise.all([
    uploadToStorage({
      key: processed.full.key,
      body: processed.full.buffer,
      contentType: processed.full.contentType,
    }),
    uploadToStorage({
      key: processed.thumb.key,
      body: processed.thumb.buffer,
      contentType: processed.thumb.contentType,
    }),
  ]);

  return NextResponse.json({
    fullKey: processed.full.key,
    fullUrl: `${S3_PUBLIC_URL}/${processed.full.key}`,
  });
}
