// Smallest possible Chrome DevTools client: open a page, run code, take a picture.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const BINARY = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export async function openChrome() {
  const profile = mkdtempSync(path.join(tmpdir(), "render-"));
  const child = spawn(BINARY, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--ignore-gpu-blocklist", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const address = await new Promise((resolve, reject) => {
    let log = "";
    child.stderr.on("data", (d) => { log += d; const hit = log.match(/ws:\/\/\S+/); if (hit) resolve(hit[0]); });
    child.on("exit", () => reject(new Error(`Chrome did not start: ${log}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((resolve) => (socket.onopen = resolve));
  let id = 0;
  const open = new Map();
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data), call = open.get(m.id);
    if (!call) return;
    open.delete(m.id);
    m.error ? call.reject(new Error(m.error.message)) : call.resolve(m.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { open.set(++id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, sessionId })); });
  return {
    async page(url) {
      const { targetId } = await send("Target.createTarget", { url });
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      await send("Runtime.enable", {}, sessionId);
      return {
        async run(expression) {
          const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
          if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
          return r.result.value;
        },
      };
    },
    async close() {
      const gone = new Promise((resolve) => child.once("exit", resolve));
      send("Browser.close").catch(() => {});
      await Promise.race([gone, new Promise((resolve) => setTimeout(resolve, 5000))]);
      child.kill();
      socket.close();
      child.stderr.destroy(); // Chrome's crash handler outlives it and would keep this process waiting
      rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    },
  };
}
