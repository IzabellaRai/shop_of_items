import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const deriveKey = promisify(scrypt);
const sessionName = "craft_session";
const sessionDuration = 7 * 24 * 60 * 60;
const idPattern = /^[a-z0-9-]{1,64}$/;

export class ShopError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requiredText(value, label, min, max) {
  const clean = typeof value === "string" ? value.trim() : "";
  if (clean.length < min || clean.length > max) {
    throw new ShopError(400, `${label}: от ${min} до ${max} символов.`);
  }
  return clean;
}

function readCredentials(body) {
  const email = requiredText(body?.email, "Электронная почта", 5, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ShopError(400, "Введите действующий адрес электронной почты.");
  }
  const password = body?.password;
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    throw new ShopError(400, "Пароль должен содержать от 8 до 128 символов.");
  }
  return { email, password };
}

function imageFormat(bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  throw new ShopError(400, "Загрузите фотографию в формате JPG, PNG или WebP.");
}

const productSelect = `
  SELECT p.id, p.user_id AS authorId, u.name AS author, p.category_id AS categoryId,
         c.name AS category, p.type, p.title, p.description, p.price, p.duration, p.difficulty,
         p.materials, p.image_url AS imageUrl, p.related_id AS relatedId, p.stock
  FROM products p JOIN users u ON u.id = p.user_id
  JOIN categories c ON c.id = p.category_id
`;

function publicProduct(row) {
  return row && { ...row, materials: JSON.parse(row.materials) };
}

const hash = (value) => createHash("sha256").update(value).digest("hex");

