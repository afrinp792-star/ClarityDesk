const PROJECT_ID = "claritydesk-a8d03";
const API_KEY = "AIzaSyD2UdhPi9rvBAnTY1ndAnUTdC2oqUJi7o";
const FS_URL = "https://" + "firestore" + ".googleapis" + ".com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents";

let me = null, sub = "Physics", opStudentId = null;
let cfg = { mentorName: "ClarityDesk Mentor", liveSlot: "7:00 PM – 8:00 PM", price: 100, days: 15, email: "", opPin: "1234" };

// Helper: Convert plain JS object to Firestore REST format & back
function toFS(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "number") fields[k] = { integerValue: Math.floor(v) };
    else fields[k] = { stringValue: String(v || "") };
  }
  return { fields };
}

function fromFS(doc) {
  if (!doc || !doc.fields) return null;
  const out = {};
  for (const [k, val] of Object.entries(doc.fields)) {
    if ("integerValue" in val) out[k] = Number(val.integerValue);
    else if ("stringValue" in val) out[k] = val.stringValue;
  }
  return out;
}

async function fsGet(path) {
  const r = await fetch(`${FS_URL}/${path}?key=${API_KEY}`);
  if (!r.ok) return null;
  return fromFS(await r.json());
}

async function fsSet(path, data) {
  await fetch(`${FS_URL}/${path}?key=${API_KEY}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toFS(data))
  });
}

async function fsAdd(colPath, data) {
  await fetch(`${FS_URL}/${colPath}?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toFS(data))
  });
}

async function fsList(colPath) {
  const r = await fetch(`${FS_URL}/${colPath}?key=${API_KEY}&pageSize=100`);
  if (!r.ok) return [];
  const json = await r.json();
  return (json.documents || []).map(fromFS).filter(Boolean);
}

// Load Global Settings
async function loadSettings() {
  const s = await fsGet("settings/global");
  if (s) {
    cfg = { ...cfg, ...s };
    document.getElementById("liveSlotDisplay").textContent = cfg.liveSlot;
    document.getElementById("displayPrice").textContent = "₹" + cfg.price;
    document.getElementById("displayDays").textContent = cfg.days;
    document.getElementById("supportEmailDisplay").textContent = cfg.email ? "Support: " + cfg.email : "";
    document.getElementById("setMentorName").value = cfg.mentorName;
    document.getElementById("setLiveSlot").value = cfg.liveSlot;
    document.getElementById("setPrice").value = cfg.price;
    document.getElementById("setDays").value = cfg.days;
    document.getElementById("setEmail").value = cfg.email;
    document.getElementById("setOpPin").value = cfg.opPin;
  }
}
loadSettings();

// Login / Create Account
document.getElementById("loginBtn").onclick = async () => {
  const btn = document.getElementById("loginBtn");
  try {
    const name = document.getElementById("loginName").value.trim();
    const sClass = document.getElementById("loginClass").value;
    const pin = document.getElementById("loginPin").value.trim();
    if (!name || pin.length < 4) return alert("Please enter your Name and a 4-digit PIN.");

    btn.textContent = "⏳ Opening Study Desk...";
    btn.disabled = true;

    const uid = name.toLowerCase().replace(/[^a-z0-9]/g, "") + "_" + pin;
    let user = await fsGet("students/" + uid);
    if (!user) {
      user = { id: uid, name, sClass, trialStart: Date.now(), paidUntil: 0, pendingUtr: "", requestedTopic: "" };
      await fsSet("students/" + uid, user);
    }
    me = user;

    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("mainApp").classList.remove("hidden");
    document.getElementById("bottomNav").classList.remove("hidden");
    document.getElementById("studentLabel").textContent = me.name + " (" + me.sClass + ")";
    refreshBadge();
    refreshChats();
    setInterval(refreshChats, 5000);
  } catch (e) {
    alert("Error: " + e.message);
    btn.textContent = "Unlock My Free Trial Now →";
    btn.disabled = false;
  }
};

function hasAccess() {
  return me && (me.paidUntil > Date.now() || ((Date.now() - me.trialStart) / 3600000) < 24);
}

function refreshBadge() {
  if (!me) return;
  const b = document.getElementById("planBadge");
  if (me.paidUntil > Date.now()) {
    b.textContent = "⭐ " + Math.ceil((me.paidUntil - Date.now()) / 86400000) + "d left";
    b.className = "badge";
  } else {
    const h = Math.max(0, 24 - Math.floor((Date.now() - me.trialStart) / 3600000));
    b.textContent = h > 0 ? "🎁 Trial: " + h + "h left" : "🔒 Pay ₹" + cfg.price;
    b.className = h > 0 ? "badge" : "badge expired";
  }
}

// Navigation & Subject Pills
document.querySelectorAll("#bottomNav button").forEach((btn) => {
  btn.onclick = () => {
    ["study", "concepts", "pass", "support", "operator"].forEach(x => document.getElementById("tab-" + x).classList.add("hidden"));
    document.getElementById("tab-" + btn.dataset.tab).classList.remove("hidden");
    document.querySelectorAll("#bottomNav button").forEach(x => x.classList.remove("active"));
    btn.classList.add("active");
    if (btn.dataset.tab === "concepts") loadConcepts();
  };
});

