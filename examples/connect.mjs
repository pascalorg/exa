// Local reference host. For SaaS, use your own authenticated tenant, user and
// session IDs, an isolated worker and durable encrypted storage per job.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { apply, createExport, googleContacts, preview } from "@pascal-app/exa-tools";

const assets = new Map(
  await Promise.all(
    ["connect.html", "connect.css", "connect.js"].map(async (name) => [
      "/" + name,
      await readFile(new URL(name, import.meta.url)),
    ]),
  ),
);
const lifetime = 30 * 60 * 1000;
const limit = 8 * 1024 * 1024;
const random = () => randomBytes(32).toString("base64url");
const googleEnabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);

function clear(session) {
  session.generation = (session.generation ?? 0) + 1;
  clearTimeout(session.timer);
  session.job?.cancel(session.owner);
  session.job = undefined;
  session.receipt = undefined;
  session.verified = false;
  session.mode = undefined;
  session.records.clear();
}

// A provider would confirm this challenge in its own session. The example
// uses synthetic records only, including settings and nested custom fields.
function simulated(session) {
  return createExport({
    owner: session.owner,
    source: "demo.people",
    expected: 3,
    routes: [
      {
        kind: "archive",
        async read() {
          return { type: "unavailable" };
        },
      },
      {
        kind: "api",
        async read({ cursor }) {
          if (cursor && !session.verified)
            return { type: "owner", action: "mfa" };
          const rows = cursor
            ? [{ id: "3", name: "Alex Rivera", settings: { locale: "en-US" } }]
            : [
                { id: "1", name: "Kim Lee", settings: { locale: "ko-KR" } },
                {
                  id: "2",
                  name: "Camille Petit",
                  settings: { locale: "fr-FR" },
                },
              ];
          return {
            type: "page",
            account: "sample",
            format: "json",
            body: JSON.stringify(rows),
            next: cursor ? null : "page2",
          };
        },
      },
    ],
  });
}
function fileExport(session, format, body, id) {
  return createExport({
    owner: session.owner,
    source: "shared.file",
    recipe: { id },
    routes: [
      {
        kind: "archive",
        async read() {
          return { type: "page", account: "upload", format, body, next: null };
        },
      },
    ],
  });
}
async function drive(session, task) {
  const job = session.job;
  const status = await task;
  if (job === session.job && status.phase === "waiting") {
    const delay = Math.min(
      2147483647,
      Math.max(1, status.retryAt - Date.now()),
    );
    session.timer = setTimeout(
      () => void drive(session, job.agent.advance()),
      delay,
    );
  }
}
function view(session) {
  const { mode, job, owner, receipt } = session;
  const status = job?.agent.status();
  const result = { googleEnabled, mode, status, receipt };
  if (status?.phase === "review" && !receipt) {
    const plan = preview(job.archive(owner), "local-demo.contacts.v1");
    result.review = {
      approval: plan.approval,
      fields: Object.keys(plan.outputSchema),
    };
  }
  return result;
}