export function createShop(db, secureCookie = false) {
  const findProduct = db.prepare(`${productSelect} WHERE p.id = ?`);
  const productById = (id) => publicProduct(findProduct.get(id));
  const cookie = (value, age) => (
    `${sessionName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}` + (secureCookie ? "; Secure" : "")
  );

  function readToken(request) {
    const value = request.headers.cookie?.match(/(?:^|;\s*)craft_session=([\da-f]{64})(?=;|$)/)?.[1];
    return value ? hash(value) : null;
  }

  function currentUser(request) {
    const token = readToken(request);
    if (!token) return null;
    return db.prepare(`
      SELECT u.id, u.name, u.email FROM users u JOIN sessions s ON s.user_id = u.id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `).get(token, Date.now()) ?? null;
  }

  function requireUser(request) {
    const user = currentUser(request);
    if (!user) throw new ShopError(401, "Войдите в аккаунт, чтобы продолжить.");
    return user;
  }

  function startSession(user, request) {
    const token = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?").run(Date.now(), readToken(request));
    db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(hash(token), user.id, Date.now() + sessionDuration * 1000);
    return { user, cookie: cookie(token, sessionDuration) };
  }

  async function register(body, request) {
    const { email, password } = readCredentials(body);
    const name = requiredText(body.name, "Имя", 2, 60);
    const user = { id: randomUUID(), name, email };
    const salt = randomBytes(16).toString("hex");
    const key = await deriveKey(password, salt, 64);
    const result = db.prepare(`
      INSERT INTO users (id, name, email, password) VALUES (?, ?, ?, ?)
      ON CONFLICT(email) DO NOTHING
    `).run(user.id, name, email, `${salt}:${key.toString("hex")}`);
    if (!result.changes) throw new ShopError(409, "Аккаунт с этой почтой уже есть. Войдите в него.");
    return startSession(user, request);
  }

  async function login(body, request) {
    const { email, password } = readCredentials(body);
    const account = db.prepare("SELECT id, name, email, password FROM users WHERE email = ?").get(email);
    const [salt, stored] = account?.password?.split(":") ?? [];
    const key = await deriveKey(password, salt || "0".repeat(32), 64);
    if (!stored || !timingSafeEqual(key, Buffer.from(stored, "hex"))) {
      throw new ShopError(401, "Проверьте электронную почту и пароль.");
    }
    const { id, name } = account;
    return startSession({ id, name, email }, request);
  }

  function logout(request) {
    const token = readToken(request);
    if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(token);
    return cookie("", 0);
  }

  function catalog() {
    return {
      categories: db.prepare("SELECT id, name FROM categories ORDER BY rowid").all(),
      products: db.prepare(`${productSelect} ORDER BY p.created_at DESC, p.rowid`).all().map(publicProduct),
    };
  }

  function product(id) {
    const item = productById(id);
    if (!item) throw new ShopError(404, "Карточка не найдена.");
    const related = item.relatedId
      ? productById(item.relatedId)
      : publicProduct(db.prepare(`${productSelect} WHERE p.related_id = ? ORDER BY p.created_at DESC LIMIT 1`).get(id));
    return { product: item, related: related ?? null };
  }

  async function publish(user, form) {
    const type = form.get("type");
    if (!["kit", "guide", "finished"].includes(type)) throw new ShopError(400, "Выберите формат товара.");
    const finished = type === "finished";
    const title = requiredText(form.get("title"), "Название", 3, 100);
    const description = requiredText(form.get("description"), "Описание", 20, 2000);
    const duration = finished ? "" : requiredText(form.get("duration"), "Время работы", 2, 40);
    const guide = finished ? "" : requiredText(form.get("guide"), "Инструкция", 20, 20000);
    const category = form.get("categoryId");
    const difficulty = finished ? "" : form.get("difficulty");
    const price = Number(form.get("price"));
    const stock = finished ? Number(form.get("stock")) : null;
    const materials = requiredText(form.get("materials"), "Материалы", 2, 1200).split("\n").map((line) => line.trim()).filter(Boolean);
    const relatedId = form.get("relatedId") || null;
    if (typeof category !== "string" || !db.prepare("SELECT id FROM categories WHERE id = ?").get(category)) {
      throw new ShopError(400, "Выберите категорию.");
    }
    if (!finished && !["Для новичков", "Средний уровень", "С опытом"].includes(difficulty)) throw new ShopError(400, "Выберите уровень сложности.");
    if (!Number.isInteger(price) || price < 1 || price > 1000000) throw new ShopError(400, "Укажите цену от 1 до 1 000 000 ₽.");
    if (finished && (!Number.isInteger(stock) || stock < 1 || stock > 1000)) {
      throw new ShopError(400, "Укажите количество изделий от 1 до 1000.");
    }
    if (relatedId) {
      const related = typeof relatedId === "string" && productById(relatedId);
      if (finished || !related || related.type === "finished" || related.authorId !== user.id || related.type === type || related.categoryId !== category) {
        throw new ShopError(400, "Связать можно свои набор и инструкцию из одной категории.");
      }
    }
    const photo = form.get("image");
    if (!(photo instanceof File) || !photo.size || photo.size > 4 * 1024 * 1024) {
      throw new ShopError(400, "Добавьте фотографию размером до 4 МБ.");
    }
    const bytes = Buffer.from(await photo.arrayBuffer());
    const mime = imageFormat(bytes);
    const id = randomUUID();
    db.prepare(`
      INSERT INTO products (
        id, user_id, category_id, type, title, description, price, duration, difficulty,
        materials, guide, image_url, image_type, image, related_id, stock
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, user.id, category, type, title, description, price, duration, difficulty, JSON.stringify(materials),
      guide, `/api/media/${id}`, mime, bytes, relatedId, stock,
    );
    return productById(id);
  }

  function media(id) {
    const row = db.prepare("SELECT image_type AS type, image FROM products WHERE id = ? AND image IS NOT NULL").get(id);
    if (!row) throw new ShopError(404, "Фотография не найдена.");
    return row;
  }

  function getOrders(userId, orderId = null) {
    const orders = db.prepare(`
      SELECT id, address, total, created_at AS createdAt FROM orders
      WHERE user_id = ? AND (? IS NULL OR id = ?) ORDER BY created_at DESC, rowid DESC
    `).all(userId, orderId, orderId);
    const items = db.prepare(`
      SELECT p.id AS productId, p.title, p.type, i.price, i.quantity
      FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? ORDER BY i.rowid
    `);
    return orders.map((order) => ({ ...order, status: "demo_paid", items: items.all(order.id) }));
  }

  function checkout(user, body) {
    const key = body?.requestKey;
    if (typeof key !== "string" || !idPattern.test(key)) throw new ShopError(400, "Обновите корзину и попробуйте снова.");
    const previous = db.prepare("SELECT id FROM orders WHERE user_id = ? AND request_key = ?").get(user.id, key);
    if (previous) return { order: getOrders(user.id, previous.id)[0], created: false };

    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30) {
      throw new ShopError(400, "Добавьте в корзину от 1 до 30 разных товаров.");
    }
    const seen = new Set();
    const items = body.items.map((item) => {
      if (typeof item?.productId !== "string" || !idPattern.test(item.productId) || seen.has(item.productId)
        || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        throw new ShopError(400, "Проверьте товары и количество в корзине.");
      }
      const entry = productById(item.productId);
      if (!entry) throw new ShopError(400, "Один из товаров больше недоступен.");
      if (entry.type === "guide" && item.quantity !== 1) throw new ShopError(400, "Цифровые инструкции продаются по одной.");
      if (entry.authorId === user.id) throw new ShopError(400, "Уберите свою работу из корзины.");
      seen.add(item.productId);
      return { product: entry, quantity: item.quantity };
    });
    const address = items.some(({ product }) => product.type !== "guide")
      ? requiredText(body.address, "Адрес доставки", 8, 300) : "";
    const total = items.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
    const id = randomUUID();
    let created;
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = db.prepare(`
        INSERT INTO orders (id, user_id, request_key, address, total) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id, request_key) DO NOTHING
      `).run(id, user.id, key, address, total);
      created = Boolean(result.changes);
      if (created) {
        const sell = db.prepare("UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?");
        const addItem = db.prepare("INSERT INTO order_items VALUES (?, ?, ?, ?)");
        for (const { product, quantity } of items) {
          if (product.type === "finished" && !sell.run(quantity, product.id, quantity).changes) {
            throw new ShopError(409, `«${product.title}»: количество в наличии изменилось. Проверьте корзину.`);
          }
          addItem.run(id, product.id, product.price, quantity);
        }
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    const orderId = created ? id : db.prepare("SELECT id FROM orders WHERE user_id = ? AND request_key = ?").get(user.id, key).id;
    return { order: getOrders(user.id, orderId)[0], created };
  }

  function account(user) {
    const { sales, revenue } = db.prepare(`
      SELECT COALESCE(SUM(i.quantity), 0) AS sales, COALESCE(SUM(i.quantity * i.price), 0) AS revenue
      FROM order_items i JOIN products p ON p.id = i.product_id WHERE p.user_id = ?
    `).get(user.id);
    return {
      orders: getOrders(user.id),
      listings: db.prepare(`${productSelect} WHERE p.user_id = ? ORDER BY p.created_at DESC`).all(user.id).map(publicProduct),
      sales, revenue,
    };
  }

  function guide(user, id) {
    const row = db.prepare(`
      SELECT p.title, p.guide FROM products p WHERE p.id = ? AND p.type <> 'finished' AND (
        p.user_id = ? OR EXISTS (
          SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id
          WHERE i.product_id = p.id AND o.user_id = ?
        )
      )
    `).get(id, user.id, user.id);
    if (!row) throw new ShopError(404, "Инструкция недоступна.");
    return row;
  }

  return { currentUser, requireUser, register, login, logout, catalog, product, publish, media, checkout, account, guide };
}
