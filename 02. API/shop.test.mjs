import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { openDatabase } from "../03. DB/database.mjs";
import { createShopServer } from "./http.mjs";

async function start(t) {
  const db = openDatabase(":memory:");
  const server = createShopServer(db);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return (path, params = {}) => {
    const { json, cookie, headers, ...init } = params;
    return fetch(base + path, {
      ...init,
      headers: { ...(json ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      ...(json ? { method: "POST", body: JSON.stringify(json) } : {}),
    });
  };
}

async function register(request, email) {
  const response = await request("/register", { json: { name: "Пользователь", email, password: "example-password" } });
  assert.equal(response.status, 201);
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly; SameSite=Lax/);
  const { user } = await response.json();
  return { cookie: cookie.split(";")[0], user };
}

test("цифровая покупка открывает инструкцию только покупателю и не дублирует заказ", async (t) => {
  const request = await start(t);
  const buyer = await register(request, "buyer@example.test");
  const other = await register(request, "other@example.test");
  const entry = await (await request("/products/clay-guide")).json();
  assert.equal(entry.related.id, "clay-dishes");
  assert.equal("guide" in entry.product, false);
  assert.equal((await request("/guides/clay-guide")).status, 401);
  assert.equal((await request("/guides/clay-guide", buyer)).status, 404);

  const json = { requestKey: "digital-purchase", items: [{ productId: "clay-guide", quantity: 1, price: 1 }] };
  const first = await request("/orders", { ...buyer, json });
  assert.equal(first.status, 201);
  const { order } = await first.json();
  assert.equal(order.total, entry.product.price);
  assert.equal(order.address, "");
  const retry = await request("/orders", { ...buyer, json });
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).order.id, order.id);
  assert.equal((await (await request("/account", buyer)).json()).orders.length, 1);
  assert.equal((await request("/guides/clay-guide", buyer)).status, 200);
  assert.equal((await request("/guides/clay-guide", other)).status, 404);
});

test("для набора нужен адрес, а выход отзывает сессию", async (t) => {
  const request = await start(t);
  const buyer = await register(request, "buyer@example.test");
  const json = { requestKey: "delivery", items: [{ productId: "clay-dishes", quantity: 2 }] };
  assert.equal((await request("/orders", { ...buyer, json })).status, 400);
  const response = await request("/orders", { ...buyer, json: { ...json, address: "Екатеринбург, ул. Ленина, 10" } });
  assert.equal(response.status, 201);
  const { order } = await response.json();
  assert.equal(order.total, 3780);
  assert.equal(order.address, "Екатеринбург, ул. Ленина, 10");
  assert.equal((await request("/guides/clay-dishes", buyer)).status, 200);

  assert.equal((await request("/logout", { ...buyer, method: "POST", headers: { Origin: "https://other.example.test" } })).status, 403);
  assert.equal((await request("/account", buyer)).status, 200);
  assert.equal((await request("/logout", { ...buyer, method: "POST" })).status, 200);
  assert.equal((await request("/account", buyer)).status, 401);
  const login = await request("/login", { json: { email: "BUYER@example.test", password: "example-password" } });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).user.id, buyer.user.id);
});

test("автор публикует фото, связывает форматы и видит тестовые продажи", async (t) => {
  const request = await start(t);
  const author = await register(request, "author@example.test");
  const buyer = await register(request, "buyer@example.test");
  const bytes = await readFile(new URL("../01. Frontend/shop-store/public/crafts/clay.webp", import.meta.url));
  const form = (type, relatedId = "") => {
    const data = new FormData();
    for (const [key, value] of Object.entries({
      title: "Тестовая тарелочка", description: "Полное описание новой карточки.", type, relatedId,
      categoryId: "clay", price: "700", duration: "1 час", difficulty: "Для новичков",
      materials: "Глина\nСкалка", guide: "Разомните глину и раскатайте её скалкой.",
    })) data.set(key, value);
    data.set("image", new File([bytes], "product.webp", { type: "image/webp" }));
    return data;
  };
  assert.equal((await request("/products", { method: "POST", body: form("guide") })).status, 401);
  assert.equal((await request("/products", { ...author, method: "POST", body: form("guide", "clay-dishes") })).status, 400);

  const kitResponse = await request("/products", { ...author, method: "POST", body: form("kit") });
  assert.equal(kitResponse.status, 201);
  const { product: kit } = await kitResponse.json();
  const response = await request("/products", { ...author, method: "POST", body: form("guide", kit.id) });
  assert.equal(response.status, 201);
  const { product } = await response.json();
  assert.equal(product.authorId, author.user.id);
  assert.equal(product.relatedId, kit.id);
  assert.equal("guide" in product, false);
  assert.equal((await (await request(`/products/${kit.id}`)).json()).related.id, product.id);
  const picture = await request(product.imageUrl.slice("/api".length));
  assert.equal(picture.headers.get("content-type"), "image/webp");
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), bytes);

  const json = { requestKey: "author-sale", items: [{ productId: product.id, quantity: 1 }] };
  assert.equal((await request("/orders", { ...author, json })).status, 400);
  assert.equal((await request("/orders", { ...buyer, json })).status, 201);
  const account = await (await request("/account", author)).json();
  assert.equal(account.sales, 1);
  assert.equal(account.revenue, 700);
  assert.equal(account.listings.length, 2);
});

