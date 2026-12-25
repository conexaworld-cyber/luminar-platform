/** UI preference only; never use this cookie to authorize a request. */
export const SESSION_ONLY_COOKIE = "luminar_session_only";

type ExpirationOptions = { maxAge?: number; expires?: Date };

/** Preserve removal cookies exactly; session-only mode strips the expiry from writes. */
export function sessionCookieOptions<T extends ExpirationOptions>(options: T, sessionOnly: boolean): T {
  if (!sessionOnly || (typeof options.maxAge === "number" && options.maxAge <= 0) ||
    (options.expires instanceof Date && options.expires.getTime() <= Date.now())) {
    return options;
  }
  const result = { ...options };
  delete result.maxAge;
  delete result.expires;
  return result;
}
