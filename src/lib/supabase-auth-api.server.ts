// Project-owned auth binding for the phone app's operations: verifies the bearer against the
// club's own Supabase project (see newton-db.ts), not the Cloud instance the platform env names.
import { bearerToken, clubClient } from "./newton-api.server";

export async function authenticateApiRequest(request: Request, allowAnonymous: boolean) {
  const token = bearerToken(request);
  if (!token) {
    return allowAnonymous ? { userId: null, getDataAccessToken: async () => null } : null;
  }
  const { data, error } = await clubClient().auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (error || !userId) return null;
  return { userId, getDataAccessToken: async () => token };
}
