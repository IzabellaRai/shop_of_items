CREATE TABLE products_next (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  type TEXT NOT NULL CHECK (type IN ('kit', 'guide', 'finished')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  duration TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  materials TEXT NOT NULL,
  guide TEXT NOT NULL,
  image_url TEXT NOT NULL,
  image_type TEXT,
  image BLOB,
  related_id TEXT REFERENCES products_next(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  stock INTEGER CHECK (
    (type = 'finished' AND stock IS NOT NULL AND stock >= 0)
    OR (type IN ('kit', 'guide') AND stock IS NULL)
  )
) STRICT;

INSERT INTO products_next (
  id, user_id, category_id, type, title, description, price, duration, difficulty, materials,
  guide, image_url, image_type, image, related_id, created_at
)
SELECT id, user_id, category_id, type, title, description, price, duration, difficulty, materials,
       guide, image_url, image_type, image, related_id, created_at
FROM products
ORDER BY rowid;

DROP TABLE products;
ALTER TABLE products_next RENAME TO products;
