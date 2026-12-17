"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, ArrowUpRight, BookOpen, Clock3, Flower2, Gift, Heart, LayoutGrid, Package, PencilLine,
  Plus, Search, ShoppingBag, Sparkles, UserRound, X,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  AccountPanel, AuthPanel, CartPanel, Dialog, GuidePanel, PanelMessage, ProductPanel, ProductPhoto, PublishPanel, ReceiptPanel,
} from "./store-panels";
import {
  api, errorMessage, productLabels, rubles, stockLabel,
  type Account, type CartItem, type Catalog, type Guide, type Order, type Product, type ProductDetail, type ProductType, type User,
} from "./store-api";

type Intent = "cart" | "publish" | "account";
type Panel =
  | { kind: "product" | "guide"; id: string }
  | { kind: Intent }
  | { kind: "auth"; intent: Intent }
  | { kind: "receipt"; order: Order };

const emptyCatalog: Catalog = { categories: [], products: [] };
const emptyCart: { items: CartItem[]; key: string } = { items: [], key: "" };
const storageEvent = "sdelayka-storage";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(storageEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(storageEvent, callback);
  };
}

function parseStored<T>(raw: string | null, fallback: T): T {
  try { return raw === null ? fallback : JSON.parse(raw) as T; }
  catch { return fallback; }
}

function useStored<T>(key: string, fallback: T) {
  const snapshot = useSyncExternalStore(subscribeStorage, () => localStorage.getItem(key), () => null);
  const write = (update: (current: T) => T) => {
    localStorage.setItem(key, JSON.stringify(update(parseStored(localStorage.getItem(key), fallback))));
    window.dispatchEvent(new Event(storageEvent));
  };
  return [parseStored(snapshot, fallback), write] as const;
}

function Brand() {
  return <Link className="brand" href="/" aria-label="Сделайка — главная"><span><Flower2 size={26} strokeWidth={2.25} /></span>сделайка<span className="brand-period">.</span></Link>;
}

function RemotePanel<T>({ endpoint, children }: { endpoint: string; children: (data: T) => ReactNode }) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<T>(endpoint, { signal: controller.signal }).then(setData).catch((issue) => {
      if (!controller.signal.aborted) setError(errorMessage(issue));
    });
    return () => controller.abort();
  }, [endpoint]);
  if (error) return <PanelMessage title="Не удалось открыть"><p role="alert">{error}</p></PanelMessage>;
  return data ? children(data) : <PanelMessage title="Загружаем…" />;
}

