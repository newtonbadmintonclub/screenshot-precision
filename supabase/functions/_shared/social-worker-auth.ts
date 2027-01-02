// Fail closed: the public project key or a user JWT is not a worker credential.
function equalToken(actual: string | null | undefined, expected: string | undefined): boolean {
  if (!actual || !expected || actual.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) {
    mismatch |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return mismatch === 0;
}
export function hasServiceBearer(header: string | null, expected: string | undefined): boolean {
  const match = header?.match(/^Bearer[ \t]+([A-Za-z0-9._~-]+)$/i);
  return !!match && equalToken(match[1], expected);
}
export function hasSchedulerToken(header: string | null, expected: string | undefined): boolean {
  return !!expected && expected.length >= 32 && equalToken(header, expected);
}
