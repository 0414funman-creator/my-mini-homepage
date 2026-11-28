
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

const PUBLIC_DIR = path.join(__dirname, "public");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "uploads");
const META_FILE = path.join(UPLOAD_DIR, "site-data.json");

fs.mkdirSync(PUBLIC_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.json());
app.use(express.static(PUBLIC_DIR));
app.use("/uploads", express.static(UPLOAD_DIR));

function readData() {
  try {
    return JSON.parse(fs.readFileSync(META_FILE, "utf8"));
  } catch {
    return { background: null, photos: [] };
  }
}

function saveData(data) {
  fs.writeFileSync(META_FILE, JSON.stringify(data, null, 2));
}

function deleteUpload(filename) {
  if (!filename) return;

  const safeName = path.basename(filename);
  const filePath = path.join(UPLOAD_DIR, safeName);

  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function adminAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [type, encoded] = header.split(" ");

  if (type === "Basic" && encoded) {
    try {
      const decoded = Buffer.from(encoded, "base64").toString();
      const separator = decoded.indexOf(":");
      const username = decoded.slice(0, separator);
      const password = decoded.slice(separator + 1);

      if (
        username === "admin" &&
        ADMIN_PASSWORD &&
        password === ADMIN_PASSWORD
      ) {
        return next();
      }
    } catch {}
  }

  res.set("WWW-Authenticate", 'Basic realm="Homepage Admin"');
  return res.status(401).send("관리자 로그인이 필요합니다.");
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, crypto.randomUUID() + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];

    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("JPG, PNG, WebP 이미지만 업로드할 수 있습니다."));
    }
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.get("/admin", adminAuth, (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "admin.html"));
});

app.get("/api/site-data", (req, res) => {
  const data = readData();
  res.json({
    background: data.background,
    photos: data.photos
  });
});

app.post("/api/admin/background", adminAuth, upload.single("image"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "이미지를 선택해 주세요." });
  }

  const data = readData();
  deleteUpload(data.background);

  data.background = req.file.filename;
  saveData(data);

  res.json({ success: true, background: data.background });
});

app.delete("/api/admin/background", adminAuth, (req, res) => {
  const data = readData();

  deleteUpload(data.background);
  data.background = null;

  saveData(data);
  res.json({ success: true });
});

app.post("/api/admin/photos", adminAuth, upload.array("images", 20), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: "사진을 선택해 주세요." });
  }

  const data = readData();

  for (const file of req.files) {
    data.photos.unshift({
      id: crypto.randomUUID(),
      filename: file.filename,
      uploadedAt: new Date().toISOString()
    });
  }

  saveData(data);
  res.json({ success: true, photos: data.photos });
});

app.delete("/api/admin/photos/:id", adminAuth, (req, res) => {
  const data = readData();
  const photo = data.photos.find(item => item.id === req.params.id);

  if (!photo) {
    return res.status(404).json({ error: "사진을 찾을 수 없습니다." });
  }

  deleteUpload(photo.filename);
  data.photos = data.photos.filter(item => item.id !== req.params.id);

  saveData(data);
  res.json({ success: true });
});

app.get("/privacy", (req, res) => {
  res.send("이 홈페이지는 사진과 배경 이미지를 표시하는 개인 홈페이지입니다.");
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(400).json({
    error: err.message || "요청을 처리할 수 없습니다."
  });
});

app.listen(PORT, () => {
  console.log(`Homepage server running on port ${PORT}`);
});
