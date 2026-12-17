import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const mode = process.argv[2] === "start" ? "start" : "dev";
const port = process.env.SHOP_WEB_PORT || "3000";
const origin = process.env.SHOP_ORIGIN || `http://localhost:${port}`;
const env = { ...process.env, SHOP_ORIGIN: origin };
const cwd = fileURLToPath(new URL("../", import.meta.url));
const options = { cwd, env, stdio: "inherit" };
const processes = [
  spawn(process.execPath, ["02. API/server.mjs"], options),
  spawn(process.execPath, [
    "01. Frontend/shop-store/node_modules/next/dist/bin/next",
    mode, "01. Frontend/shop-store", "--hostname", "127.0.0.1", "--port", port,
  ], options),
];

function stop(code) {
  process.exitCode = code;
  for (const child of processes) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

for (const child of processes) {
  child.on("error", (error) => { console.error(error.message); stop(1); });
  child.on("exit", (code) => stop(process.exitCode ?? code ?? 0));
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));
