import crypto from "node:crypto";

export function computeGoogleIdentityHash(
  googleSub: string,
  secret?: string
): string {
  const effectiveSecret =
    secret ??
    process.env.IDENTITY_HASH_SECRET ??
    "trabajos_oruro_dev_identity_secret";
  return crypto
    .createHmac("sha256", effectiveSecret)
    .update(googleSub.trim())
    .digest("hex");
}

export function extractGoogleSub(authUser: {
  user_metadata?: Record<string, unknown> | null;
  identities?: Array<{
    provider?: string;
    id?: string;
    identity_data?: Record<string, unknown>;
  }> | null;
}): string | null {
  const googleIdentity = authUser.identities?.find(
    (i) => i.provider === "google"
  );
  const identitySub = googleIdentity?.identity_data?.sub;
  if (typeof identitySub === "string" && identitySub.trim().length > 0) {
    return identitySub.trim();
  }
  if (
    typeof googleIdentity?.id === "string" &&
    googleIdentity.id.trim().length > 0
  ) {
    return googleIdentity.id.trim();
  }
  const metaSub = authUser.user_metadata?.sub;
  if (typeof metaSub === "string" && metaSub.trim().length > 0) {
    return metaSub.trim();
  }
  const metaProviderId = authUser.user_metadata?.provider_id;
  if (typeof metaProviderId === "string" && metaProviderId.trim().length > 0) {
    return metaProviderId.trim();
  }
  return null;
}
