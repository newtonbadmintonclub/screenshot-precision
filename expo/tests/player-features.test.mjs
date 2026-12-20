import test from "node:test";
import assert from "node:assert/strict";
import { toQR } from "toqr";
import { changeCart } from "../lib/cart.ts";
import { proofType, uploadDestination } from "../lib/proof-format.ts";
test("cart combines like sizes and enforces shared stock", () => {
  let cart = changeCart([], "jersey", "M", 1, 3);
  cart = changeCart(cart, "jersey", "M", 1, 3);
  cart = changeCart(cart, "jersey", "L", 1, 3);
  assert.deepEqual(
    cart.map((l) => l.quantity),
    [2, 1],
  );
  assert.equal(changeCart(cart, "jersey", "L", 1, 3), cart);
  assert.equal(changeCart(cart, "jersey", "L", -1, 3).length, 1);
});
test("out of stock and oversized orders are blocked", () => {
  assert.deepEqual(changeCart([], "p", "", 1, 0), []);
  assert.deepEqual(changeCart([], "p", "", 21, 40), []);
});
test("proof accepts JPG and PNG signatures, rejects renamed text", () => {
  assert.equal(proofType(Uint8Array.from([255, 216, 255, 224])), "image/jpeg");
  assert.equal(proofType(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])), "image/png");
  assert.throws(() => proofType(new TextEncoder().encode("hello")));
});
test("upload only to signed URL for the selected project, bucket and file", () => {
  const base = "https://test.invalid",
    path = "user/ticket/file.png";
  const url =
    base + "/storage/v1/object/upload/sign/booking-payment-proofs/" + path + "?token=demo";
  assert.equal(uploadDestination(url, base, path), url);
  for (const bad of [
    url.replace("test.", "other."),
    url.split("?")[0],
    url.replace("file.png", "other.png"),
  ])
    assert.throws(() => uploadDestination(bad, base, path));
});
test("QR matrix for ticket codes has three finder patterns and varies by code", () => {
  const m = toQR("NBC-TEST01");
  const n = Math.sqrt(m.length);
  assert.ok(Number.isInteger(n) && n >= 21);
  for (const offset of [0, n - 7, n * (n - 7)])
    assert.equal(m.slice(offset, offset + 7).join(""), "1111111");
  assert.notDeepEqual(m, toQR("NBC-TEST02"));
});
