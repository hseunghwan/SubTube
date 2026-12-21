// 장면 시간표와 프레임 계산. composition.html 이 불러온다.
// window.setup({ copy, format, clips }) 를 한 번, window.seek(t) 를 프레임마다 부른다.
// clips: { 이름: { base: "file:///.../", frames: [[파일, ms], ...] } } (record.mjs 가 만든 frames.json)

/* 장면(초). 합계 36초. 바꾸면 README 의 장면 표도 고친다. */
const SCENES = [
  { id: "problem", from: 0, to: 5 },
  { id: "solution", from: 5, to: 9 },
  { id: "pick", from: 9, to: 16, clip: "channels", at: 0.4 },
  { id: "feed", from: 16, to: 23, clip: "feed", at: 1.2 },
  { id: "watch", from: 23, to: 28.3, clip: "watch", at: 0.8 },
  // 재생 화면의 제목 영역을 쓸어내려 미니 플레이어로 가는 부분(녹화 9초 안팎). 문구는 watch 를 그대로 둔다.
  { id: "watch2", from: 28.3, to: 32, clip: "watch", at: 8.7, copyOf: "watch" },
  { id: "end", from: 32, to: 36 },
];
const DURATION = SCENES[SCENES.length - 1].to;
const FADE = 0.35;