export function connectionServer() {
  const sessions = new Map();
  const expire = setInterval(() => {
    for (const [key, s] of sessions)
      if (Date.now() >= s.until) {
        clear(s);
        sessions.delete(key);
      }
  }, 60000).unref();
  const server = createServer(async (req, res) => {
    res.setHeader("cache-control", "no-store");
    res.setHeader(
      "content-security-policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
    );
    res.setHeader("referrer-policy", "no-referrer");
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("cross-origin-resource-policy", "same-origin");
    const send = (code, data, type = "text/plain") => {
      res.writeHead(code, { "content-type": type + "; charset=utf-8" });
      res.end(data);
    };
    const json = (data) => send(200, JSON.stringify(data), "application/json");
    const redirect = (path) => {
      res.writeHead(303, { location: path });
      res.end();
    };
    try {
      const host = "127.0.0.1:" + server.address().port;
      const origin = "http://" + host;
      if (
        req.headers.host !== host ||
        !req.url.startsWith("/") ||
        req.url.startsWith("//")
      )
        return send(403, "Invalid host");
      const url = new URL(req.url, origin);
      if (url.origin !== origin) return send(403, "Invalid origin");
      const path = url.pathname;
      const get = req.method === "GET";
      const cookie = "exa_" + server.address().port;
      let key = req.headers.cookie
        ?.split(/;\s*/)
        .find((v) => v.startsWith(cookie + "="))
        ?.slice(cookie.length + 1);
      let session = sessions.get(key);
      if (session && session.until <= Date.now()) {
        clear(session);
        sessions.delete(key);
        session = undefined;
      }
      if (get && path === "/") {
        if (!session) {
          if (sessions.size >= 32) return send(429, "Try again later");
          key = random();
          session = {
            owner: { tenant: "local", user: random() },
            until: Date.now() + lifetime,
            records: new Map(),
          };
          sessions.set(key, session);
          res.setHeader(
            "set-cookie",
            cookie +
              "=" +
              key +
              "; HttpOnly; SameSite=Lax; Path=/; Max-Age=1800",
          );
        }
        return send(200, assets.get("/connect.html"), "text/html");
      }
      if (!session) return send(401, "Session expired");
      const { owner, job, generation } = session;
      if (get && ["/connect.css", "/connect.js"].includes(path))
        return send(
          200,
          assets.get(path),
          path.endsWith("css") ? "text/css" : "text/javascript",
        );
      if (get && path === "/callback" && session.mode === "google" && job) {
        try {
          await drive(session, job.callback(owner, key, url));
          return redirect("/");
        } catch {
          return redirect("/?error=authorization");
        }
      }
      if (get && path === "/status") return json(view(session));
      if (get && path === "/archive" && job) {
        res.setHeader(
          "content-disposition",
          'attachment; filename="export.exa.json"',
        );
        return json(job.archive(owner));
      }
      if (
        req.method !== "POST" ||
        req.headers.origin !== origin ||
        req.headers["x-exa-action"] !== "owner"
      )
        return send(403, "Invalid request");
      if (path === "/clear") {
        clear(session);
        return json(view(session));
      }
      if (session.busy) return send(409, "In progress");
      session.busy = true;
      try {
        if (path === "/start" && !job) {
          const mode = url.searchParams.get("mode");
          if (mode === "demo") session.job = simulated(session);
          else if (mode === "google" && googleEnabled)
            session.job = googleContacts({
              owner,
              clientId: process.env.GOOGLE_CLIENT_ID,
              clientSecret: process.env.GOOGLE_CLIENT_SECRET,
              redirectUri: origin + "/callback",
            });
          else if (mode === "file") {
            const format = url.searchParams.get("format");
            const id = url.searchParams.get("id") || "id";
            if (!["json", "csv", "html"].includes(format))
              return send(400, "Unsupported format");
            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > limit) return send(413, "File too large");
              chunks.push(chunk);
            }
            if (
              !sessions.has(key) ||
              session.until <= Date.now() ||
              generation !== session.generation
            )
              return send(401, "Expired");
            const body = new TextDecoder("utf8", { fatal: true }).decode(
              Buffer.concat(chunks),
            );
            session.job = fileExport(session, format, body, id);
          } else return send(400, "Unknown source");
          session.mode = mode;
          await drive(session, session.job.agent.advance());
        } else if (path === "/verify" && job && session.mode === "demo") {
          session.verified = true;
          await drive(session, job.resume(owner));
        } else if (path === "/authorize" && job && session.mode === "google") {
          return json({ location: (await job.authorize(owner, key)).href });
        } else if (path === "/import" && job && !session.receipt) {
          const approval = req.headers["x-exa-approval"];
          const records = new Map();
          const receipt = await apply(
            job.archive(owner),
            {
              target: "local-demo.contacts.v1",
              async put({ key, data }) {
                records.set(key, data);
                return "created";
              },
            },
            approval,
          );
          if (job !== session.job) return send(409, "Job cancelled");
          session.records = records;
          session.receipt = receipt;
        } else return send(409, "Wrong job state");
        return json(view(session));
      } finally {
        session.busy = false;
      }
    } catch {
      send(400, "Action unavailable");
    }
  });
  server.on("close", () => {
    clearInterval(expire);
    for (const s of sessions.values()) clear(s);
    sessions.clear();
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = connectionServer();
  server.listen(Number(process.env.PORT || 4328), "127.0.0.1", () => {
    console.log("EXA is ready at http://127.0.0.1:" + server.address().port);
  });
}
