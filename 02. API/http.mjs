import { createServer } from "node:http";
import { createShop, ShopError } from "./shop.mjs";

const maxJSON = 32 * 1024;
const maxUpload = 5 * 1024 * 1024;
const safeId = "[a-z0-9-]{1,64}";

function json(res, status, data, extraHeaders) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

async function body(req, limit) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) {
      req.resume();
      throw new ShopError(413, "Файл или запрос слишком большой.");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

async function jsonBody(req) {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
    throw new ShopError(415, "Ожидается запрос в формате JSON.");
  }
  const buffer = await body(req, maxJSON);
  try {
    return JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new ShopError(400, "Не удалось прочитать данные запроса.");
  }
}

async function formBody(req) {
  const contentType = req.headers["content-type"];
  if (!contentType?.startsWith("multipart/form-data;")) {
    throw new ShopError(415, "Отправьте форму с фотографией.");
  }
  const buffer = await body(req, maxUpload);
  try {
    return await new Response(buffer, { headers: { "Content-Type": contentType } }).formData();
  } catch {
    throw new ShopError(400, "Не удалось прочитать форму.");
  }
}

export function createShopServer(db, { origin = "http://localhost:3000" } = {}) {
  const webOrigin = new URL(origin);
  const localHosts = ["localhost", "127.0.0.1"];
  const allowedOrigins = new Set([webOrigin.origin]);
  if (webOrigin.protocol === "http:" && localHosts.includes(webOrigin.hostname)) {
    const port = webOrigin.port ? `:${webOrigin.port}` : "";
    for (const host of localHosts) allowedOrigins.add(`http://${host}${port}`);
  }
  const shop = createShop(db, webOrigin.protocol === "https:");
  return createServer(async (req, res) => {
    try {
      const method = req.method;
      const path = new URL(req.url, "http://localhost").pathname;
      if (method === "POST" && req.headers.origin && !allowedOrigins.has(req.headers.origin)) {
        throw new ShopError(403, "Источник запроса не разрешён.");
      }
      if (method === "GET" && path === "/api/health") return json(res, 200, { ok: true });
      if (method === "GET" && path === "/api/catalog") return json(res, 200, shop.catalog());
      if (method === "GET" && path === "/api/session") return json(res, 200, { user: shop.currentUser(req) });
      if (method === "POST" && ["/api/register", "/api/login"].includes(path)) {
        const input = await jsonBody(req);
        const register = path === "/api/register";
        const session = register ? await shop.register(input, req) : await shop.login(input, req);
        return json(res, register ? 201 : 200, { user: session.user }, { "Set-Cookie": session.cookie });
      }
      if (method === "POST" && path === "/api/logout") {
        return json(res, 200, { user: null }, { "Set-Cookie": shop.logout(req) });
      }
      if (method === "POST" && path === "/api/products") {
        const user = shop.requireUser(req);
        return json(res, 201, { product: await shop.publish(user, await formBody(req)) });
      }
      if (method === "POST" && path === "/api/orders") {
        const user = shop.requireUser(req);
        const { order, created } = shop.checkout(user, await jsonBody(req));
        return json(res, created ? 201 : 200, { order });
      }
      if (method === "GET" && path === "/api/account") {
        return json(res, 200, shop.account(shop.requireUser(req)));
      }
      const productId = path.match(new RegExp(`^/api/products/(${safeId})$`))?.[1];
      if (method === "GET" && productId) return json(res, 200, shop.product(productId));
      const guideId = path.match(new RegExp(`^/api/guides/(${safeId})$`))?.[1];
      if (method === "GET" && guideId) return json(res, 200, shop.guide(shop.requireUser(req), guideId));
      const mediaId = path.match(new RegExp(`^/api/media/(${safeId})$`))?.[1];
      if (method === "GET" && mediaId) {
        const { type, image } = shop.media(mediaId);
        res.writeHead(200, {
          "Content-Type": type, "Content-Length": image.byteLength,
          "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff",
        });
        res.end(image);
        return;
      }
      throw new ShopError(404, "Такой страницы API нет.");
    } catch (error) {
      if (error instanceof ShopError) return json(res, error.status, { error: error.message });
      console.error(error);
      return json(res, 500, { error: "Не удалось выполнить запрос. Попробуйте ещё раз." });
    }
  });
}