document.querySelectorAll("#subPills .pill").forEach((el) => {
  el.onclick = () => {
    document.querySelectorAll("#subPills .pill").forEach(p => p.classList.remove("active"));
    el.classList.add("active");
    sub = el.textContent;
  };
});

document.getElementById("btnTopToggle").onclick = () => document.getElementById("topicBox").classList.toggle("hidden");
document.getElementById("btnTopSend").onclick = async () => {
  const topic = document.getElementById("reqTopicInput").value.trim();
  if (!topic) return;
  me.requestedTopic = topic;
  await fsSet("students/" + me.id, me);
  document.getElementById("reqTopicInput").value = "";
  document.getElementById("topicBox").classList.add("hidden");
  alert("✅ Topic request sent!");
};

function toggleVid(role) {
  const id = role === "student" ? me.id : opStudentId;
  if (role === "student" && !hasAccess()) return alert("Trial ended! Activate pass first.");
  const box = document.getElementById(role === "student" ? "studentVidBox" : "opVidBox");
  const fr = document.getElementById(role === "student" ? "studentVidFrame" : "opVidFrame");
  if (box.classList.contains("hidden")) {
    fr.src = ["https://", "meet.jit.si/ClarityDesk-", id].join("");
    box.classList.remove("hidden");
  } else {
    fr.src = "";
    box.classList.add("hidden");
  }
}
document.getElementById("btnVidStu").onclick = () => toggleVid("student");
document.getElementById("btnVidStuEnd").onclick = () => toggleVid("student");
document.getElementById("btnVidOp").onclick = () => toggleVid("operator");
document.getElementById("btnVidOpEnd").onclick = () => toggleVid("operator");

async function sendMsg(type, audio = "") {
  if (!hasAccess()) return alert("Trial ended! Activate your pass.");
  const text = document.getElementById("doubtInput").value.trim();
  if (type === "text" && !text) return;
  await fsAdd("students/" + me.id + "/messages", { sender: "student", subject: sub, type, text: type === "text" ? text : "🎤 Audio", audio, createdAt: Date.now() });
  document.getElementById("doubtInput").value = "";
  refreshChats();
}
document.getElementById("btnSendText").onclick = () => sendMsg("text");

function renderMsgList(box, items) {
  items.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  box.replaceChildren();
  if (!items.length) {
    const p = document.createElement("p");
    p.style.fontSize = "12px"; p.style.color = "#64748b"; p.style.textAlign = "center";
    p.textContent = "No messages yet.";
    box.appendChild(p);
    return;
  }
  items.forEach(m => {
    const div = document.createElement("div");
    div.className = "msg " + m.sender;
    const tag = document.createElement("div");
    tag.style.fontSize = "11px"; tag.style.fontWeight = "700";
    tag.textContent = "[" + (m.subject || "") + "]";
    div.appendChild(tag);
    if (m.type === "audio" && m.audio) {
      const au = document.createElement("audio");
      au.controls = true; au.src = m.audio; au.style.maxWidth = "100%";
      div.appendChild(au);
    } else {
      const txt = document.createElement("div");
      txt.textContent = m.text;
      div.appendChild(txt);
    }
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}

async function refreshChats() {
  if (!me) return;
  const freshMe = await fsGet("students/" + me.id);
  if (freshMe) { me = freshMe; refreshBadge(); }
  const msgs = await fsList("students/" + me.id + "/messages");
  renderMsgList(document.getElementById("studyChatBox"), msgs);
  const sups = await fsList("students/" + me.id + "/support");
  renderMsgList(document.getElementById("supportChatBox"), sups);
}

function setupMic(btnId, cb) {
  const btn = document.getElementById(btnId);
  let rec, chunks = [];
  btn.onpointerdown = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      rec = new MediaRecorder(stream); chunks = [];
      rec.ondataavailable = e => chunks.push(e.data);
      rec.onstop = () => {
        const r = new FileReader();
        r.onloadend = () => cb(r.result);
        r.readAsDataURL(new Blob(chunks, { type: "audio/webm" }));
        stream.getTracks().forEach(t => t.stop());
      };
      rec.start(); btn.classList.add("red"); btn.textContent = "🔴 Release";
    } catch { alert("Allow mic permission."); }
  };
  btn.onpointerup = () => { if (rec && rec.state === "recording") { rec.stop(); btn.classList.remove("red"); btn.textContent = "🎤 Hold Audio"; } };
}
setupMic("studentMicBtn", (a) => sendMsg("audio", a));
setupMic("opMicBtn", (a) => sendOpReply("audio", a));

document.getElementById("btnSendSup").onclick = async () => {
  const text = document.getElementById("supportInput").value.trim();
  if (!text) return;
  await fsAdd("students/" + me.id + "/support", { sender: "student", subject: "Help", type: "text", text, createdAt: Date.now() });

