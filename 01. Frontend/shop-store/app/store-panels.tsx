"use client";

import Image from "next/image";
import { ArrowDownToLine, ArrowUpRight, Check, Clock3, ImagePlus, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  api, errorMessage, jsonBody, productLabels, quantityLimit, rubles, stockLabel,
  type Account, type CartItem, type Category, type Guide, type Order, type Product, type ProductDetail, type ProductType, type User,
} from "./store-api";

export function Dialog({ children, close, drawer = false }: { children: ReactNode; close: () => void; drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="panel-title"
      className={drawer ? "dialog drawer" : "dialog"}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <div className="dialog-content">
        <button type="button" className="icon-button dialog-close" aria-label="Закрыть" onClick={close}><X size={21} /></button>
        {children}
      </div>
    </dialog>
  );
}

export function PanelMessage({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="panel-message"><h2 id="panel-title">{title}</h2>{children}</div>;
}

export function ProductPhoto({ product, sizes }: { product: Product; sizes: string }) {
  return <Image src={product.imageUrl} alt={product.title} fill sizes={sizes} unoptimized />;
}

export function ProductPanel({ detail, onProduct, add, own, inCart, read }: {
  detail: ProductDetail; onProduct: (id: string) => void; add: () => void; own: boolean; inCart: boolean; read: () => void;
}) {
  const { product, related } = detail;
  const finished = product.type === "finished";
  const soldOut = product.stock === 0;
  return (
    <div className="detail">
      <div className="detail-photo"><ProductPhoto product={product} sizes="(max-width: 700px) 90vw, 320px" /></div>
      <div>
        <span className="detail-category">{product.category} / {productLabels[product.type]}</span>
        <h2 id="panel-title">{product.title}</h2>
        <p className="detail-author">Автор — {product.author}</p>
        <p>{product.description}</p>
        {product.stock === null
          ? <p className="detail-meta"><Clock3 size={16} /> {product.duration} <span>{product.difficulty}</span></p>
          : <p className={`detail-meta stock-label ${soldOut ? "out-of-stock" : ""}`}>{stockLabel(product.stock)}</p>}
        <h3>{finished ? "Материалы" : product.type === "kit" ? "В наборе" : "Что понадобится"}</h3>
        <ul className="materials">{product.materials.map((material, index) => <li key={index}>{material}</li>)}</ul>
        <p className="muted">{finished ? "Адрес доставки можно указать при оформлении заказа." : product.type === "kit" ?
          "Инструкция откроется сразу после покупки. Для набора укажите адрес доставки." :
          "Цифровая инструкция откроется в кабинете сразу после покупки."}</p>
        <div className="detail-actions">
          <strong>{rubles(product.price)}</strong>
          {own && finished
            ? <span className="muted">Ваша публикация</span>
            : <button type="button" className="button primary" disabled={soldOut && !inCart} onClick={own ? read : add}>
              {own ? "Открыть инструкцию" : inCart ? "Перейти в корзину" : soldOut ? "Продано" : "В корзину"}
            </button>}
        </div>
        {related && <button className="text-button related" onClick={() => onProduct(related.id)}>
          {related.type === "kit" ? "Есть набор с материалами" : "Купить только инструкцию"} <ArrowUpRight size={17} />
        </button>}
      </div>
    </div>
  );
}

export function AuthPanel({ intent, onSignedIn }: { intent: string; onSignedIn: (user: User) => void }) {
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const { user } = await api<{ user: User }>(signup ? "/register" : "/login", jsonBody(form));
      onSignedIn(user);
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow-panel">
      <h2 id="panel-title">{signup ? "Регистрация" : "Вход в аккаунт"}</h2>
      <p className="muted">{intent === "publish" ? "Войдите или зарегистрируйтесь, чтобы опубликовать работу." :
        intent === "cart" ? "Войдите или зарегистрируйтесь, чтобы оформить заказ." : "В кабинете хранятся заказы, инструкции и ваши публикации."}</p>
      <form className="stack-form" onSubmit={submit}>
        {signup && <label>Имя<input name="name" autoComplete="name" required minLength={2} maxLength={60} /></label>}
        <label>Электронная почта<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
        <label>Пароль<input key={String(signup)} type="password" name="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={8} maxLength={128} /></label>
        {signup && <small className="muted">От 8 символов.</small>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? "Подождите…" : signup ? "Создать аккаунт" : "Войти"}</button>
      </form>
      <button className="text-button form-switch" onClick={() => { setSignup(!signup); setError(""); }}>
        {signup ? "Уже есть аккаунт? Войти" : "Создать аккаунт"}
      </button>
    </div>
  );
}

type CartLine = { product: Product; quantity: number };

