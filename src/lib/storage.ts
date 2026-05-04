import "server-only";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";

// Yandex Object Storage is S3-compatible. We use the AWS SDK so the same
// code works on AWS, MinIO, or self-hosted Garage if we ever migrate.

const endpoint = process.env.S3_ENDPOINT;
const region = process.env.S3_REGION ?? "ru-central1";
const accessKeyId = process.env.S3_ACCESS_KEY_ID;
const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
export const S3_BUCKET = process.env.S3_BUCKET ?? "";
export const S3_PUBLIC_URL = process.env.S3_PUBLIC_URL ?? "";

export const isStorageConfigured = Boolean(
  endpoint && accessKeyId && secretAccessKey && S3_BUCKET
);

let client: S3Client | null = null;
function getClient(): S3Client {
  if (!isStorageConfigured) {
    throw new Error(
      "Object storage is not configured. Set S3_ENDPOINT/S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY/S3_BUCKET in .env."
    );
  }
  if (!client) {
    client = new S3Client({
      endpoint,
      region,
      credentials: {
        accessKeyId: accessKeyId!,
        secretAccessKey: secretAccessKey!,
      },
      // Yandex requires path-style addressing.
      forcePathStyle: true,
    });
  }
  return client;
}

export async function uploadToStorage(args: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<{ url: string }> {
  await getClient().send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: args.key,
      Body: args.body,
      ContentType: args.contentType,
      // Cached aggressively — keys include a content hash so they're immutable.
      CacheControl: "public, max-age=31536000, immutable",
      // Bucket is configured public-read at the ACL level, so the object is
      // accessible at S3_PUBLIC_URL/<key>.
      ACL: "public-read",
    })
  );
  return { url: `${S3_PUBLIC_URL}/${args.key}` };
}

export async function deleteFromStorage(key: string): Promise<void> {
  await getClient().send(
    new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key })
  );
}
