/** Only same-origin relative paths are allowed as post-login destinations. */
export function safeRedirect(value: unknown, fallback = "/tiket") {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return fallback;
  // WHATWG URLs strip tabs/newlines and treat backslashes as separators.
  if (/[\\\x00-\x1f\x7f]/.test(value)) return fallback;
  try {
    const origin = "https://newton.invalid";
    const url = new URL(value, origin);
    if (url.origin !== origin || url.pathname.startsWith("//") || url.pathname.startsWith("/auth")) return fallback;
    // Prevent alternate encoded path separators/control characters reaching router decoding.
    if (/%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f|25)/i.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

/** Navigation only: the dashboard and database independently enforce permissions. */
export async function resolvePostLoginDestination(
  legacyRoles: readonly { role: string }[],
  scopedAccessEnabled: boolean,
  getScopedRole: () => Promise<unknown>,
): Promise<"/admin" | "/tiket"> {
  if (legacyRoles.some(({ role }) => role === "admin")) return "/admin";
  if (!scopedAccessEnabled) return "/tiket";
  try {
    const role = await getScopedRole();
    return role === "finance" || role === "mabar" || role === "membership" ? "/admin" : "/tiket";
  } catch {
    return "/tiket";
  }
}