export function CartPanel({ lines, user, requestKey, change, signIn, onOrder, onAvailabilityError, close }: {
  lines: CartLine[]; user: User | null; requestKey: string; change: (id: string, quantity: number) => void;
  signIn: () => void; onOrder: (order: Order) => void; onAvailabilityError: () => void; close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const shipping = lines.some(({ product }) => product.type !== "guide");
  const stockChanged = lines.some(({ product, quantity }) => quantity > quantityLimit(product));
  const total = lines.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) { signIn(); return; }
    const items: CartItem[] = lines.map(({ product, quantity }) => ({ productId: product.id, quantity }));
    const address = new FormData(event.currentTarget).get("address") || "";
    setBusy(true);
    setError("");
    try {
      const { order } = await api<{ order: Order }>("/orders", jsonBody({ requestKey, items, address }));
      onOrder(order);
    } catch (issue) {
      setError(errorMessage(issue));
      onAvailabilityError();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 id="panel-title">Корзина</h2>
      {!lines.length ? <div className="empty-cart">
        <ShoppingBag size={36} strokeWidth={1.4} /><p>В корзине пока пусто.</p>
        <button className="button primary" onClick={close}>Смотреть каталог</button>
      </div> : <form className="cart-form" onSubmit={submit}>
        <ul className="cart-lines">
          {lines.map(({ product, quantity }) => <li key={product.id}>
            <div className="cart-photo"><ProductPhoto product={product} sizes="66px" /></div>
            <div className="cart-summary"><strong>{product.title}</strong><span>{rubles(product.price)}</span>
              {product.stock !== null && quantity > product.stock && <small className="error">{stockLabel(product.stock)}</small>}
              {product.type !== "guide" && <div className="stepper">
                <button aria-label={`Уменьшить количество: ${product.title}`} type="button" disabled={busy || quantity === 1} onClick={() => change(product.id, quantity - 1)}><Minus size={14} /></button>
                <span>{quantity}</span>
                <button aria-label={`Увеличить количество: ${product.title}`} type="button" disabled={busy || quantity >= quantityLimit(product)} onClick={() => change(product.id, quantity + 1)}><Plus size={14} /></button>
              </div>}
            </div>
            <button type="button" className="icon-button remove" aria-label={`Убрать из корзины: ${product.title}`} disabled={busy} onClick={() => change(product.id, 0)}><X size={16} /></button>
          </li>)}
        </ul>
        {shipping && user && <label>Адрес доставки<textarea name="address" placeholder="Город, улица, дом, квартира" rows={2} minLength={8} maxLength={300} required /></label>}
        {shipping && !user && <p className="muted">Адрес доставки можно указать после входа.</p>}
        {!shipping && <p className="muted">Инструкции появятся в кабинете сразу после оформления.</p>}
        <div className="cart-total"><span>Итого</span><strong>{rubles(total)}</strong></div>
        <p className="demo-note">Демонстрационный заказ. Деньги не списываются, доставка не отправляется.</p>
        {error && <p className="error" role="alert">{error}</p>}
        {stockChanged && <p className="error" role="status">Измените количество или удалите проданные изделия из корзины.</p>}
        <button className="button primary" disabled={busy}>
          {busy ? "Оформляем…" : user ? "Оформить тестовый заказ" : "Войти и оформить заказ"}
        </button>
      </form>}
    </>
  );
}

export function PublishPanel({ categories, products, user, onPublished }: {
  categories: Category[]; products: Product[]; user: User; onPublished: (product: Product) => void;
}) {
  const [type, setType] = useState<ProductType>("kit");
  const [category, setCategory] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const finished = type === "finished";
  const related = finished ? [] : products.filter((p) =>
    p.authorId === user.id && p.categoryId === category && p.type !== type && p.type !== "finished");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { product } = await api<{ product: Product }>("/products", { method: "POST", body: data });
      onPublished(product);
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 id="panel-title">Опубликовать работу</h2>
      <p className="muted">Добавьте готовое изделие, набор с материалами или цифровую инструкцию.</p>
      <form className="stack-form" onSubmit={submit}>
        <div className="form-grid">
          <label>Формат<select name="type" value={type} onChange={(event) => setType(event.target.value as ProductType)}>
            <option value="kit">Набор с материалами</option><option value="guide">Цифровая инструкция</option>
            <option value="finished">Готовое изделие</option>
          </select></label>
          <label>Категория<select name="categoryId" value={category} required onChange={(event) => setCategory(event.target.value)}>
            <option value="" disabled>Выберите категорию</option>
            {categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select></label>
        </div>
        <label>Название<input name="title" required minLength={3} maxLength={100} /></label>
        <label>Описание<textarea name="description" rows={3} required minLength={20} maxLength={2000} /></label>
        <div className={`form-grid ${finished ? "" : "three"}`}>
          <label>Цена, ₽<input type="number" name="price" required min={1} max={1000000} /></label>
          {finished ? <label>В наличии, шт.<input type="number" name="stock" required min={1} max={1000} defaultValue={1} /></label> :
            <><label>Время работы<input name="duration" placeholder="Например, 2 часа" required minLength={2} maxLength={40} /></label>
              <label>Сложность<select name="difficulty"><option>Для новичков</option><option>Средний уровень</option><option>С опытом</option></select></label></>}
        </div>
        <label>{finished ? "Материалы изделия" : type === "kit" ? "Что входит в набор" : "Что понадобится"}<textarea name="materials" rows={2} placeholder="Каждый материал на новой строке" required minLength={2} maxLength={1200} /></label>
        {!finished && <label>Пошаговая инструкция<textarea name="guide" rows={5} required minLength={20} maxLength={20000} /><small className="muted">Текст будет доступен покупателям в личном кабинете.</small></label>}
        {related.length > 0 && <label>Связанная карточка<select key={`${category}-${type}`} name="relatedId">
          <option value="">Не связывать</option>
          {related.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>}
        <label className="file-field">
          <ImagePlus size={22} />
          <span>{photo || "Добавить фотографию"}<small className="muted">JPG, PNG или WebP до 4 МБ</small></span>
          <input type="file" name="image" required accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files?.[0]?.name || "")} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy || !categories.length}>{busy ? "Публикуем…" : "Опубликовать работу"}</button>
      </form>
    </>
  );
}

