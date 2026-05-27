var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_url = require("url");
var import_vite = require("vite");
var import_genai = require("@google/genai");
var import_multer = __toESM(require("multer"), 1);
var import_meta = {};
var __dirname = import_path.default.dirname((0, import_url.fileURLToPath)(import_meta.url));
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json({ limit: "50mb" }));
app.use(import_express.default.urlencoded({ limit: "50mb", extended: true }));
var upload = (0, import_multer.default)({ storage: import_multer.default.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
var ai = new import_genai.GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
async function parseGamesWithGemini(buffer, mimeType) {
  const prompt = `
    Analyze this image of betting games. Extract the games into a JSON array of objects.
    Each object must matching the specified responseSchema.
    If hours are not provided, default to '18:00'. If league is not stated, infer it.
  `;
  const imagePart = {
    inlineData: {
      mimeType,
      data: buffer.toString("base64")
    }
  };
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: [
      prompt,
      imagePart
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: import_genai.Type.ARRAY,
        items: {
          type: import_genai.Type.OBJECT,
          properties: {
            homeTeam: { type: import_genai.Type.STRING },
            awayTeam: { type: import_genai.Type.STRING },
            league: { type: import_genai.Type.STRING, description: "Sport league, e.g. Copa Libertadores, Brasileir\xE3o S\xE9rie A, Champions League, etc." },
            time: { type: import_genai.Type.STRING, description: "Time of match, e.g., '18:00' or '21:30'" },
            odds: {
              type: import_genai.Type.OBJECT,
              properties: {
                homeWins: { type: import_genai.Type.NUMBER },
                draw: { type: import_genai.Type.NUMBER },
                awayWins: { type: import_genai.Type.NUMBER }
              },
              required: ["homeWins", "draw", "awayWins"]
            }
          },
          required: ["homeTeam", "awayTeam", "league", "time", "odds"]
        }
      }
    }
  });
  const text = response.text;
  if (!text) {
    throw new Error("No text returned from Gemini");
  }
  return JSON.parse(text);
}
app.post("/api/parse-games", upload.single("image"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No image uploaded" });
  }
  try {
    const matches = await parseGamesWithGemini(req.file.buffer, req.file.mimetype);
    res.json({ matches });
  } catch (error) {
    console.error("Gemini Parsing Error (File):", error);
    res.status(500).json({ error: "Failed to parse games from image" });
  }
});
app.post("/api/parse-games-base64", async (req, res) => {
  const { base64 } = req.body;
  if (!base64 || typeof base64 !== "string") {
    return res.status(400).json({ error: "No base64 data provided" });
  }
  try {
    const parts = base64.split(";base64,");
    if (parts.length !== 2) throw new Error("Invalid base64 string");
    const mimeType = parts[0].split(":")[1] || "image/jpeg";
    const buffer = Buffer.from(parts[1], "base64");
    const matches = await parseGamesWithGemini(buffer, mimeType);
    res.json({ matches });
  } catch (error) {
    console.error("Gemini Parsing Error (Base64):", error);
    res.status(500).json({ error: "Failed to parse games from image base64" });
  }
});
app.post("/api/parse-games-url", async (req, res) => {
  const { url } = req.body;
  if (!url) {
    return res.status(400).json({ error: "No URL provided" });
  }
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Failed to fetch image from URL");
    const buffer = Buffer.from(await response.arrayBuffer());
    const mimeType = response.headers.get("content-type") || "image/jpeg";
    const matches = await parseGamesWithGemini(buffer, mimeType);
    res.json({ matches });
  } catch (error) {
    console.error("Gemini Parsing Error (URL):", error);
    res.status(500).json({ error: "Failed to parse games from image URL" });
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(__dirname, "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.use((err, req, res, next) => {
    if (err) {
      console.error("Global Express Error:", err);
      res.status(err.status || 500).json({ error: err.message || "Internal Server Error" });
    } else {
      next();
    }
  });
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