const LAYOUTS = {
  landscape: {
    w: 1920, h: 1080,
    brand: { x: 140, y: 120 },
    copy: { x: 140, y: 300, maxW: 860, size: 88 },
    hero: { x: 140, y: 380, maxW: 900, size: 120 }, // 문제·해결 장면
    phone: { x: 1270, y: 78, screenW: 396, statusH: 34 },
    clean: { x: 1110, y: 250, w: 640, gap: 150 },
  },
  portrait: {
    w: 1080, h: 1920,
    brand: { x: 90, y: 110 },
    copy: { x: 90, y: 230, maxW: 900, size: 84 },
    hero: { x: 90, y: 400, maxW: 900, size: 100 },
    phone: { x: 266, y: 670, screenW: 520, statusH: 44 },
    clean: { x: 90, y: 1050, w: 900, gap: 165 },
  },
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const $ = (s) => document.querySelector(s);

let L, COPY, CLIPS, copyEls = {}, noiseCards = [];

function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

// 한 줄이 maxW 를 넘으면 그 블록 글자 크기를 줄인다.
function fit(el, maxW, size) {
  let s = size;
  el.style.fontSize = s + "px";
  const lines = [...el.querySelectorAll(".l1,.l2")];
  while (s > 30 && lines.some((l) => l.scrollWidth > maxW)) { s -= 2; el.style.fontSize = s + "px"; }
}

function makeCopy(id, lines, sub, box) {
  const el = document.createElement("div");
  el.className = "copy abs";
  el.style.left = box.x + "px";
  el.style.top = box.y + "px";
  el.style.width = box.maxW + "px";
  el.innerHTML = `<span class="l1"></span><span class="l2"></span>${sub ? '<div class="sub"></div>' : ""}`;
  el.querySelector(".l1").textContent = lines[0];
  el.querySelector(".l2").textContent = lines[1];
  if (sub) el.querySelector(".sub").textContent = sub;
  $("#copies").appendChild(el);
  fit(el, box.maxW, box.size);
  if (sub) el.querySelector(".sub").style.fontSize = Math.round(box.size * 0.39) + "px";
  copyEls[id] = el;
}

function makeNoise() {
  const r = rng(7);
  const tagColors = ["#FF0033", "#ff7a00", "#7c4dff", "#00a6ff", "#ff2d95", "#34c759"];
  const cols = Math.ceil(L.w / 330) + 3, rows = Math.ceil(L.h / 280) + 4;
  for (let c = 0; c < cols; c++) {
    for (let row = 0; row < rows; row++) {
      const el = document.createElement("div");
      el.className = "nc";
      const hue = Math.floor(r() * 360);
      const hasTag = r() < 0.7;
      const tag = COPY.noise[Math.floor(r() * COPY.noise.length)];
      el.innerHTML = `<div class="th" style="background:linear-gradient(135deg,hsl(${hue},35%,30%),hsl(${(hue + 50) % 360},40%,16%))"></div><div class="bar"></div><div class="bar s"></div>` +
        (hasTag ? `<span class="tag" style="background:${tagColors[Math.floor(r() * tagColors.length)]}"></span>` : "");
      if (hasTag) el.querySelector(".tag").textContent = tag;
      $("#noise").appendChild(el);
      noiseCards.push({ el, c, row, speed: 0.6 + r() * 0.9, flick: r(), drift: (r() - 0.5) * 2, spin: (r() - 0.5) * 40 });
    }
  }
}

const cleanCards = [];
function makeClean() {
  const hues = [350, 210, 40, 140];
  hues.forEach((hue, i) => {
    const el = document.createElement("div");
    el.className = "cl";
    el.style.left = L.clean.x + "px";
    el.style.top = L.clean.y + i * L.clean.gap + "px";
    el.style.width = L.clean.w + "px";
    el.innerHTML = `<div class="av" style="background:linear-gradient(135deg,hsl(${hue},70%,55%),hsl(${hue + 30},70%,35%))"></div><div class="tx"><i></i><i></i></div><div class="ck"><svg viewBox="0 0 24 24"><path fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>`;
    $("#clean").appendChild(el);
    cleanCards.push(el);
  });
}

window.setup = ({ copy, format, clips, wordmark }) => {
  for (const el of document.querySelectorAll(".wm")) el.innerHTML = wordmark;
  COPY = copy; CLIPS = clips; L = LAYOUTS[format];
  const root = document.documentElement;
  root.style.setProperty("--w", L.w + "px");
  root.style.setProperty("--h", L.h + "px");
  root.style.setProperty("--font", copy.font);
  if (copy.lineHeight) root.style.setProperty("--lh", copy.lineHeight); // 태국어처럼 위아래 기호가 있는 글자
  root.style.setProperty("--sb", L.phone.statusH + "px");
  document.documentElement.lang = copy.lang;

  $("#brand").style.left = L.brand.x + "px";
  $("#brand").style.top = L.brand.y + "px";

  makeCopy("problem", copy.problem, null, L.hero);
  makeCopy("solution", copy.solution, null, L.hero);
  for (const id of ["pick", "feed", "watch"]) makeCopy(id, copy[id].title, copy[id].sub, L.copy);
  makeNoise();
  makeClean();

  // 녹화는 412x892 CSS px. 화면 폭에 맞춰 높이를 정한다.
  const sw = L.phone.screenW, sh = Math.round(sw * 892 / 412);
  $("#screen").style.width = sw + "px";
  $("#screen").style.height = sh + L.phone.statusH + "px";
  $("#app").style.height = sh + "px";
  $("#phone").style.left = L.phone.x + "px";
  $("#phone").style.top = L.phone.y + "px";

  $("#end .tagline").textContent = copy.end.tagline;
  $("#end .cta span").textContent = copy.end.cta;
  $("#end .note").textContent = copy.end.note;
  return { duration: DURATION };
};

function frameAt(clipName, sec) {
  const clip = CLIPS[clipName];
  const ms = sec * 1000;
  const fr = clip.frames;
  let lo = 0, hi = fr.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (fr[mid][1] <= ms) lo = mid; else hi = mid - 1; }
  return clip.base + fr[lo][0];
}

// 장면 안에서의 등장·퇴장 정도(0~1)
function presence(s, t, fadeIn = 0.6, fadeOut = 0.45) {
  if (t < s.from || t > s.to) return 0;
  return Math.min(easeOut((t - s.from) / fadeIn), ease((s.to - t) / fadeOut));
}

async function setImg(img, src, opacity) {
  img.style.opacity = opacity;
  if (opacity <= 0) return;
  if (img.getAttribute("src") !== src) { img.src = src; await img.decode().catch(() => {}); }
}

