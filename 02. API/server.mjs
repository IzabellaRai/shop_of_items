import { openDatabase } from "../03. DB/database.mjs";
import { createShopServer } from "./http.mjs";

const host = process.env.SHOP_API_HOST || "127.0.0.1";
const port = Number(process.env.SHOP_API_PORT || 3001);
const db = openDatabase();
const server = createShopServer(db, { origin: process.env.SHOP_ORIGIN });
server.listen(port, host, () => {
  console.log(`API: http://${host}:${port}/api/health`);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => server.close(() => db.close()));
}
