export function proofType(bytes: Uint8Array) {
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  throw Error("Pilih foto JPG atau PNG.");
}
export function uploadDestination(url: string, base: string, path: string) {
  const dest = new URL(url);
  if (
    dest.origin !== new URL(base).origin ||
    dest.pathname !== "/storage/v1/object/upload/sign/booking-payment-proofs/" + path ||
    !dest.searchParams.get("token")
  )
    throw Error("Tujuan unggah tidak sesuai.");
  return dest.href;
}