test("готовое изделие требует адрес, сохраняет остаток и продаётся один раз", async (t) => {
  const request = await start(t);
  const owner = await register(request, "maker@example.test");
  const buyers = await Promise.all(["buyer1@example.test", "buyer2@example.test"].map((email) => register(request, email)));
  const image = await readFile(new URL("../01. Frontend/shop-store/public/crafts/finished-dish.webp", import.meta.url));
  const data = new FormData();
  for (const [field, value] of Object.entries({
    title: "Тарелочка с цветком", description: "Готовое изделие с глянцевой поверхностью.", type: "finished",
    categoryId: "clay", price: "900", materials: "Керамика",
  })) data.set(field, value);
  data.set("image", new File([image], "finished.webp", { type: "image/webp" }));
  const publish = () => request("/products", { ...owner, method: "POST", body: data });
  assert.equal((await publish()).status, 400);
  data.set("stock", "1");
  const response = await publish();
  assert.equal(response.status, 201);
  const { product } = await response.json();
  assert.equal(product.stock, 1);
  assert.equal(product.relatedId, null);
  assert.equal((await request(`/guides/${product.id}`, owner)).status, 404);

  const items = [{ productId: product.id, quantity: 1 }];
  const json = { requestKey: "finished-purchase", address: "Екатеринбург, ул. Ленина, 10", items };
  assert.equal((await request("/orders", { ...buyers[0], json: { ...json, address: "" } })).status, 400);
  const results = await Promise.all(buyers.map((buyer) => request("/orders", { ...buyer, json })));
  const winner = results.findIndex((result) => result.status === 201);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  const { order } = await results[winner].json();
  const retry = await request("/orders", { ...buyers[winner], json });
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).order.id, order.id);
  assert.equal(order.items[0].type, "finished");
  assert.equal(order.total, 900);
  assert.equal((await request(`/guides/${product.id}`, buyers[winner])).status, 404);
  const listing = await (await request(`/products/${product.id}`)).json();
  assert.equal(listing.product.stock, 0);

  const bundle = [{ productId: "lavender-ring-dish", quantity: 1 }, ...items];
  assert.equal((await request("/orders", { ...buyers[1 - winner], json: { ...json, items: bundle } })).status, 409);
  assert.equal((await (await request("/products/lavender-ring-dish")).json()).product.stock, 3);
  const seller = await (await request("/account", owner)).json();
  assert.equal(seller.listings[0].stock, 0);
  assert.equal(seller.sales, 1);
  assert.equal(seller.revenue, 900);
});

test("миграция сохраняет заказы, фотографии и связи из действующей базы", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sdelayka-db-test-"));
  const path = join(directory, "shop.sqlite");
  try {
    const old = new DatabaseSync(path);
    try {
      old.exec(await readFile(new URL("../03. DB/schema.sql", import.meta.url), "utf8"));
      old.exec(`
        INSERT INTO users VALUES ('u', 'Автор', 'legacy@example.test', 'hash');
        INSERT INTO sessions VALUES ('token', 'u', 1234567890123);
        INSERT INTO categories VALUES ('clay', 'Лепка');
        INSERT INTO products (
          id, user_id, category_id, type, title, description, price, duration, difficulty, materials,
          guide, image_url, image_type, image, related_id
        ) VALUES
          ('legacy-guide', 'u', 'clay', 'guide', 'Инструкция', 'Описание', 100, '1 час', 'Для новичков',
           '["Глина"]', 'Шаги', '/api/media/legacy-guide', 'image/png', X'1234', NULL),
          ('legacy-kit', 'u', 'clay', 'kit', 'Набор', 'Описание', 700, '1 час', 'Для новичков',
           '["Глина"]', 'Шаги', '/api/media/legacy-kit', 'image/png', X'5678', 'legacy-guide');
        INSERT INTO orders (id, user_id, request_key, address, total)
          VALUES ('order', 'u', 'old-key', 'Сохранённый адрес', 700);
        INSERT INTO order_items VALUES ('order', 'legacy-kit', 700, 1);
      `);
    } finally { old.close(); }

    const upgraded = openDatabase(path);
    try {
      assert.equal(upgraded.prepare("PRAGMA user_version").get().user_version, 1);
      assert.deepEqual(upgraded.prepare("PRAGMA foreign_key_check").all(), []);
      assert.equal(upgraded.prepare("SELECT count(*) AS count FROM sessions WHERE token_hash = 'token'").get().count, 1);
      const kit = upgraded.prepare("SELECT related_id, image, stock FROM products WHERE id = 'legacy-kit'").get();
      assert.equal(kit.related_id, "legacy-guide");
      assert.deepEqual(Buffer.from(kit.image), Buffer.from([0x56, 0x78]));
      assert.equal(kit.stock, null);
      const purchase = upgraded.prepare("SELECT address, product_id FROM orders JOIN order_items ON order_id = id").get();
      assert.equal(purchase.product_id, "legacy-kit");
      assert.equal(purchase.address, "Сохранённый адрес");
      upgraded.exec("UPDATE products SET stock = 0 WHERE id = 'lavender-ring-dish'");
    } finally { upgraded.close(); }

    const reopened = openDatabase(path);
    try {
      assert.equal(reopened.prepare("SELECT stock FROM products WHERE id = 'lavender-ring-dish'").get().stock, 0);
    } finally { reopened.close(); }
  } finally { await rm(directory, { recursive: true, force: true }); }
});
