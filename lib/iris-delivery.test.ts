import assert from "node:assert/strict";
import test from "node:test";
import { irisDeliveryKey, resolveIrisDelivery } from "./iris-delivery";

const token = "bf".repeat(32);
const expiresAt = Math.floor(Date.now() / 1000) + 3600;
const fixture = { version: 1, expiresAt, images: [{ ext: "png", bytes: 42 }, { ext: "jpg", bytes: 12 }] };
const encode = (value: unknown) => Buffer.from(JSON.stringify(value));

test("gallery only signs its own opaque object paths, with bounded lifetime", async () => {
  const signed: string[] = [];
  const delivery = await resolveIrisDelivery(token, async ({ r2Key }) => {
    assert.equal(r2Key, irisDeliveryKey(token, "index.json"));
    return encode({ ...fixture, archive: "another/path", images: fixture.images.map(i => ({ ...i, key: "outside" })) });
  }, async ({ r2Key, expiresIn }) => {
    assert.ok(expiresIn && expiresIn < 3600);
    signed.push(r2Key);
    return r2Key;
  });
  assert.equal(delivery?.images.length, 2);
  assert.equal(delivery?.images[0].original, irisDeliveryKey(token, "image-0.png"));
  assert.equal(delivery?.archive, irisDeliveryKey(token, "all.zip"));
  assert.equal(new Set(signed).size, 5);
  for (const key of signed) {
    assert.match(key, /^irismoment\/gallery-v1\/[0-9a-f]{64}\.(zip|jpg|png)$/);
    assert.ok(!key.includes(token));
  }
  assert.notEqual(irisDeliveryKey(token, "index.json"), irisDeliveryKey("cd".repeat(32), "index.json"));
});

test("reject invalid tokens before storage access and fail closed on invalid or expired manifests", async () => {
  for (const t of ["", token.slice(1), token + "a", "../" + token.slice(3)]) {
    assert.equal(await resolveIrisDelivery(t, async () => assert.fail()), null);
  }
  for (const invalid of [{ expiresAt: 1 }, { expiresAt: expiresAt + 604800 }, { version: 2 },
                         { images: [] }, { images: [{ ext: "../../path", bytes: 5 }] },
                         { images: [{ ext: "html", bytes: 2 }] }, { images: [{ ext: "png", bytes: -1 }] }]) {
    assert.equal(await resolveIrisDelivery(token, async () => encode({ ...fixture, ...invalid }),
      async () => assert.fail()), null);
  }
});
