import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client: S3Client | undefined;
function storageConfig() {
  const { AWS_ENDPOINT_URL, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET_NAME, AWS_DEFAULT_REGION } = process.env;
  if (!AWS_ENDPOINT_URL || !AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY || !AWS_S3_BUCKET_NAME) {
    throw new Error("Private document storage is not configured");
  }
  client ??= new S3Client({ endpoint: AWS_ENDPOINT_URL, region: AWS_DEFAULT_REGION || "auto", credentials: { accessKeyId: AWS_ACCESS_KEY_ID, secretAccessKey: AWS_SECRET_ACCESS_KEY }, forcePathStyle: false, requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED" });
  return { client, bucket: AWS_S3_BUCKET_NAME };
}

export function storageConfigured() {
  return !!(process.env.AWS_ENDPOINT_URL && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY && process.env.AWS_S3_BUCKET_NAME);
}
function normalizeKey(key: string): string { return key.replace(/^\/+/, ""); }
function uniqueKey(key: string) {
  const suffix = crypto.randomUUID();
  const pos = key.lastIndexOf(".");
  return pos < 0 ? `${key}_${suffix}` : `${key.slice(0, pos)}_${suffix}${key.slice(pos)}`;
}
export async function storagePut(relKey: string, data: Buffer | Uint8Array | string, contentType = "application/octet-stream") {
  const { client, bucket } = storageConfig();
  const key = uniqueKey(normalizeKey(relKey));
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: typeof data === "string" ? Buffer.from(data) : data, ContentType: contentType }));
  return { key, url: `/manus-storage/${key}` };
}
export async function storageGet(relKey: string) {
  const key = normalizeKey(relKey);
  return { key, url: `/manus-storage/${key}` };
}
export async function storageGetSignedUrl(relKey: string): Promise<string> {
  const { client, bucket } = storageConfig();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: normalizeKey(relKey) }), { expiresIn: 300 });
}
export async function storageRead(relKey: string): Promise<Buffer> {
  const { client, bucket } = storageConfig();
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: normalizeKey(relKey) }));
  if (!result.Body) throw new Error("Stored file is unavailable");
  return Buffer.from(await result.Body.transformToByteArray());
}

export async function verifyPrivateStorage() {
  const { client, bucket } = storageConfig();
  const expected = Buffer.from("FlowDocs storage readiness " + crypto.randomUUID());
  const key = "_health/" + crypto.randomUUID() + ".txt";
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: expected, ContentType: "text/plain" }));
  try {
    const actual = await storageRead(key);
    if (!expected.equals(actual)) throw new Error("Private storage verification failed");
  } finally {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }
}
