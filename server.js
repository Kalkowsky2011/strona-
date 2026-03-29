const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const CONFIG_PATH = path.join(DATA_DIR, "config.json");
const USERS_PATH = path.join(DATA_DIR, "users.json");
const sessions = new Map();

const DEFAULT_CONFIG = {
  streamerName: "TwojNick",
  tagline: "Streamer gamingowy, community first, regularne live i nagrody dla aktywnych widzow.",
  avatarUrl: "https://images.unsplash.com/photo-1527980965255-d3b416303d12?auto=format&fit=crop&w=500&q=80",
  bannerUrl: "https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=1400&q=80",
  about: "Siema. Tu wrzucasz kilka zdan o sobie, klimacie streamow, grach i tym, dlaczego widz ma zostac na dluzej.",
  donationDescription: "Jesli chcesz wesprzec kanal, tu ustawiasz swoj link do donejtow i krotka informacje dla widzow.",
  donationUrl: "https://example.com/donate",
  contactEmail: "kontakt@example.com",
  contactDescription: "Masz propozycje wspolpracy, sponsorowany material albo pytanie biznesowe? Napisz bezposrednio na maila.",
  dailyReward: 25,
  twitchClientId: "",
  twitchRedirectUri: "http://localhost:3000/",
  nextStreamTitle: "",
  nextStreamDateTime: "",
  nextStreamCancelled: false,
  nextStreamPostponed: false,
  nextStreamPostponedTo: "",
  cancelledStreams: [],
  socials: {
    Twitch: "https://twitch.tv/twojnick",
    YouTube: "https://youtube.com/@twojnick",
    TikTok: "https://tiktok.com/@twojnick",
    Instagram: "https://instagram.com/twojnick",
    Discord: "https://discord.gg/twojnick",
    Kick: "https://kick.com/twojnick"
  },
  schedule: [
    { day: "Poniedzialek", time: "19:00", description: "Rankedy i chill start tygodnia" },
    { day: "Sroda", time: "20:00", description: "Just chatting + community games" },
    { day: "Piatek", time: "21:00", description: "Main stream, event i sklep punktow" },
    { day: "Niedziela", time: "18:00", description: "Luzny stream i Q&A" }
  ],
  gear: [
    { name: "PC", details: "Wpisz swoj zestaw komputerowy" },
    { name: "Mikrofon", details: "Model mikrofonu" },
    { name: "Kamera", details: "Model kamerki" },
    { name: "Sluchawki", details: "Model sluchawek" }
  ],
  shop: [
    { name: "Wyroznienie na streamie", price: 100, description: "Twoj nick pojawi sie w specjalnej sekcji podczas live." },
    { name: "Piosenka na streamie", price: 250, description: "Jedna dedykowana piosenka odpalona podczas streamu." },
    { name: "1v1 z widzem", price: 500, description: "Krotka wspolna gra lub mecz ze streamerem." },
    { name: "Ranga Discord", price: 800, description: "Specjalna rola dla aktywnych widzow." }
  ]
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

bootstrapDataFiles();

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);

    if (request.method === "GET" && requestUrl.pathname === "/api/public-config") {
      return sendJson(response, 200, readConfig());
    }

    if (request.method === "GET" && requestUrl.pathname === "/api/admin/session") {
      const admin = getAuthenticatedAdmin(request);
      return sendJson(response, 200, { authenticated: Boolean(admin), username: admin?.username || null });
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/admin/login") {
      const body = await readJsonBody(request);
      return handleAdminLogin(body, response);
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/admin/logout") {
      clearAdminSession(request, response);
      return sendJson(response, 200, { ok: true });
    }

    if (requestUrl.pathname.startsWith("/api/admin/")) {
      const admin = getAuthenticatedAdmin(request);
      if (!admin) return sendJson(response, 401, { error: "Unauthorized" });
      if (admin.username !== getAdminUsername()) return sendJson(response, 403, { error: "Forbidden" });

      if (request.method === "GET" && requestUrl.pathname === "/api/admin/config") {
        return sendJson(response, 200, readConfig());
      }

      if (request.method === "PUT" && requestUrl.pathname === "/api/admin/config") {
        const body = await readJsonBody(request);
        const merged = mergeConfig(DEFAULT_CONFIG, body);
        writeJson(CONFIG_PATH, merged);
        return sendJson(response, 200, { ok: true, config: merged });
      }
    }

    return serveStatic(requestUrl.pathname, response);
  } catch (error) {
    console.error(error);
    return sendJson(response, 500, { error: "Server error" });
  }
});

