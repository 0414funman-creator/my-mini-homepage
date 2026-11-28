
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

app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(UPLOAD_DIR));

const defaultSettings = {
  title: "AFTER DARK",
  subtitle: "A PERSONAL ARCHIVE & JOURNAL",
  introTitle: "IN MY OWN UNIVERSE",
  introText: "개인적인 기록과 사진을 모아두는 작은 공간입니다.\nWelcome to my personal archive.",
  profileText: "PERSONAL ARCHIVE\nA collection of photographs, memories and moments.",
  notes: ["Personal Archive", "Photographs", "Memories"],
  links: [
    { name: "ABOUT ME", url: "#about" },
    { name: "PHOTO ARCHIVE", url: "#gallery" },
    { name: "HOME", url: "/" }
  ]
};

const defaultSections = [
  { id: "banner", type: "banner", title: "BANNER", content: "" },
  { id: "about", type: "about", title: "WELCOME TO MY WORLD", content: "" },
  { id: "gallery", type: "gallery", title: "PHOTO ARCHIVE", content: "" },
  { id: "profile", type: "profile", title: "PROFILE", content: "" },
  { id: "notes", type: "notes", title: "RECENT NOTES", content: "" },
  { id: "links", type: "links", title: "LINKS", content: "" }
];

function readData() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));

    return {
      background: data.background || null,
      photos: Array.isArray(data.photos) ? data.photos : [],
      settings: { ...defaultSettings, ...(data.settings || {}) },
      sections: Array.isArray(data.sections)
        ? data.sections
        : defaultSections.map(section => ({ ...section }))
    };
  } catch {
    return {
      background: null,
      photos: [],
      settings: { ...defaultSettings },
      sections: defaultSections.map(section => ({ ...section }))
    };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function deleteFile(filename) {
  if (!filename) return;
  const safeName = path.basename(filename);
  const filePath = path.join(UPLOAD_DIR, safeName);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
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
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error("JPG, PNG, WebP 이미지만 업로드할 수 있습니다."));
  }
});

app.get("/", (req, res) => {
  res.sendFile(HOME_FILE);
});

app.get("/api/site-data", (req, res) => {
  res.json(readData());
});

/* 관리자 페이지 */

