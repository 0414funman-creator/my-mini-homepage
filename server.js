
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "data");
const IMAGE_DIR = path.join(DATA_DIR, "images");
const DATA_FILE = path.join(DATA_DIR, "site-data.json");

fs.mkdirSync(IMAGE_DIR, { recursive: true });

app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(IMAGE_DIR));

function defaultData() {
  return {
    background: {
      type: "color",
      value: "#e8e4df",
      repeat: true
    },
    photos: []
  };
}

function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return defaultData();
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return defaultData();
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || "";

  if (!header.startsWith("Basic ")) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Scrapbook Admin"');
    return res.status(401).send("관리자 인증이 필요합니다.");
  }

  let decoded;

  try {
    decoded = Buffer.from(header.slice(6), "base64").toString();
  } catch {
    return res.status(401).send("인증 실패");
  }

  const separator = decoded.indexOf(":");
  const username = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);

  if (
    username !== "admin" ||
    !process.env.ADMIN_PASSWORD ||
    password !== process.env.ADMIN_PASSWORD
  ) {
    return res.status(401).send("비밀번호가 틀렸습니다.");
  }

  next();
}

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 30 * 1024 * 1024,
    files: 30
  },
  fileFilter: (req, file, cb) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif"
    ];

    if (!allowed.includes(file.mimetype)) {
      return cb(new Error("JPG, PNG, WEBP, GIF 이미지만 업로드할 수 있습니다."));
    }

    cb(null, true);
  }
});

function saveUploadedImages(files, startIndex = 0) {
  const saved = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const extMap = {
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
      "image/gif": ".gif"
    };

    const filename = crypto.randomUUID() + extMap[file.mimetype];
    fs.writeFileSync(path.join(IMAGE_DIR, filename), file.buffer);

    saved.push({
      id: crypto.randomUUID(),
      src: "/uploads/" + filename,
      x: 8 + ((startIndex + i) % 5) * 7,
      y: 10 + Math.floor((startIndex + i) / 5) * 10,
      width: 240,
      rotation: Math.floor(Math.random() * 9) - 4,
      z: Date.now() + i
    });
  }

  return saved;
}

function safeDeleteImage(src) {
  if (typeof src !== "string" || !src.startsWith("/uploads/")) return;

  const filename = path.basename(src);
  const filePath = path.join(IMAGE_DIR, filename);

  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

// 공개 데이터
app.get("/api/site-data", (req, res) => {
  res.json(readData());
});

// 일반 방문자 사진 업로드
const attempts = new Map();

app.post("/api/upload", upload.array("photos", 30), (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const previous = attempts.get(ip);

  if (previous && now - previous.time < 10 * 60 * 1000 && previous.count >= 10) {
    return res.status(429).json({
      error: "잠시 후 다시 시도해 주세요."
    });
  }

  const password = req.body.password || "";
  const expected = process.env.UPLOAD_PASSWORD || "";

  if (!expected || password !== expected) {
    const count = previous && now - previous.time < 10 * 60 * 1000
      ? previous.count + 1
      : 1;

    attempts.set(ip, { time: now, count });

    return res.status(403).json({
      error: "비밀번호가 틀렸습니다."
    });
  }

  if (!req.files || req.files.length === 0) {
    return res.status(400).json({
      error: "사진을 선택해 주세요."
    });
  }

  try {
    const data = readData();
    const newPhotos = saveUploadedImages(
      req.files,
      data.photos.length
    );

    data.photos.push(...newPhotos);
    saveData(data);

    attempts.delete(ip);

    res.json({
      success: true,
      count: newPhotos.length
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "사진 저장에 실패했습니다." });
  }
});

// 관리자 페이지
app.get("/admin", requireAdmin, (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// 관리자 사진 업로드
app.post(
  "/api/admin/photos",
  requireAdmin,
  upload.array("photos", 30),
  (req, res) => {
    try {
      const data = readData();
      const photos = saveUploadedImages(req.files || [], data.photos.length);
      data.photos.push(...photos);
      saveData(data);
      res.json({ success: true, photos });
    } catch (error) {
      res.status(500).json({ error: "업로드 실패" });
    }
  }
);

// 관리자 배경 이미지 업로드
app.post(
  "/api/admin/background",
  requireAdmin,
  upload.single("background"),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "배경 이미지를 선택해 주세요." });
    }

    const images = saveUploadedImages([req.file]);
    const data = readData();

    if (data.background.type === "image") {
      safeDeleteImage(data.background.value);
    }

    data.background = {
      type: "image",
      value: images[0].src,
      repeat: true
    };

    saveData(data);
    res.json({ success: true });
  }
);

// 관리자 배경 색상 변경
app.post("/api/admin/background-color", requireAdmin, (req, res) => {
  const { color } = req.body;

  if (!/^#[0-9a-fA-F]{6}$/.test(color || "")) {
    return res.status(400).json({ error: "올바른 색상 코드가 아닙니다." });
  }

  const data = readData();

  if (data.background.type === "image") {
    safeDeleteImage(data.background.value);
  }

  data.background = {
    type: "color",
    value: color,
    repeat: true
  };

  saveData(data);
  res.json({ success: true });
});

// 관리자 배경 초기화
app.delete("/api/admin/background", requireAdmin, (req, res) => {
  const data = readData();

  if (data.background.type === "image") {
    safeDeleteImage(data.background.value);
  }

  data.background = {
    type: "color",
    value: "#e8e4df",
    repeat: true
  };

  saveData(data);
  res.json({ success: true });
});

// 사진 위치와 크기 저장
app.put("/api/admin/layout", requireAdmin, (req, res) => {
  const { photos } = req.body;

  if (!Array.isArray(photos)) {
    return res.status(400).json({ error: "잘못된 데이터입니다." });
  }

  const data = readData();
  const existing = new Map(data.photos.map(photo => [photo.id, photo]));

  for (const updated of photos) {
    const photo = existing.get(updated.id);
    if (!photo) continue;

    for (const key of ["x", "y", "width", "rotation", "z"]) {
      const value = Number(updated[key]);

      if (Number.isFinite(value)) {
        photo[key] = Math.max(-10000, Math.min(10000, value));
      }
    }
  }

  saveData(data);
  res.json({ success: true });
});

// 관리자 사진 삭제
app.delete("/api/admin/photos/:id", requireAdmin, (req, res) => {
  const data = readData();
  const photo = data.photos.find(p => p.id === req.params.id);

  if (!photo) {
    return res.status(404).json({ error: "사진을 찾을 수 없습니다." });
  }

  safeDeleteImage(photo.src);
  data.photos = data.photos.filter(p => p.id !== req.params.id);
  saveData(data);

  res.json({ success: true });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.use((error, req, res, next) => {
  console.error(error);

  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: "사진이 너무 크거나 업로드 제한을 초과했습니다."
    });
  }

  res.status(400).json({
    error: error.message || "요청을 처리하지 못했습니다."
  });
});

app.listen(PORT, () => {
  console.log("Scrapbook server running on port " + PORT);
});