server.listen(PORT, () => {
  console.log(`Streamer Hub działa na http://localhost:${PORT}`);
});

function bootstrapDataFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(CONFIG_PATH)) writeJson(CONFIG_PATH, DEFAULT_CONFIG);
  if (!fs.existsSync(USERS_PATH)) writeJson(USERS_PATH, {});
}

function handleAdminLogin(body, response) {
  const username = String(body?.username || "").trim();
  const password = String(body?.password || "");

  if (username !== getAdminUsername() || !verifyAdminPassword(password)) {
    return sendJson(response, 401, { error: "Niepoprawny login lub haslo." });
  }

  const sessionId = crypto.randomBytes(32).toString("hex");
  sessions.set(sessionId, {
    username,
    createdAt: Date.now()
  });

  const cookieParts = [
    `admin_session=${sessionId}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${60 * 60 * 12}`
  ];

  response.setHeader("Set-Cookie", cookieParts.join("; "));
  return sendJson(response, 200, { ok: true, username });
}

function getAuthenticatedAdmin(request) {
  const cookies = parseCookies(request.headers.cookie || "");
  const sessionId = cookies.admin_session;
  if (!sessionId) return null;
  return sessions.get(sessionId) || null;
}

function clearAdminSession(request, response) {
  const cookies = parseCookies(request.headers.cookie || "");
  if (cookies.admin_session) {
    sessions.delete(cookies.admin_session);
  }
  response.setHeader("Set-Cookie", "admin_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0");
}

function serveStatic(requestPath, response) {
  let normalizedPath = requestPath;
  if (normalizedPath === "/") normalizedPath = "/index.html";
  if (normalizedPath === "/admin") normalizedPath = "/admin.html";

  const safePath = path.normalize(normalizedPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(ROOT, safePath);

  if (!filePath.startsWith(ROOT)) {
    response.writeHead(403);
    response.end("403 Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500, {
        "Content-Type": "text/plain; charset=utf-8"
      });
      response.end(error.code === "ENOENT" ? "404 Not Found" : "500 Server Error");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream"
    });
    response.end(data);
  });
}

function readConfig() {
  return mergeConfig(DEFAULT_CONFIG, readJson(CONFIG_PATH, DEFAULT_CONFIG));
}

function mergeConfig(base, override) {
  return {
    ...structuredClone(base),
    ...override,
    socials: { ...base.socials, ...(override.socials || {}) },
    cancelledStreams: Array.isArray(override.cancelledStreams) ? override.cancelledStreams : base.cancelledStreams,
    schedule: Array.isArray(override.schedule) ? override.schedule : base.schedule,
    gear: Array.isArray(override.gear) ? override.gear : base.gear,
    shop: Array.isArray(override.shop) ? override.shop : base.shop
  };
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf8");
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error("Request body too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function parseCookies(cookieHeader) {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((acc, part) => {
      const separatorIndex = part.indexOf("=");
      const key = separatorIndex >= 0 ? part.slice(0, separatorIndex) : part;
      const value = separatorIndex >= 0 ? part.slice(separatorIndex + 1) : "";
      acc[key] = decodeURIComponent(value);
      return acc;
    }, {});
}

function getAdminUsername() {
  return process.env.ADMIN_USERNAME || "MaksymilianKalka";
}

function getAdminPasswordHash() {
  const fallbackHash = "8f7527746c7a43bd0563318a83ca08ae:9c802bfc86eb5729038c75cdd6fd9a47affdebcc495b52dcb774d8c117f1ee1756e7f82451e034b1045cef10045d5757b82b27b21bbcd654bfbb765efc3ce159";
  return process.env.ADMIN_PASSWORD_HASH || fallbackHash;
}

function verifyAdminPassword(password) {
  const [salt, expectedHash] = getAdminPasswordHash().split(":");
  if (!salt || !expectedHash) return false;
  const actualHash = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(actualHash, "hex"), Buffer.from(expectedHash, "hex"));
}
