import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { rateLimitWithCleanup } from "@/lib/rate-limit";
import { processReviewImage, MAX_INPUT_BYTES } from "@/lib/image-processing";
import {
  isStorageConfigured,
  uploadToStorage,
  S3_PUBLIC_URL,
} from "@/lib/storage";
import { extractClientIp } from "@/lib/yookassa-webhook-guard";

// Per-review-image upload endpoint. The full review submission flow:
//   1. Client uploads each photo to this endpoint, gets back keys.
//   2. Client submits the review form with the array of keys.
//   3. Server stores Review + ReviewImage rows in a single transaction.
// This split keeps Server Actions free of the 1 MB body limit while
// still gating uploads behind the same auth/rate-limit envelope.
export async function POST(req: NextRequest) {
  if (!isStorageConfigured) {
    return NextResponse.json(
      { error: "Загрузка фото временно недоступна" },
      { status: 503 }
    );
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  }

  // 30 image uploads / hour / user — generous for honest users (3 reviews
  // × 3 photos × few retries) but ends botnet abuse cold.
  const rl = rateLimitWithCleanup(`review-upload:${session.user.id}`, 30, 3600);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Слишком много загрузок. Попробуйте позже." },
      { status: 429 }
    );
  }
  // Defense in depth — additional per-IP cap so one user can't burn through
  // a botnet of accounts with the same IP.
  const ip = extractClientIp(req.headers) || "unknown";
  const ipRl = rateLimitWithCleanup(`review-upload-ip:${ip}`, 60, 3600);
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: "Слишком много загрузок с этого адреса" },
      { status: 429 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Файл не найден" }, { status: 400 });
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
      prefix: `reviews/${session.user.id}`,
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
    thumbKey: processed.thumb.key,
    fullUrl: `${S3_PUBLIC_URL}/${processed.full.key}`,
    thumbUrl: `${S3_PUBLIC_URL}/${processed.thumb.key}`,
  });
}