app.get("/admin", requireAdmin, (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Homepage Admin</title>
<style>
*{box-sizing:border-box}
body{margin:0;padding:20px;background:#21151b;color:#eee;font-family:Arial,sans-serif}
main{max-width:850px;margin:auto}
h1{font-family:Georgia,serif;letter-spacing:3px;font-weight:normal}
.panel{background:#eee5df;color:#291d22;padding:22px;margin:20px 0}
h2{font-size:15px;font-weight:normal;letter-spacing:2px;border-bottom:1px solid #baaeb0;padding-bottom:12px}
label{display:block;margin-top:16px;font-size:13px}
input,textarea,select{display:block;width:100%;padding:11px;margin-top:7px;border:1px solid #b8a9ac;background:white;color:#241b1e;font:14px Arial}
textarea{min-height:85px;resize:vertical}
button{background:#6d263e;color:white;border:0;padding:11px 14px;margin:8px 5px 5px 0;cursor:pointer}
button:hover{background:#8b3652}
.danger{background:#8b3030}
.secondary{background:#62515a}
.section-item{background:#fff;padding:15px;margin:12px 0;border:1px solid #cbbdc0}
.section-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.section-head strong{font-size:14px}
.section-buttons{display:flex;gap:4px;flex-wrap:wrap}
.section-buttons button{margin:3px;padding:8px 10px}
.small{font-size:12px;color:#76656b}
.photos{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.photo{background:white;padding:7px}
.photo img{width:100%;aspect-ratio:1;object-fit:cover}
.photo button{width:100%;margin:8px 0 0}
.status{font-size:13px;color:#6d263e}
a{color:#eee}
@media(max-width:500px){
  .photos{grid-template-columns:repeat(2,1fr)}
  body{padding:10px}
  .panel{padding:15px}
}
</style>
</head>
<body>
<main>
<h1>MY HOMEPAGE ADMIN</h1>
<p>PERSONAL ARCHIVE MANAGEMENT</p>

<section class="panel">
<h2>01. HOMEPAGE TEXT</h2>

<label>메인 제목</label>
<input id="title">

<label>메인 부제목</label>
<input id="subtitle">

<label>소개 제목</label>
<input id="introTitle">

<label>소개 문구</label>
<textarea id="introText"></textarea>

<label>프로필 문구</label>
<textarea id="profileText"></textarea>

<label>최근 게시물 (한 줄에 하나씩)</label>
<textarea id="notes"></textarea>

<label>링크 (한 줄에 하나씩: 이름 | 주소)</label>
<textarea id="links"></textarea>

<button onclick="saveSettings()">문구 및 링크 저장</button>
<p class="status" id="settingsStatus"></p>
</section>

<section class="panel">
<h2>02. SECTION MANAGER</h2>
<p class="small">홈페이지에 표시할 영역을 관리하세요. 삭제한 기본 영역은 다시 추가할 수 있습니다.</p>

<div id="sectionList"></div>

<h3>기본 영역 다시 추가</h3>
<select id="restoreSection">
<option value="">추가할 영역 선택</option>
<option value="banner">BANNER</option>
<option value="about">ABOUT</option>
<option value="gallery">GALLERY</option>
<option value="profile">PROFILE</option>
<option value="notes">RECENT NOTES</option>
<option value="links">LINKS</option>
</select>
<button onclick="restoreSection()">선택한 영역 추가</button>

<h3>새로운 영역 만들기</h3>
<label>영역 제목</label>
<input id="customTitle" placeholder="예: MY FAVORITE">

<label>영역 내용</label>
<textarea id="customContent" placeholder="원하는 내용을 입력하세요."></textarea>
<button onclick="addCustomSection()">새 영역 만들기</button>

<button onclick="saveSections()">영역 구성 저장</button>
<p class="status" id="sectionStatus"></p>
</section>

<section class="panel">
<h2>03. BACKGROUND IMAGE</h2>
<p>홈페이지 배경으로 사용할 사진을 선택하세요.</p>
<input type="file" id="bgFile" accept="image/jpeg,image/png,image/webp">
<button onclick="uploadBackground()">배경사진 적용</button>
<button onclick="deleteBackground()">기본 배경으로 복원</button>
<p class="status" id="bgStatus"></p>
</section>

<section class="panel">
<h2>04. PHOTO GALLERY</h2>
<p>사진을 여러 장 선택해서 업로드할 수 있습니다. 한 장당 최대 8MB입니다.</p>
<input type="file" id="photoFiles" accept="image/jpeg,image/png,image/webp" multiple>
<button onclick="uploadPhotos()">사진 업로드</button>
<p class="status" id="photoStatus"></p>
<h2>UPLOADED PHOTOS</h2>
<div class="photos" id="photos"></div>
</section>

<p><a href="/">홈페이지 보기 ↗</a></p>
</main>

<script>
let sections = [];

const sectionNames = {
  banner:"BANNER",
  about:"ABOUT",
  gallery:"GALLERY",
  profile:"PROFILE",
  notes:"RECENT NOTES",
  links:"LINKS"
};

async function loadAdmin(){
  const response = await fetch("/api/site-data");
  const data = await response.json();
  const s = data.settings || {};

  ["title","subtitle","introTitle","introText","profileText"].forEach(id=>{
    document.getElementById(id).value = s[id] || "";
  });

  document.getElementById("notes").value = (s.notes || []).join("\\n");
  document.getElementById("links").value = (s.links || [])
    .map(link=>link.name+" | "+link.url).join("\\n");

  sections = data.sections || [];
  renderSections();
  loadPhotos();
}

function renderSections(){
  const list = document.getElementById("sectionList");
  list.innerHTML = "";

  if(!sections.length){
    list.textContent = "현재 등록된 영역이 없습니다.";
  }

  sections.forEach((section,index)=>{
    const item = document.createElement("div");
    item.className = "section-item";

    const head = document.createElement("div");
    head.className = "section-head";

    const name = document.createElement("strong");
    name.textContent = section.title || sectionNames[section.type] || "CUSTOM";

    const buttons = document.createElement("div");
    buttons.className = "section-buttons";

    const up = document.createElement("button");
    up.textContent = "↑";
    up.disabled = index === 0;
    up.onclick = ()=>moveSection(index,-1);

    const down = document.createElement("button");
    down.textContent = "↓";
    down.disabled = index === sections.length-1;
    down.onclick = ()=>moveSection(index,1);

    const remove = document.createElement("button");
    remove.textContent = "삭제";
    remove.className = "danger";
    remove.onclick = ()=>removeSection(index);

    buttons.append(up,down,remove);
    head.append(name,buttons);
    item.append(head);

    const titleLabel = document.createElement("label");
    titleLabel.textContent = "영역 제목";

    const titleInput = document.createElement("input");
    titleInput.value = section.title || "";
    titleInput.onchange = ()=>{section.title=titleInput.value;};

    item.append(titleLabel,titleInput);

    if(section.type === "custom"){
      const contentLabel = document.createElement("label");
      contentLabel.textContent = "영역 내용";

      const contentInput = document.createElement("textarea");
      contentInput.value = section.content || "";
      contentInput.onchange = ()=>{section.content=contentInput.value;};

      item.append(contentLabel,contentInput);
    }

    const type = document.createElement("p");
    type.className = "small";
    type.textContent = "종류: " + (sectionNames[section.type] || "CUSTOM");
    item.append(type);

    list.append(item);
  });
}

function moveSection(index,direction){
  const target = index + direction;
  if(target < 0 || target >= sections.length)return;

  const temp = sections[index];
  sections[index] = sections[target];
  sections[target] = temp;
  renderSections();
}

function removeSection(index){
  if(!confirm("이 영역을 홈페이지에서 삭제할까요?"))return;
  sections.splice(index,1);
  renderSections();
}

function restoreSection(){
  const type = document.getElementById("restoreSection").value;
  if(!type){alert("추가할 영역을 선택하세요.");return;}

  if(sections.some(section=>section.type===type)){
    alert("이미 홈페이지에 있는 영역입니다.");
    return;
  }

  sections.push({
    id:type,
    type:type,
    title:sectionNames[type],
    content:""
  });

  document.getElementById("restoreSection").value="";
  renderSections();
}

function addCustomSection(){
  const title = document.getElementById("customTitle").value.trim();
  const content = document.getElementById("customContent").value.trim();

  if(!title){alert("영역 제목을 입력하세요.");return;}

  sections.push({
    id:"custom-"+Date.now(),
    type:"custom",
    title:title,
    content:content
  });

  document.getElementById("customTitle").value="";
  document.getElementById("customContent").value="";
  renderSections();
}

async function saveSections(){
  const response = await fetch("/api/admin/sections",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({sections}),
    credentials:"same-origin"
  });

  document.getElementById("sectionStatus").textContent =
    response.ok ? "영역 구성을 저장했습니다." : "저장에 실패했습니다.";
}

async function saveSettings(){
  const links = document.getElementById("links").value
    .split("\\n")
    .map(line=>{
      const parts=line.split("|");
      return {
        name:(parts[0] || "").trim(),
        url:(parts.slice(1).join("|") || "").trim()
      };
    })
    .filter(link=>{
      const url=link.url.toLowerCase();
      return link.name && (
        url.startsWith("http://") ||
        url.startsWith("https://") ||
        link.url.startsWith("#") ||
        link.url.startsWith("/")
      );
    });

  const settings = {
    title:document.getElementById("title").value,
    subtitle:document.getElementById("subtitle").value,
    introTitle:document.getElementById("introTitle").value,
    introText:document.getElementById("introText").value,
    profileText:document.getElementById("profileText").value,
    notes:document.getElementById("notes").value.split("\\n").map(x=>x.trim()).filter(Boolean),
    links
  };

  const response = await fetch("/api/admin/settings",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(settings),
    credentials:"same-origin"
  });

  document.getElementById("settingsStatus").textContent =
    response.ok ? "저장 완료! 홈페이지를 새로고침하세요." : "저장에 실패했습니다.";
}

async function uploadBackground(){
  const file=document.getElementById("bgFile").files[0];
  if(!file){alert("배경사진을 선택해 주세요.");return;}
  const form=new FormData();
  form.append("image",file);
  const response=await fetch("/api/admin/background",{method:"POST",body:form,credentials:"same-origin"});
  document.getElementById("bgStatus").textContent=response.ok?"배경사진을 변경했습니다.":"업로드에 실패했습니다.";
}

async function deleteBackground(){
  if(!confirm("배경사진을 삭제하고 기본 배경으로 복원할까요?"))return;
  const response=await fetch("/api/admin/background",{method:"DELETE",credentials:"same-origin"});
  document.getElementById("bgStatus").textContent=response.ok?"기본 배경으로 복원했습니다.":"복원에 실패했습니다.";
}

async function uploadPhotos(){
  const files=document.getElementById("photoFiles").files;
  if(!files.length){alert("사진을 선택해 주세요.");return;}
  const form=new FormData();
  for(let i=0;i<files.length;i++)form.append("images",files[i]);
  const response=await fetch("/api/admin/photos",{method:"POST",body:form,credentials:"same-origin"});
  document.getElementById("photoStatus").textContent=response.ok?"사진을 업로드했습니다.":"업로드에 실패했습니다.";
  if(response.ok){document.getElementById("photoFiles").value="";loadPhotos();}
}

async function deletePhoto(id){
  if(!confirm("이 사진을 삭제할까요?"))return;
  const response=await fetch("/api/admin/photos/"+encodeURIComponent(id),{method:"DELETE",credentials:"same-origin"});
  if(response.ok)loadPhotos();
  else alert("삭제에 실패했습니다.");
}

async function loadPhotos(){
  const response=await fetch("/api/site-data");
  const data=await response.json();
  const container=document.getElementById("photos");
  container.innerHTML="";
  (data.photos||[]).forEach(photo=>{
    const item=document.createElement("div");
    item.className="photo";
    const img=document.createElement("img");
    img.src="/uploads/"+encodeURIComponent(photo.filename);
    const button=document.createElement("button");
    button.textContent="사진 삭제";
    button.onclick=()=>deletePhoto(photo.id);
    item.appendChild(img);
    item.appendChild(button);
    container.appendChild(item);
  });
}

loadAdmin();
</script>
</body>
</html>`);
});

/* 기존 문구 및 링크 저장 */

app.post("/api/admin/settings", requireAdmin, (req, res) => {
  const data = readData();
  const input = req.body || {};

  const cleanText = (value, max = 2000) =>
    typeof value === "string" ? value.slice(0, max) : "";

  const notes = Array.isArray(input.notes)
    ? input.notes.slice(0, 30).map(x => cleanText(x, 200)).filter(Boolean)
    : [];

  const links = Array.isArray(input.links)
    ? input.links.slice(0, 20).map(link => ({
        name: cleanText(link.name, 100),
        url: cleanText(link.url, 500)
      })).filter(link => {
        const url = link.url.toLowerCase();
        return link.name && (
          url.startsWith("http://") ||
          url.startsWith("https://") ||
          link.url.startsWith("#") ||
          link.url.startsWith("/")
        );
      })
    : [];

  data.settings = {
    title: cleanText(input.title, 100),
    subtitle: cleanText(input.subtitle, 200),
    introTitle: cleanText(input.introTitle, 200),
    introText: cleanText(input.introText),
    profileText: cleanText(input.profileText),
    notes,
    links
  };

  saveData(data);
  res.json({ success: true });
});

/* 영역 구성 저장 */

app.post("/api/admin/sections", requireAdmin, (req, res) => {
  const data = readData();
  const input = Array.isArray(req.body.sections) ? req.body.sections : [];

  if (input.length > 30) {
    return res.status(400).json({ error: "영역은 최대 30개까지 가능합니다." });
  }

  const allowedTypes = ["banner", "about", "gallery", "profile", "notes", "links", "custom"];

  data.sections = input.map(section => ({
    id: String(section.id || crypto.randomUUID()).slice(0, 100),
    type: allowedTypes.includes(section.type) ? section.type : "custom",
    title: String(section.title || "").slice(0, 100),
    content: String(section.content || "").slice(0, 3000)
  }));

  saveData(data);
  res.json({ success: true });
});

/* 배경사진 */

app.post("/api/admin/background", requireAdmin, upload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "배경사진을 선택해 주세요." });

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

/* 갤러리 사진 */

app.post("/api/admin/photos", requireAdmin, upload.array("images", 20), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: "사진을 선택해 주세요." });
  }

  const data = readData();
  req.files.forEach(file => {
    data.photos.unshift({ id: crypto.randomUUID(), filename: file.filename });
  });

  saveData(data);
  res.json({ success: true });
});

app.delete("/api/admin/photos/:id", requireAdmin, (req, res) => {
  const data = readData();
  const photo = data.photos.find(item => item.id === req.params.id);

  if (!photo) return res.status(404).json({ error: "사진을 찾을 수 없습니다." });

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