window.seek = async (t) => {
  const sc = (id) => SCENES.find((s) => s.id === id);

  // 잡음 카드: 처음엔 떠다니며 깜빡이고, 4.2초부터 흩어져 사라진다.
  const scatter = ease((t - 4.2) / 1.3);
  $("#noise").style.display = t > 6 ? "none" : "block";
  for (const n of noiseCards) {
    const y = n.row * 280 - ((t * 120 * n.speed) % 280) - 280 * 2 + (n.c % 2) * 140;
    const x = n.c * 330 - 330 + n.drift * t * 12;
    const fx = (n.c - noiseCards.length / 30) * 60 * scatter;
    const fy = scatter * (600 + n.flick * 600);
    const blink = 0.55 + 0.45 * Math.abs(Math.sin(t * (2 + n.flick * 4) + n.flick * 10));
    n.el.style.transform = `translate(${x + fx}px, ${y + fy}px) rotate(${-8 + n.spin * scatter}deg)`;
    n.el.style.opacity = (blink * (1 - scatter) * easeOut(t / 0.6)).toFixed(3);
  }
  // 글자 쪽을 어둡게 덮어 헤드라인이 읽히게 한다.
  $("#veil").style.background = L.w > L.h
    ? "linear-gradient(90deg, rgba(10,10,10,.92) 0%, rgba(10,10,10,.75) 45%, rgba(10,10,10,.25) 100%)"
    : "linear-gradient(180deg, rgba(10,10,10,.4) 0%, rgba(10,10,10,.88) 16%, rgba(10,10,10,.88) 38%, rgba(10,10,10,.3) 60%, rgba(10,10,10,.3) 100%)";
  $("#veil").style.opacity = t > 6 ? 0 : 1;

  // 해결 장면의 가지런한 채널 카드
  cleanCards.forEach((el, i) => {
    const p = Math.min(easeOut((t - 5.4 - i * 0.18) / 0.6), ease((8.4 - t) / 0.5));
    el.style.opacity = clamp(p).toFixed(3);
    el.style.transform = `translateX(${(1 - p) * 80}px)`;
  });

  // 로고: 해결 장면부터 보이고 끝 화면에서 사라진다.
  const brandP = Math.min(easeOut((t - 5.1) / 0.6), ease((32 - t) / 0.4));
  $("#brand").style.opacity = brandP;
  $("#brand").style.transform = `translateY(${(1 - brandP) * -20}px)`;

  // 헤드라인
  for (const [id, el] of Object.entries(copyEls)) {
    const s = sc(id);
    const end = id === "watch" ? sc("watch2").to : s.to;
    const p = presence({ from: s.from, to: end }, t);
    el.style.opacity = p.toFixed(3);
    const enter = easeOut((t - s.from) / 0.6);
    el.style.transform = `translateY(${(1 - enter) * 40 - (1 - ease((end - t) / 0.45)) * 20}px)`;
  }

  // 휴대폰: 해결 장면 끝에 아래에서 올라오고, 끝 화면 직전에 내려간다.
  const up = easeOut((t - 8.3) / 0.9), down = ease((t - 31.6) / 0.6);
  $("#phone").style.display = t < 8.3 || t > 32.3 ? "none" : "block";
  $("#phone").style.transform = `translateY(${(1 - up) * L.h * 0.9 + down * L.h}px)`;

  // 앱 화면: 장면마다 녹화를 이어 붙이고, 경계에서 FADE 초 동안 겹친다.
  const shots = SCENES.filter((s) => s.clip);
  let a = null, b = null, mix = 0;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (t >= s.from && t < s.to) { a = s; if (i > 0 && t < s.from + FADE) { b = shots[i - 1]; mix = 1 - (t - s.from) / FADE; } }
  }
  if (!a) a = t < shots[0].from ? shots[0] : shots[shots.length - 1];
  const tasks = [setImg($("#imgA"), frameAt(a.clip, a.at + Math.max(0, t - a.from)), 1)];
  tasks.push(b ? setImg($("#imgB"), frameAt(b.clip, b.at + (t - b.from)), mix.toFixed(3)) : setImg($("#imgB"), "", 0));
  await Promise.all(tasks);

  // 끝 화면
  const e = easeOut((t - 32.1) / 0.8);
  $("#end").style.opacity = t < 32.1 ? 0 : e;
  $("#end").style.transform = `scale(${0.94 + 0.06 * e})`;
};
