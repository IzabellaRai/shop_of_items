const categories = [
  ["clay", "Лепка"],
  ["embroidery", "Вышивка"],
  ["candles", "Свечи"],
  ["macrame", "Макраме"],
];

const authors = [
  ["studio-clay", "Маша Орлова"],
  ["studio-thread", "Лера Соколова"],
  ["studio-wax", "Аня Мельник"],
  ["studio-knot", "Оля Ветрова"],
];

const products = [
  {
    id: "clay-dishes", author: "studio-clay", category: "clay", type: "kit",
    title: "Тарелочки из глины", price: 1890, duration: "1,5 часа", difficulty: "Для новичков", image: "clay",
    description: "Слепите пару фигурных тарелочек для украшений. Глина застывает на воздухе, а цвет и форму можно выбрать самим.",
    materials: ["Самозатвердевающая глина", "Стеки для лепки", "Акриловые краски и кисть", "Защитный лак"],
    guide: "1. Разомните глину и раскатайте пласт толщиной около 6 мм.\n2. Вырежьте форму и защипните края пальцами.\n3. Высушите изделие по инструкции на упаковке глины, затем покрасьте и покройте лаком. Используйте тарелочки для украшений.",
    related: "clay-guide",
  },
  {
    id: "wildflowers", author: "studio-thread", category: "embroidery", type: "kit",
    title: "Полевые цветы", price: 1490, duration: "2 часа", difficulty: "Для новичков", image: "embroidery",
    description: "Вышейте веточку полевых цветов на льне. Схема подскажет, где менять цвет и какой стежок делать.",
    materials: ["Пяльцы 15 см", "Лён с нанесённой схемой", "Мулине пяти оттенков", "Игла для вышивки"],
    guide: "1. Натяните лён на пяльцы.\n2. Вышейте зелёные стебли швом «назад иголку».\n3. Добавьте лепестки отдельными петлями и закрепите нити с изнанки.",
    related: "embroidery-guide",
  },
  {
    id: "soy-candles", author: "studio-wax", category: "candles", type: "kit",
    title: "Свечи из соевого воска", price: 2190, duration: "1 час", difficulty: "Для новичков", image: "candles",
    description: "Сделайте две свечи в стеклянных стаканах. В наборе две ёмкости и всё, чтобы закрепить фитили и залить воск.",
    materials: ["Соевый воск", "Два термостойких стакана", "Два фитиля с держателями", "Аромамасло для свечей"],
    guide: "1. Закрепите фитиль по центру сухого термостойкого стакана.\n2. Растопите воск на водяной бане и введите аромат по температуре и дозировке на упаковке.\n3. Залейте, дайте воску застыть и подрежьте фитиль. Горящую свечу держите под присмотром.",
  },
  {
    id: "macrame-panel", author: "studio-knot", category: "macrame", type: "kit",
    title: "Панно в технике макраме", price: 1690, duration: "2,5 часа", difficulty: "Средний уровень", image: "macrame",
    description: "Сплетите небольшое настенное панно из хлопкового шнура. В схеме показаны узлы и порядок рядов.",
    materials: ["Хлопковый шнур", "Деревянная планка", "Схема узлов"],
    guide: "1. Разрежьте шнур на 12 отрезков по метру и закрепите их на планке.\n2. Пройдите первый ряд квадратными узлами.\n3. Сместите следующий ряд на две нити, а в конце расчешите и подровняйте бахрому.",
  },
  {
    id: "clay-guide", author: "studio-clay", category: "clay", type: "guide",
    title: "Инструкция по лепке тарелочек", price: 390, duration: "1,5 часа", difficulty: "Для новичков", image: "clay",
    description: "Пошаговая инструкция по лепке фигурных тарелочек. Подойдёт, если глина уже есть дома.",
    materials: ["Самозатвердевающая глина", "Скалка", "Вода", "Акриловые краски", "Защитный лак"],
    guide: "1. Разомните глину и раскатайте пласт толщиной около 6 мм.\n2. Вырежьте форму, смочите край и соберите его в волны пальцами.\n3. Дождитесь высыхания согласно инструкции на упаковке, покрасьте и покройте лаком. Используйте тарелочки для украшений.",
    related: "clay-dishes",
  },
  {
    id: "embroidery-guide", author: "studio-thread", category: "embroidery", type: "guide",
    title: "Инструкция по вышивке цветов", price: 490, duration: "2 часа", difficulty: "Для новичков", image: "embroidery",
    description: "Вышейте полевые цветы на любой светлой ткани. В инструкции описаны три стежка и как их сочетать.",
    materials: ["Светлый лён", "Пяльцы", "Игла", "Мулине"],
    guide: "1. Перенесите рисунок на ткань: нарисуйте три веточки с бутонами.\n2. Вышейте стебли швом «назад иголку».\n3. Добавьте лепестки отдельными петлями, а в серединках цветов сделайте французские узелки.",
    related: "wildflowers",
  },
  {
    id: "lavender-ring-dish", author: "studio-clay", category: "clay", type: "finished",
    title: "Тарелочка для колец «Астра»", price: 1290, image: "finished-dish", stock: 3,
    description: "Готовая сиреневая тарелочка с волнистым краем и рельефным жёлтым цветком. Диаметр 11 см. Подойдёт для колец и серёжек.",
    materials: ["Керамика", "Глазурь"],
  },
  {
    id: "cotton-wall-hanging", author: "studio-knot", category: "macrame", type: "finished",
    title: "Панно «Хлопок»", price: 2490, image: "finished-panel", stock: 2,
    description: "Настенное панно ручной работы из молочного хлопкового шнура. Размер 28 × 44 см. Петля для подвеса уже закреплена на деревянной планке.",
    materials: ["Хлопковый шнур", "Деревянная планка"],
  },
];

export function seed(db) {
  const putCategory = db.prepare("INSERT OR IGNORE INTO categories VALUES (?, ?)");
  const putAuthor = db.prepare("INSERT OR IGNORE INTO users VALUES (?, ?, ?, '')");
  const putProduct = db.prepare(`
    INSERT OR IGNORE INTO products (
      id, user_id, category_id, type, title, description, price,
      duration, difficulty, materials, guide, image_url, stock, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01T00:00:00.000Z')
  `);
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const category of categories) putCategory.run(...category);
    for (const [id, name] of authors) putAuthor.run(id, name, `${id}@example.invalid`);
    for (const product of products) {
      putProduct.run(
        product.id, product.author, product.category, product.type, product.title, product.description, product.price,
        product.duration ?? "", product.difficulty ?? "", JSON.stringify(product.materials), product.guide ?? "",
        `/crafts/${product.image}.webp`, product.stock ?? null,
      );
    }
    const relate = db.prepare("UPDATE products SET related_id = ? WHERE id = ? AND related_id IS NULL");
    for (const { id, related } of products) if (related) relate.run(related, id);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
