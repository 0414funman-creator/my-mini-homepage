
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "uploads");
const DATA_FILE = path.join(UPLOAD_DIR, "site-data.json");
const HOME_FILE = path.join(__dirname, "index.html");

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.json());
app.use("/uploads", express.static(UPLOAD_DIR));

function readData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return { background: null, photos: [] };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function deleteFile(filename) {
  if (!filename) return;

  const safeName = path.basename(filename);
  const filePath = path.join(UPLOAD_DIR, safeName);

  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function requireAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) {
    return res.status(503).send("관리자 비밀번호가 설정되지 않았습니다.");
  }

  const header = req.headers.authorization || "";
  const parts = header.split(" ");

  if (parts.length === 2 && parts[0] === "Basic") {
    try {
      const decoded = Buffer.from(parts[1], "base64").toString("utf8");
      const separator = decoded.indexOf(":");
      const username = decoded.slice(0, separator);
      const password = decoded.slice(separator + 1);

      if (username === "admin" && password === ADMIN_PASSWORD) {
        return next();
      }
    } catch {}
  }

  res.set("WWW-Authenticate", 'Basic realm="My Homepage Admin"');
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
  res.sendFile(HOME_FILE);
});

app.get("/api/site-data", (req, res) => {
  const data = readData();
  res.json(data);
});

app.get("/admin", requireAdmin, (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Homepage Admin</title>
<style>
body{margin:0;padding:25px;background:#21151b;color:#eee;font-family:Arial,sans-serif}
main{max-width:750px;margin:auto}
h1{font-family:Georgia,serif;letter-spacing:3px;font-weight:normal}
.panel{background:#eee5df;color:#291d22;padding:22px;margin:20px 0}
h2{font-size:16px;font-weight:normal;letter-spacing:2px;border-bottom:1px solid #baaeb0;padding-bottom:12px}
button{background:#6d263e;color:white;border:0;padding:12px 16px;margin:5px;cursor:pointer}
input{display:block;margin:15px 0;max-width:100%}
.photos{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.photo{background:white;padding:7px}
.photo img{width:100%;aspect-ratio:1;object-fit:cover}
.photo button{width:100%;margin:8px 0 0}
a{color:#eee}
@media(max-width:500px){.photos{grid-template-columns:repeat(2,1fr)}}
</style>
</head>
<body>
<main>
<h1>MY HOMEPAGE ADMIN</h1>
<p>PERSONAL ARCHIVE MANAGEMENT</p>

<section class="panel">
<h2>01. BACKGROUND IMAGE</h2>
<p>홈페이지 배경으로 사용할 사진을 선택하세요.</p>
<input type="file" id="bgFile" accept="image/jpeg,image/png,image/webp">
<button onclick="uploadBackground()">배경사진 적용</button>
<button onclick="deleteBackground()">기본 배경으로 복원</button>
<p id="bgStatus"></p>
</section>

<section class="panel">
<h2>02. PHOTO GALLERY</h2>
<p>사진을 여러 장 선택해서 업로드할 수 있습니다. 한 장당 최대 8MB입니다.</p>
<input type="file" id="photoFiles" accept="image/jpeg,image/png,image/webp" multiple>
<button onclick="uploadPhotos()">사진 업로드</button>
<p id="photoStatus"></p>
<h2>UPLOADED PHOTOS</h2>
<div class="photos" id="photos"></div>
</section>

<p><a href="/">홈페이지 보기 ↗</a></p>
</main>

<script>
async function uploadBackground(){
  var file=document.getElementById("bgFile").files[0];
  if(!file){alert("배경사진을 선택해 주세요.");return;}
  var form=new FormData();
  form.append("image",file);
  var response=await fetch("/api/admin/background",{method:"POST",body:form,credentials:"same-origin"});
  var result=await response.json();
  document.getElementById("bgStatus").textContent=response.ok?"배경사진을 변경했습니다.":result.error;
}

async function deleteBackground(){
  if(!confirm("배경사진을 삭제하고 기본 배경으로 복원할까요?"))return;
  var response=await fetch("/api/admin/background",{method:"DELETE",credentials:"same-origin"});
  document.getElementById("bgStatus").textContent=response.ok?"기본 배경으로 복원했습니다.":"복원에 실패했습니다.";
}

async function uploadPhotos(){
  var files=document.getElementById("photoFiles").files;
  if(!files.length){alert("사진을 선택해 주세요.");return;}
  var form=new FormData();
  for(var i=0;i<files.length;i++)form.append("images",files[i]);
  var response=await fetch("/api/admin/photos",{method:"POST",body:form,credentials:"same-origin"});
  var result=await response.json();
  document.getElementById("photoStatus").textContent=response.ok?"사진을 업로드했습니다.":result.error;
  if(response.ok){document.getElementById("photoFiles").value="";loadPhotos();}
}

async function deletePhoto(id){
  if(!confirm("이 사진을 삭제할까요?"))return;
  var response=await fetch("/api/admin/photos/"+encodeURIComponent(id),{method:"DELETE",credentials:"same-origin"});
  if(response.ok)loadPhotos();
  else alert("삭제에 실패했습니다.");
}

async function loadPhotos(){
  var response=await fetch("/api/site-data");
  var data=await response.json();
  var container=document.getElementById("photos");
  container.innerHTML="";
  (data.photos||[]).forEach(function(photo){
    var item=document.createElement("div");
    item.className="photo";
    var img=document.createElement("img");
    img.src="/uploads/"+encodeURIComponent(photo.filename);
    var button=document.createElement("button");
    button.textContent="사진 삭제";
    button.onclick=function(){deletePhoto(photo.id);};
    item.appendChild(img);
    item.appendChild(button);
    container.appendChild(item);
  });
}
loadPhotos();
</script>
</body>
</html>`);
});

app.post("/api/admin/background", requireAdmin, upload.single("image"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "배경사진을 선택해 주세요." });
  }

  const data = readData();
  deleteFile(data.background);
  data.background = req.file.filename;
  saveData(data);

  res.json({ success: true });
});

app.delete("/api/admin/background", requireAdmin, (req, res) => {
  const data = readData();
  deleteFile(data.background);
  data.background = null;
  saveData(data);
  res.json({ success: true });
});

app.post("/api/admin/photos", requireAdmin, upload.array("images", 20), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: "사진을 선택해 주세요." });
  }

  const data = readData();

  req.files.forEach(file => {
    data.photos.unshift({
      id: crypto.randomUUID(),
      filename: file.filename
    });
  });

  saveData(data);
  res.json({ success: true });
});

app.delete("/api/admin/photos/:id", requireAdmin, (req, res) => {
  const data = readData();
  const photo = data.photos.find(item => item.id === req.params.id);

  if (!photo) {
    return res.status(404).json({ error: "사진을 찾을 수 없습니다." });
  }

  deleteFile(photo.filename);
  data.photos = data.photos.filter(item => item.id !== req.params.id);
  saveData(data);

  res.json({ success: true });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(400).json({ error: err.message || "요청을 처리할 수 없습니다." });
});

app.listen(PORT, () => {
  console.log("Homepage server running on port " + PORT);
});
