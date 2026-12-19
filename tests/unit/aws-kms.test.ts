import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  headers: vi.fn(async () => new Headers())
}));

vi.mock("next/headers", () => ({
  headers: mocks.headers
}));

import { generateKmsDataKey } from "@/lib/security/aws-kms";

describe("AWS KMS workload identity configuration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    mocks.headers.mockReset();
  });

  it("fails closed without a pinned AWS role ARN", async () => {
    vi.stubEnv("AWS_ROLE_ARN", "");
    vi.stubEnv("AWS_REGION", "sa-east-1");

    await expect(generateKmsDataKey(
      "arn:aws:kms:sa-east-1:123456789012:key/00000000-0000-4000-8000-000000000000",
      { luminar_envelope_version: "1" }
    )).rejects.toThrow("AWS KMS is not configured: AWS_ROLE_ARN is missing.");
  });

  it("rejects a malformed AWS region before making a network request", async () => {
    vi.stubEnv("AWS_ROLE_ARN", "arn:aws:iam::123456789012:role/LuminarKmsRole");
    vi.stubEnv("AWS_REGION", "not-a-region");
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(generateKmsDataKey(
      "arn:aws:kms:sa-east-1:123456789012:key/00000000-0000-4000-8000-000000000000",
      { luminar_envelope_version: "1" }
    )).rejects.toThrow("AWS KMS is not configured: AWS_REGION is invalid.");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("exchanges the Vercel OIDC token and signs a KMS GenerateDataKey request", async () => {
    vi.stubEnv("AWS_ROLE_ARN", "arn:aws:iam::123456789012:role/LuminarKmsRole");
    vi.stubEnv("AWS_REGION", "sa-east-1");
    mocks.headers.mockResolvedValue(new Headers({
      "x-vercel-oidc-token": "header.payload.signature"
    }));

    const stsXml = `<AssumeRoleWithWebIdentityResponse><AssumeRoleWithWebIdentityResult><Credentials>
      <AccessKeyId>ASIAEXAMPLE</AccessKeyId>
      <SecretAccessKey>example-secret</SecretAccessKey>
      <SessionToken>example-session</SessionToken>
      <Expiration>2026-12-19T02:00:00Z</Expiration>
    </Credentials></AssumeRoleWithWebIdentityResult></AssumeRoleWithWebIdentityResponse>`;
    const dataKey = Buffer.alloc(32, 42).toString("base64");
    const fetchSpy = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(stsXml, { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        Plaintext: dataKey,
        CiphertextBlob: Buffer.from("wrapped-data-key").toString("base64")
      }), { status: 200 }));

    const result = await generateKmsDataKey(
      "arn:aws:kms:sa-east-1:123456789012:key/00000000-0000-4000-8000-000000000000",
      {
        luminar_workspace_id: "10000000-0000-4000-8000-000000000001",
        luminar_connection_id: "20000000-0000-4000-8000-000000000002",
        luminar_marketplace_key: "shopee",
        luminar_envelope_version: "1"
      }
    );

    expect(result.plaintextKey).toEqual(Buffer.alloc(32, 42));
    expect(result.encryptedDataKey).toBe(Buffer.from("wrapped-data-key").toString("base64"));
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const stsRequest = fetchSpy.mock.calls[0];
    expect(String(stsRequest[0])).toBe("https://sts.amazonaws.com/");
    expect(String(stsRequest[1]?.body)).toContain("WebIdentityToken=header.payload.signature");

    const kmsRequest = fetchSpy.mock.calls[1];
    expect(String(kmsRequest[0])).toBe("https://kms.sa-east-1.amazonaws.com/");
    const kmsHeaders = new Headers(kmsRequest[1]?.headers);
    expect(kmsHeaders.get("x-amz-target")).toBe("TrentService.GenerateDataKey");
    expect(kmsHeaders.get("x-amz-security-token")).toBe("example-session");
    expect(kmsHeaders.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 .*Signature=[a-f0-9]{64}$/);
    result.plaintextKey.fill(0);
  });
});