export function AccountPanel({ account, user, publish, signOut, openProduct, read }: {
  account: Account; user: User; publish: () => void; signOut: () => Promise<void>;
  openProduct: (id: string) => void; read: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true);
    try { await signOut(); }
    catch (issue) { setError(errorMessage(issue)); setBusy(false); }
  }
  return (
    <>
      <h2 id="panel-title">Личный кабинет</h2>
      <p className="muted account-name">{user.name} <span>{user.email}</span></p>
      <section className="account-section">
        <h3>Заказы и инструкции</h3>
        {account.orders.length === 0 && <p className="muted">Здесь появятся ваши заказы.</p>}
        {account.orders.map((order) => <div className="account-order" key={order.id}>
          <div className="order-header">
            <time dateTime={order.createdAt}>{new Intl.DateTimeFormat("ru-RU", { dateStyle: "long" }).format(new Date(order.createdAt))}</time>
            <strong>{rubles(order.total)}</strong>
          </div>
          {order.address && <p className="muted">Адрес доставки — {order.address}</p>}
          {order.items.map((item) => <div className="account-row" key={item.productId}>
            <span>{item.title}{item.quantity > 1 && ` × ${item.quantity}`}</span>
            {item.type === "finished"
              ? <button className="text-button" onClick={() => openProduct(item.productId)}>Карточка <ArrowUpRight size={16} /></button>
              : <button className="text-button" onClick={() => read(item.productId)}>Инструкция <ArrowUpRight size={16} /></button>}
          </div>)}
        </div>)}
      </section>
      <section className="account-section">
        <h3>Мои публикации</h3>
        <p className="demo-note">Тестовые продажи: {account.sales} шт. на {rubles(account.revenue)}.</p>
        {account.listings.map((item) => <div className="account-row" key={item.id}>
          <span>{item.title}{item.stock !== null && <small className="listing-stock">{stockLabel(item.stock)}</small>}</span>
          <button className="text-button" onClick={() => openProduct(item.id)}>Карточка <ArrowUpRight size={16} /></button>
        </div>)}
        <button className="button primary" onClick={publish}>Опубликовать работу</button>
      </section>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="text-button form-switch" disabled={busy} onClick={logout}>Выйти из аккаунта</button>
    </>
  );
}

export function GuidePanel({ instruction }: { instruction: Guide }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([instruction.guide], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${instruction.title.replace(/[\\/:*?"<>|]/g, "-")}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <>
    <h2 id="panel-title">{instruction.title}</h2>
    <div className="instruction-text">{instruction.guide}</div>
    <button className="button secondary" onClick={download}><ArrowDownToLine size={17} /> Скачать инструкцию</button>
  </>;
}

export function ReceiptPanel({ order, openAccount }: { order: Order; openAccount: () => void }) {
  const hasInstruction = order.items.some((item) => item.type !== "finished");
  return <div className="receipt">
    <span className="receipt-check"><Check size={26} /></span>
    <h2 id="panel-title">Тестовый заказ оформлен</h2>
    <p>{hasInstruction ? "Инструкции доступны в личном кабинете." : "Заказ и адрес доставки сохранены в личном кабинете."}</p>
    <strong>{rubles(order.total)}</strong>
    <button className="button primary" onClick={openAccount}>Открыть кабинет</button>
  </div>;
}