function ProductCard({ product, favorite, inCart, own, onFavorite, onOpen, onAdd }: {
  product: Product; favorite: boolean; inCart: boolean; own: boolean;
  onFavorite: () => void; onOpen: () => void; onAdd: () => void;
}) {
  const soldOut = product.stock === 0;
  return (
    <article className="product-card">
      <div className={`card-photo ${product.categoryId}`}>
        <a href={`?product=${product.id}`} aria-label={`Открыть товар: ${product.title}`} onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onOpen();
        }}><ProductPhoto product={product} sizes="(max-width: 520px) 90vw, (max-width: 950px) 46vw, 23vw" /></a>
        <span className={`product-kind ${product.type}`}>{productLabels[product.type]}</span>
        <button className={`favorite ${favorite ? "is-favorite" : ""}`} type="button" aria-pressed={favorite}
          aria-label={`${favorite ? "Убрать из избранного" : "Добавить в избранное"}: ${product.title}`} onClick={onFavorite}>
          <Heart size={18} />
        </button>
      </div>
      <div className="card-content">
        <p className="card-meta">{product.category}{product.stock === null
          ? <span><Clock3 size={14} />{product.duration}</span>
          : <span className={`stock-label ${soldOut ? "out-of-stock" : ""}`}>{stockLabel(product.stock)}</span>}</p>
        <h3><button className="card-title" onClick={onOpen}>{product.title}</button></h3>
        <p className="card-author">{product.author}</p>
        <div className="card-footer">
          <strong>{rubles(product.price)}</strong>
          <button type="button" className={`quick-add ${inCart ? "in-cart" : ""}`} disabled={soldOut && !own && !inCart}
            aria-label={`${own ? "Открыть карточку" : inCart ? "Открыть корзину с товаром" : soldOut ? "Продано" : "В корзину"}: ${product.title}`}
            onClick={own ? onOpen : onAdd}>
            {own ? <ArrowUpRight size={19} /> : inCart ? <ShoppingBag size={18} /> : <Plus size={21} />}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function Storefront() {
  const [catalog, setCatalog] = useState<Catalog>(emptyCatalog);
  const [catalogError, setCatalogError] = useState("");
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [format, setFormat] = useState<ProductType | "all">("all");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [toast, setToast] = useState("");
  const [favorites, setFavorites] = useStored<string[]>("sdelayka-favorites", []);
  const [cart, setCart] = useStored("sdelayka-cart", emptyCart);
  const search = useRef<HTMLInputElement>(null);
  const catalogSection = useRef<HTMLElement>(null);

  function loadCatalog(signal?: AbortSignal) {
    return api<Catalog>("/catalog", { signal }).then((data) => {
      setCatalog(data);
      setCatalogError("");
    }).catch((issue) => {
      if (!signal?.aborted) setCatalogError(errorMessage(issue));
    }).finally(() => {
      if (!signal?.aborted) setLoading(false);
    });
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadCatalog(controller.signal);
    api<{ user: User | null }>("/session", { signal: controller.signal }).then(({ user }) => setUser(user)).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const restore = () => {
      const id = new URLSearchParams(location.search).get("product");
      setPanel(id ? { kind: "product", id } : null);
    };
    const id = new URLSearchParams(location.search).get("product");
    if (id) requestAnimationFrame(restore);
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(timeout);
  }, [toast]);

  function open(next: Panel | null) {
    const url = new URL(location.href);
    const id = next?.kind === "product" ? next.id : null;
    if (id) url.searchParams.set("product", id);
    else url.searchParams.delete("product");
    if (url.href !== location.href) history.replaceState(history.state, "", url);
    setPanel(next);
  }

  function goCatalog(type: ProductType | "all" = "all", onlyFavorites = false, focus = false) {
    setFormat(type);
    setCategory("");
    setFavoritesOnly(onlyFavorites);
    if (!focus) setQuery("");
    catalogSection.current?.scrollIntoView({ block: "start" });
    if (focus) search.current?.focus({ preventScroll: true });
  }

  function needUser(intent: Intent) {
    open(user ? { kind: intent } : { kind: "auth", intent });
  }

  function changeQuantity(productId: string, quantity: number) {
    setCart((current) => ({
      key: crypto.randomUUID(),
      items: quantity === 0
        ? current.items.filter((item) => item.productId !== productId)
        : current.items.some((item) => item.productId === productId)
          ? current.items.map((item) => item.productId === productId ? { productId, quantity } : item)
          : [...current.items, { productId, quantity }],
    }));
  }

  function addProduct(product: Product, openCart = false) {
    if (cart.items.some((item) => item.productId === product.id)) {
      open({ kind: "cart" });
      return;
    }
    if (product.stock === 0) return;
    if (cart.items.length >= 30) {
      open({ kind: "cart" });
      setToast("В корзине может быть до 30 разных товаров");
      return;
    }
    changeQuantity(product.id, 1);
    if (openCart) open({ kind: "cart" });
    else setToast("Товар добавлен в корзину");
  }

  function publish(product: Product) {
    setCatalog((current) => ({ ...current, products: [product, ...current.products.filter((item) => item.id !== product.id)] }));
    setFormat(product.type === "finished" ? "finished" : "all");
    setCategory("");
    setQuery("");
    setFavoritesOnly(false);
    setToast("Работа опубликована");
    open({ kind: "product", id: product.id });
  }

  const productsById = new Map(catalog.products.map((product) => [product.id, product]));
  const lines = cart.items.flatMap(({ productId, quantity }) => {
    const product = productsById.get(productId);
    return product ? [{ product, quantity }] : [];
  });
  const cartCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const filtered = catalog.products.filter((product) => {
    const haystack = `${product.title} ${product.category} ${product.description} ${product.author}`.toLocaleLowerCase("ru");
    return (format === "all" || product.type === format) && (!category || category === product.categoryId)
      && (!favoritesOnly || favorites.includes(product.id)) && haystack.includes(query.trim().toLocaleLowerCase("ru"));
  });

  function renderPanel(active: Panel) {
    switch (active.kind) {
      case "product":
        return <RemotePanel<ProductDetail> key={active.id} endpoint={`/products/${encodeURIComponent(active.id)}`}>{(detail) => (
          <ProductPanel detail={detail} onProduct={(id) => open({ kind: "product", id })}
            own={user?.id === detail.product.authorId} inCart={cart.items.some((item) => item.productId === detail.product.id)}
            add={() => addProduct(detail.product, true)} read={() => open({ kind: "guide", id: detail.product.id })} />
        )}</RemotePanel>;
      case "auth":
        return <AuthPanel intent={active.intent} onSignedIn={(account) => { setUser(account); open({ kind: active.intent }); }} />;
      case "publish":
        return user && <PublishPanel categories={catalog.categories} products={catalog.products} user={user} onPublished={publish} />;
      case "cart":
        return (loading || catalogError) && cart.items.length > 0
          ? <PanelMessage title="Корзина"><p>{loading ? "Загружаем товары…" : catalogError}</p></PanelMessage>
          : <CartPanel lines={lines} user={user} requestKey={cart.key} change={changeQuantity} signIn={() => needUser("cart")}
            close={() => { open(null); goCatalog(); }} onAvailabilityError={() => void loadCatalog()} onOrder={(order) => {
              setCart((current) => current.key === cart.key ? emptyCart : current);
              void loadCatalog();
              open({ kind: "receipt", order });
            }} />;
      case "account":
        return user && <RemotePanel<Account> endpoint="/account">{(account) => (
          <AccountPanel account={account} user={user} publish={() => open({ kind: "publish" })}
            openProduct={(id) => open({ kind: "product", id })} read={(id) => open({ kind: "guide", id })}
            signOut={async () => { await api("/logout", { method: "POST" }); setUser(null); open(null); }} />
        )}</RemotePanel>;
      case "guide":
        return <RemotePanel<Guide> key={active.id} endpoint={`/guides/${encodeURIComponent(active.id)}`}>{(guide) => <GuidePanel instruction={guide} />}</RemotePanel>;
      case "receipt":
        return <ReceiptPanel order={active.order} openAccount={() => needUser("account")} />;
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="shell header-layout">
          <Brand />
          <nav aria-label="Основная навигация">
            <button className={format !== "guide" && !favoritesOnly ? "nav-current" : ""} onClick={() => goCatalog()}>Каталог</button>
            <button className={format === "guide" && !favoritesOnly ? "nav-current" : ""} onClick={() => goCatalog("guide")}>Инструкции</button>
            <button onClick={() => needUser("publish")}>Стать автором</button>
          </nav>
          <div className="header-actions">
            <button className="icon-button" aria-label="Поиск по каталогу" onClick={() => goCatalog("all", false, true)}><Search size={21} /></button>
            <button className={`icon-button ${favoritesOnly ? "active-icon" : ""}`} aria-label="Избранное" aria-pressed={favoritesOnly} onClick={() => goCatalog("all", !favoritesOnly)}><Heart size={21} /></button>
            <button className="icon-button" aria-label={user ? "Личный кабинет" : "Войти"} onClick={() => needUser("account")}><UserRound size={21} /></button>
            <button className="icon-button bag-button" aria-label={cartCount ? `Корзина, товаров: ${cartCount}` : "Корзина"} onClick={() => open({ kind: "cart" })}>
              <ShoppingBag size={21} />{cartCount > 0 && <span>{cartCount}</span>}
            </button>
          </div>
        </div>
      </header>

      <main className="shell">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-label"><Sparkles size={16} /> Маркет для творчества</p>
            <h1 id="hero-title">Сделай это<br />своими руками<span>.</span></h1>
            <p className="hero-text">Выбери идею, а материалы и пошаговая инструкция уже ждут тебя в наборе.</p>
            <div className="hero-actions">
              <button className="button primary" onClick={() => goCatalog("kit")}>Выбрать набор <ArrowRight size={19} /></button>
              <button className="text-button hero-author" onClick={() => needUser("publish")}>Стать автором <ArrowUpRight size={17} /></button>
            </div>
          </div>
          <div className="hero-visual">
            <Image src="/crafts/hero.webp" alt="Руки мастерицы лепят глиняную тарелочку на сиреневом столе" fill sizes="(max-width: 740px) 94vw, 50vw" unoptimized loading="eager" fetchPriority="high" />
            <button className="hero-product" onClick={() => open({ kind: "product", id: "clay-dishes" })}>
              <span className="hero-product-icon"><Flower2 size={23} /></span>
              <span><strong>Тарелочки из глины</strong><small>Набор для лепки</small></span><ArrowUpRight size={18} />
            </button>
          </div>
        </section>

        <section className="catalog" id="catalog" ref={catalogSection} aria-labelledby="catalog-title">
          <div className="section-heading">
            <div>
              <h2 id="catalog-title">{favoritesOnly ? "Избранное" : "Каталог"}</h2>
              <p>{favoritesOnly ? "Работы, к которым хочется вернуться" : "Наборы, инструкции и готовые работы мастеров"}</p>
            </div>
            <div className="search-field">
              <Search size={19} aria-hidden="true" />
              <input ref={search} value={query} type="search" aria-label="Искать по каталогу" placeholder="Поиск по каталогу" onChange={(event) => setQuery(event.target.value)} />
              {query && <button aria-label="Очистить поиск" onClick={() => setQuery("")}><X size={15} /></button>}
            </div>
          </div>
          <div className="catalog-filter">
            <div className="format-filters" aria-label="Формат товара" role="group">
              <button aria-pressed={format === "all"} onClick={() => setFormat("all")}><LayoutGrid size={16} /> Все работы</button>
              <button aria-pressed={format === "kit"} onClick={() => setFormat("kit")}><Package size={17} /> Наборы</button>
              <button aria-pressed={format === "guide"} onClick={() => setFormat("guide")}><BookOpen size={17} /> Инструкции</button>
              <button aria-pressed={format === "finished"} onClick={() => setFormat("finished")}><Gift size={17} /> Готовые изделия</button>
            </div>
            <label className="category-filter">
              <span className="sr-only">Категория</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">Все категории</option>
                {catalog.categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
              </select>
            </label>
          </div>
          {loading && <p className="catalog-message" role="status">Загружаем работы…</p>}
          {catalogError && <div className="catalog-message" role="alert"><p>{catalogError}</p><button className="button secondary" onClick={() => { setLoading(true); void loadCatalog(); }}>Повторить</button></div>}
          {!loading && !catalogError && filtered.length === 0 && <div className="catalog-message">
            <p>{favoritesOnly && !favorites.length ? "Нажми на сердечко в карточке, чтобы сохранить работу." : "По выбранным условиям ничего не нашлось."}</p>
            <button className="button secondary" onClick={() => goCatalog()}>Показать весь каталог</button>
          </div>}
          <div className="product-grid">
            {filtered.map((product) => <ProductCard key={product.id} product={product} favorite={favorites.includes(product.id)}
              inCart={cart.items.some((item) => item.productId === product.id)} own={user?.id === product.authorId}
              onOpen={() => open({ kind: "product", id: product.id })} onAdd={() => addProduct(product)}
              onFavorite={() => setFavorites((current) => current.includes(product.id) ? current.filter((id) => id !== product.id) : [...current, product.id])} />)}
          </div>
        </section>

        <section className="creator-band" aria-labelledby="creator-title">
          <span className="creator-icon"><PencilLine size={30} strokeWidth={1.6} /></span>
          <div><h2 id="creator-title">Есть что показать?</h2><p>Выставь готовое изделие, добавь инструкцию или собери набор для продажи.</p></div>
          <button className="button primary" onClick={() => needUser("publish")}>Стать автором <ArrowUpRight size={18} /></button>
        </section>
      </main>

      <footer className="site-footer shell">
        <Brand /><p>Магазин работ независимых авторов</p>
        <button className="text-button" onClick={() => goCatalog()}>Каталог <ArrowUpRight size={16} /></button>
      </footer>

      {panel && <Dialog key={panel.kind} drawer={panel.kind === "cart"} close={() => open(null)}>{renderPanel(panel)}</Dialog>}
      <div className={`toast ${toast ? "visible" : ""}`} role="status">{toast}</div>
    </>
  );
}
