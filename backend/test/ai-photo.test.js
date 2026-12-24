// Drafting a product listing from a photo: staff only, JPEG only, and the
// model's answer comes back as a checked draft (a local fake stands in for the API).
const test = require("node:test"), assert = require("node:assert");
const http = require("node:http");
process.env.TWO_STEP_ROLES = "";
const IMG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP" + "A".repeat(40);
let base, server, app, token, fake, seen = null;
const call = async (method, path, body, tok) => { const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) {} return { status: r.status, body: j }; };
test.before(async () => {
  fake = http.createServer((req, res) => {
    let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
      seen = JSON.parse(b);
      const draft = { name: "Clear MagSafe case", category: "Cases & covers", fits: ["iPhone 13", "iPhone 13 Pro"], colour: "Clear", brand: null, description: "Clear case for iPhone 13 and 13 Pro.", unsure: null };
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify(draft) }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }));
    });
  }).listen(0);
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${fake.address().port}`;
  const { Pool } = require("pg");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL || "postgres://postgres:testpass@localhost:5432/shoptest" });
  await pool.query("DROP TABLE IF EXISTS storage, users, id_photos, recovery_uses, product_images, sessions, login_attempts, login_log, known_devices, activity_log, job_photos");
  await pool.end();
  app = require("../server.js");
  await app.__schemaReady;
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}`;
  await call("POST", "/auth/register", { username: "owner", password: "owner-pass-2026" });
  token = (await call("POST", "/auth/login", { username: "owner", password: "owner-pass-2026" })).body.token;
});
test.after(async () => { server.close(); fake.close(); await app.__db.end(); });

test("photo drafts need a key, a login and a JPEG", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal((await call("POST", "/ai/product-from-photo", { image: IMG }, token)).status, 503);
  process.env.ANTHROPIC_API_KEY = "test-key";
  assert.equal((await call("POST", "/ai/product-from-photo", { image: IMG })).status, 401);
  assert.equal((await call("POST", "/ai/product-from-photo", { image: "data:image/png;base64,AAAA" }, token)).status, 400);
});

test("a photo comes back as a draft listing, with the image sent to the model", async () => {
  process.env.ANTHROPIC_API_KEY = "test-key";
  const r = await call("POST", "/ai/product-from-photo", { image: IMG }, token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.draft.name, "Clear MagSafe case");
  assert.deepEqual(r.body.draft.fits, ["iPhone 13", "iPhone 13 Pro"]);
  const img = seen.messages[0].content.find((c) => c.type === "image");
  assert.equal(img.source.media_type, "image/jpeg");
});
