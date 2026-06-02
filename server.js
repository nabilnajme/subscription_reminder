const fs = require("fs");
const http = require("http");
const path = require("path");

const PORT = 3000;
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "subscriptions.json");

const MIME_TYPES = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
};

ensureDataFile();

const server = http.createServer(async (request, response) => {
  if (request.url === "/api/subscriptions" && request.method === "GET") {
    sendJson(response, readSubscriptions());
    return;
  }

  if (request.url === "/api/subscriptions" && request.method === "PUT") {
    try {
      const subscriptions = await readRequestJson(request);
      writeSubscriptions(sanitizeSubscriptions(subscriptions));
      sendJson(response, readSubscriptions());
    } catch {
      sendJson(response, { error: "Invalid subscription data" }, 400);
    }
    return;
  }

  serveStatic(request, response);
});

server.listen(PORT, () => {
  console.log(`Subscription Tracker running at http://localhost:${PORT}`);
});

function serveStatic(request, response) {
  const urlPath = request.url === "/" ? "/index.html" : request.url;
  const requestedPath = path.normalize(path.join(ROOT, decodeURIComponent(urlPath)));

  if (!requestedPath.startsWith(ROOT)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(requestedPath, (error, content) => {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    const contentType = MIME_TYPES[path.extname(requestedPath)] || "text/plain";
    response.writeHead(200, { "Content-Type": contentType });
    response.end(content);
  });
}

function readRequestJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;

      if (body.length > 1_000_000) {
        reject(new Error("Request too large"));
      }
    });

    request.on("end", () => {
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function readSubscriptions() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeSubscriptions(subscriptions) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(subscriptions, null, 2));
}

function ensureDataFile() {
  if (!fs.existsSync(DATA_FILE)) {
    writeSubscriptions([]);
  }
}

function sanitizeSubscriptions(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      id: String(item.id || `${Date.now()}-${Math.random()}`),
      name: String(item.name || "").trim(),
      finalDate: String(item.finalDate || ""),
      price: item.price === null || item.price === "" ? null : Number(item.price),
      notes: String(item.notes || "").trim(),
      createdAt: String(item.createdAt || new Date().toISOString()),
    }))
    .filter((item) => item.name && /^\d{4}-\d{2}-\d{2}$/.test(item.finalDate));
}

function sendJson(response, data, statusCode = 200) {
  response.writeHead(statusCode, { "Content-Type": "application/json" });
  response.end(JSON.stringify(data));
}
