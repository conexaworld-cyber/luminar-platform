import "server-only";

import { randomUUID, createHash, createHmac } from "node:crypto";
import { headers } from "next/headers";

type AwsCredentials = {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  expiresAt: number;
  roleArn: string;
};

let cachedCredentials: AwsCredentials | null = null;

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key: string | Buffer, value: string): Buffer {
  return createHmac("sha256", key).update(value).digest();
}

function amzTimestamp(date: Date): string {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

function xmlValue(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp("<" + tag + ">([^<]+)</" + tag + ">"));
  if (!match) return null;
  return match[1]
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error("AWS KMS is not configured: " + name + " is missing.");
  return value;
}

function getAwsRuntimeConfig() {
  const roleArn = requiredEnvironment("AWS_ROLE_ARN");
  const region = requiredEnvironment("AWS_REGION");

  if (!/^arn:aws:iam::\d{12}:role\/[A-Za-z0-9+=,.@_/-]{1,512}$/.test(roleArn)) {
    throw new Error("AWS KMS is not configured: AWS_ROLE_ARN is invalid.");
  }
  if (!/^[a-z]{2}(?:-[a-z]+)+-\d$/.test(region)) {
    throw new Error("AWS KMS is not configured: AWS_REGION is invalid.");
  }

  return { roleArn, region };
}

async function getVercelOidcToken(): Promise<string> {
  let requestToken: string | null = null;
  try {
    requestToken = (await headers()).get("x-vercel-oidc-token");
  } catch {
    // Local development may use a token materialized by Vercel CLI.
  }

  const token = requestToken?.trim() || process.env.VERCEL_OIDC_TOKEN?.trim();
  if (!token || token.split(".").length !== 3) {
    throw new Error("AWS KMS is unavailable: a Vercel OIDC identity token is required.");
  }
  return token;
}

async function assumeRoleWithWebIdentity(roleArn: string): Promise<AwsCredentials> {
  const token = await getVercelOidcToken();
  const form = new URLSearchParams({
    Action: "AssumeRoleWithWebIdentity",
    Version: "2011-06-15",
    RoleArn: roleArn,
    RoleSessionName: "luminar-" + randomUUID().replace(/-/g, "").slice(0, 24),
    WebIdentityToken: token,
    DurationSeconds: "900"
  });

  const response = await fetch("https://sts.amazonaws.com/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000)
  });

  const xml = await response.text();
  if (!response.ok) {
    throw new Error("AWS STS rejected the workload identity (HTTP " + response.status + ").");
  }

  const accessKeyId = xmlValue(xml, "AccessKeyId");
  const secretAccessKey = xmlValue(xml, "SecretAccessKey");
  const sessionToken = xmlValue(xml, "SessionToken");
  const expiration = xmlValue(xml, "Expiration");
  const expiresAt = expiration ? Date.parse(expiration) : Number.NaN;

  if (!accessKeyId || !secretAccessKey || !sessionToken || !Number.isFinite(expiresAt)) {
    throw new Error("AWS STS returned an incomplete temporary credential set.");
  }

  return { accessKeyId, secretAccessKey, sessionToken, expiresAt, roleArn };
}

async function getAwsCredentials(): Promise<AwsCredentials> {
  const { roleArn } = getAwsRuntimeConfig();
  const now = Date.now();

  if (cachedCredentials?.roleArn === roleArn && cachedCredentials.expiresAt > now + 60_000) {
    return cachedCredentials;
  }

  const credentials = await assumeRoleWithWebIdentity(roleArn);
  cachedCredentials = credentials;
  return credentials;
}

async function kmsRequest<T extends Record<string, unknown>>(
  action: "GenerateDataKey" | "Decrypt",
  input: Record<string, unknown>
): Promise<T> {
  const { region } = getAwsRuntimeConfig();
  const credentials = await getAwsCredentials();
  const host = "kms." + region + ".amazonaws.com";
  const endpoint = "https://" + host + "/";
  const body = JSON.stringify(input);
  const payloadHash = sha256(body);
  const now = new Date();
  const amzDate = amzTimestamp(now);
  const dateStamp = amzDate.slice(0, 8);
  const service = "kms";
  const credentialScope = dateStamp + "/" + region + "/" + service + "/aws4_request";
  const target = "TrentService." + action;
  const canonicalHeaders = [
    "content-type:application/x-amz-json-1.1",
    "host:" + host,
    "x-amz-content-sha256:" + payloadHash,
    "x-amz-date:" + amzDate,
    "x-amz-security-token:" + credentials.sessionToken,
    "x-amz-target:" + target
  ].join("\n") + "\n";
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token;x-amz-target";
  const canonicalRequest = [
    "POST",
    "/",
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join("\n");
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256(canonicalRequest)
  ].join("\n");

  const dateKey = hmac("AWS4" + credentials.secretAccessKey, dateStamp);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, service);
  const signingKey = hmac(serviceKey, "aws4_request");
  const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
  const authorization = [
    "AWS4-HMAC-SHA256",
    "Credential=" + credentials.accessKeyId + "/" + credentialScope + ",",
    "SignedHeaders=" + signedHeaders + ",",
    "Signature=" + signature
  ].join(" ");

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/x-amz-json-1.1",
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      "x-amz-security-token": credentials.sessionToken,
      "x-amz-target": target,
      authorization
    },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(12_000)
  });

  if (!response.ok) {
    throw new Error("AWS KMS " + action + " failed (HTTP " + response.status + ").");
  }

  return await response.json() as T;
}

export async function generateKmsDataKey(
  keyArn: string,
  encryptionContext: Record<string, string>
): Promise<{ plaintextKey: Buffer; encryptedDataKey: string }> {
  const result = await kmsRequest<{
    Plaintext?: string;
    CiphertextBlob?: string;
    KeyId?: string;
  }>("GenerateDataKey", {
    KeyId: keyArn,
    KeySpec: "AES_256",
    EncryptionContext: encryptionContext
  });

  if (!result.Plaintext || !result.CiphertextBlob) {
    throw new Error("AWS KMS returned an incomplete data-key response.");
  }

  const plaintextKey = Buffer.from(result.Plaintext, "base64");
  if (plaintextKey.length !== 32) {
    plaintextKey.fill(0);
    throw new Error("AWS KMS returned an invalid AES-256 data key.");
  }

  return { plaintextKey, encryptedDataKey: result.CiphertextBlob };
}

export async function decryptKmsDataKey(
  encryptedDataKey: string,
  encryptionContext: Record<string, string>
): Promise<Buffer> {
  const result = await kmsRequest<{ Plaintext?: string }>("Decrypt", {
    CiphertextBlob: encryptedDataKey,
    EncryptionContext: encryptionContext
  });

  if (!result.Plaintext) {
    throw new Error("AWS KMS returned an incomplete decrypted data key.");
  }

  const plaintextKey = Buffer.from(result.Plaintext, "base64");
  if (plaintextKey.length !== 32) {
    plaintextKey.fill(0);
    throw new Error("AWS KMS returned an invalid AES-256 data key.");
  }
  return plaintextKey;
}
