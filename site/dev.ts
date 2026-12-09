// `markengine dev`: builds the site into `.markengine/dev`, serves it, and
// rebuilds when a page, a static file or the config changes; open pages
// reload through server-sent events. A rebuild is the whole site: 1,000
// pages build in about a second, so there is nothing to cache yet.

import { watch, type FSWatcher } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type Server, type ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { build, type BuildResult } from "./build";
import { CONFIG_FILE } from "./config";

export interface DevOptions {
  port?: number;
  host?: string;
  /** Called after every build, to print its diagnostics. */
  onBuild?: (result: BuildResult) => void;
}

export interface DevServer {
  server: Server;
  /** Where the site is served, base URL included. */
  url: string;
  /** Resolves after the next rebuild finishes; for tests. */
  rebuilt: () => Promise<BuildResult>;
  close: () => Promise<void>;
}

const EVENTS = "/__markengine/events";
const RELOAD = `<script>new EventSource("${EVENTS}").onmessage = () => location.reload();</script>`;
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

/** Builds `root`, serves it and rebuilds on change until `close`. */
export async function dev(root: string, options: DevOptions = {}): Promise<DevServer> {
  const overrides = { outDir: join(".markengine", "dev") };
  let result = await build(root, overrides);
  options.onBuild?.(result);
  const clients = new Set<ServerResponse>();
  let waiting: ((result: BuildResult) => void)[] = [];
  let running: Promise<void> | undefined;
  let again = false;

  const rebuild = (): void => {
    if (running) {
      again = true;
      return;
    }
    running = (async () => {
      do {
        again = false;
        result = await build(root, overrides).catch((error: unknown) => {
          process.stderr.write(`markengine: ${error instanceof Error ? error.message : String(error)}\n`);
          return result;
        });
      } while (again);
      options.onBuild?.(result);
      for (const client of clients) client.write("data: reload\n\n");
      for (const resolveWait of waiting) resolveWait(result);
      waiting = [];
      running = undefined;
    })();
  };

  let timer: NodeJS.Timeout | undefined;
  const changed = (): void => {
    clearTimeout(timer);
    timer = setTimeout(rebuild, 50);
  };
  const watchers: FSWatcher[] = [
    watch(result.config.docsDir, { recursive: true }, changed),
    watch(resolve(root), (_event, name) => name === CONFIG_FILE && changed()),
  ];
  try {
    watchers.push(watch(result.config.staticDir, { recursive: true }, changed));
  } catch {
    // No static folder.
  }

  const server = createServer((request, response) => {
    let path: string;
    try {
      path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (path === EVENTS) {
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
      response.write(": connected\n\n");
      clients.add(response);
      request.on("close", () => clients.delete(response));
      return;
    }
    void send(response, result.config.outDir, result.config.baseUrl, path);
  });
  await new Promise<void>((done) => server.listen(options.port ?? 3000, options.host ?? "127.0.0.1", done));

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : options.port;
  return {
    server,
    url: `http://${options.host ?? "127.0.0.1"}:${port}${result.config.baseUrl}`,
    rebuilt: () => new Promise((done) => waiting.push(done)),
    close: async () => {
      clearTimeout(timer);
      for (const watcher of watchers) watcher.close();
      for (const client of clients) client.end();
      await running;
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
}

/** The built file for `path`, `index.html` for a folder, the reload script in every page. */
async function send(response: ServerResponse, outDir: string, baseUrl: string, path: string): Promise<void> {
  if (!path.startsWith(baseUrl)) {
    response.writeHead(302, { location: baseUrl });
    response.end();
    return;
  }
  let file = resolve(outDir, `.${path.slice(baseUrl.length - 1)}`);
  if (file !== outDir && !file.startsWith(outDir + sep)) {
    response.writeHead(403).end();
    return;
  }
  if (path.endsWith("/")) file = join(file, "index.html");
  const found = await readFile(file).catch(() => undefined);
  if (!found && extname(file) === "" && (await readFile(join(file, "index.html")).catch(() => undefined))) {
    response.writeHead(301, { location: `${path}/` });
    response.end();
    return;
  }
  const body = found ?? (await readFile(join(outDir, "404.html")).catch(() => undefined));
  const type = found ? (TYPES[extname(file)] ?? "application/octet-stream") : "text/html; charset=utf-8";
  response.writeHead(found ? 200 : 404, { "content-type": type, "cache-control": "no-store" });
  if (!body) {
    response.end(`<p>Nothing here.</p>${RELOAD}`);
    return;
  }
  response.end(type.startsWith("text/html") ? body.toString("utf8").replace(/<\/body>|$/, `${RELOAD}$&`) : body);
}
