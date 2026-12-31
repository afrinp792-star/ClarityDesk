import { initializeApp } from "https://gstatic.com";
import { getFirestore, doc, setDoc, getDoc, addDoc, updateDoc, collection, query, orderBy, onSnapshot } from "https://gstatic.com";

const firebaseConfig = {
  apiKey: "AIzaSyD2UdhPi9rvBAnTY1ndAnUTdC2oqUJi7o",
  authDomain: "https://firebaseapp.com",
  projectId: "claritydesk-a8d03",
  storageBucket: "claritydesk-a8d03.firebasestorage.app",
  messagingSenderId: "855604132399",
  appId: "1:855604132399:web:7c9d7350561baeccb464da"
};

const db = getFirestore(initializeApp(firebaseConfig));
let me = null, sub = "Physics", opStudentId = null;
let cfg = { mentorName: "ClarityDesk Mentor", liveSlot: "7:00 PM – 8:00 PM", price: 100, days: 15, email: "", opPin: "1234" };

onSnapshot(doc(db, "settings", "global"), (s) => {
  if (s.exists()) {
    cfg = { ...cfg, ...s.data() };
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
});

document.getElementById("loginBtn").onclick = async () => {
  const btn = document.getElementById("loginBtn");
  try {
    const name = document.getElementById("loginName").value.trim();
    const sClass = document.getElementById("loginClass").value;
    const pin = document.getElementById("loginPin").value.trim();
    if (!name || pin.length < 4) return alert("Enter your Name and a 4-digit PIN.");
    btn.textContent = "⏳ Opening Study Desk...";
    const uid = name.toLowerCase().replace(/[^a-z0-9]/g, "") + "_" + pin;
    const ref = doc(db, "students", uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      me = { id: uid, name, sClass, trialStart: Date.now(), paidUntil: 0, pendingUtr: "", requestedTopic: "" };
      await setDoc(ref, me);
    } else me = snap.data();

    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("mainApp").classList.remove("hidden");
    document.getElementById("bottomNav").classList.remove("hidden");
    document.getElementById("studentLabel").textContent = me.name + " (" + me.sClass + ")";
    onSnapshot(ref, (d) => { if (d.exists()) { me = d.data(); refreshBadge(); } });
    listenChat(uid);
    listenSupport(uid);
  } catch (e) {
    alert("Error: " + e.message);
    btn.textContent = "Unlock My Free Trial Now →";
  }
};

function hasAccess() {
  return me && (me.paidUntil > Date.now() || ((Date.now() - me.trialStart) / 3600000) < 24);
}

function refreshBadge() {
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

document.querySelectorAll("#bottomNav button").forEach((btn) => {
  btn.onclick = () => {
    ["study", "concepts", "pass", "support", "operator"].forEach(x => document.getElementById("tab-" + x).classList.add("hidden"));
    document.getElementById("tab-" + btn.dataset.tab).classList.remove("hidden");
    document.querySelectorAll("#bottomNav button").forEach(x => x.classList.remove("active"));
    btn.classList.add("active");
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
  await updateDoc(doc(db, "students", me.id), { requestedTopic: topic });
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
    fr.src = "https://jit.si" + id;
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
  await addDoc(collection(db, "students", me.id, "messages"), { sender: "student", subject: sub, type, text: type === "text" ? text : "🎤 Audio", audio, createdAt: Date.now() });
  document.getElementById("doubtInput").value = "";
}
document.getElementById("btnSendText").onclick = () => sendMsg("text");

function renderMsgList(box, docs) {
  box.replaceChildren();
  docs.forEach(d => {
    const m = d.data();
    const div = document.createElement("div");
    div.className = "msg " + m.sender;
    const tag = document.createElement("div");
    tag.style.fontSize = "11px";
    tag.style.fontWeight = "700";
    tag.textContent = "[" + (m.subject || "") + "]";
    div.appendChild(tag);
    if (m.type === "audio") {
      const au = document.createElement("audio");
      au.controls = true;
      au.src = m.audio;
      au.style.maxWidth = "100%";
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

function listenChat(uid) {
  onSnapshot(query(collection(db, "students", uid, "messages"), orderBy("createdAt", "asc")), (snap) => {
    renderMsgList(document.getElementById("studyChatBox"), snap.docs);
  });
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
  await addDoc(collection(db, "students", me.id, "support"), { sender: "student", text, createdAt: Date.now() });
  document.getElementById("supportInput").value = "";
};

function listenSupport(uid) {
  onSnapshot(query(collection(db, "students", uid, "support"), orderBy("createdAt", "asc")), (snap) => {
    renderMsgList(document.getElementById("supportChatBox"), snap.docs);
  });
}

document.getElementById("btnSendUtr").onclick = async () => {
  const utr = document.getElementById("utrField").value.trim();
  if (utr.length < 6) return alert("Enter valid Reference ID.");
  await updateDoc(doc(db, "students", me.id), { pendingUtr: utr });
  document.getElementById("payMsg").textContent = "✅ Sent! Mentor will activate shortly.";
};

onSnapshot(query(collection(db, "concepts"), orderBy("createdAt", "desc")), (snap) => {
  const feed = document.getElementById("conceptFeed");
  feed.replaceChildren();
  snap.docs.forEach(d => {
    const c = d.data();
    const card = document.createElement("div");
    card.className = "card";
    const pill = document.createElement("span");
    pill.className = "pill active";
    pill.textContent = c.subject;
    const h = document.createElement("h4");
    h.style.margin = "8px 0 4px";
    h.textContent = c.title;
    const p = document.createElement("p");
    p.style.fontSize = "14px";
    p.style.whiteSpace = "pre-line";
    p.textContent = c.body;
    card.append(pill, h, p);
    feed.appendChild(card);
  });
});

document.getElementById("btnUnlockOp").onclick = () => {
  if (document.getElementById("opPassInput").value === cfg.opPin) {
    document.getElementById("opLockBox").classList.add("hidden");
    document.getElementById("opDashboard").classList.remove("hidden");

