// 템플릿 공통 스크립트: 주소의 ?lang=&slide= 를 읽어 문구·캡처·로고를 채운다.
// slide=feature 면 피처 그래픽. 다 그리면 document.body.dataset.ready = "1" 을 붙인다(render.mjs 가 기다린다).
const q = new URLSearchParams(location.search);
const lang = q.get("lang") || "ko";
const slideId = q.get("slide") || "feed";

async function json(p) {
  const r = await fetch(p);
  if (!r.ok) throw new Error(`${p}: ${r.status}`);
  return r.json();
}

async function wordmarkSvg() {
  const t = await (await fetch("/assets/brand/wordmark/subtube-wordmark.svg")).text();
  return t.replace(/<svg /, '<svg aria-hidden="true" ').replace(/ width="[^"]*" height="[^"]*"/, "");
}

function waitImages() {
  return Promise.all([...document.images].map((i) => (i.complete ? Promise.resolve() : new Promise((r) => (i.onload = i.onerror = r)))));
}

(async () => {
  const [cfg, copy, wm] = await Promise.all([json("/store/slides.json"), json(`/store/locales/${lang}.json`), wordmarkSvg()]);
  document.documentElement.lang = lang;
  const slide = slideId === "feature" ? { id: "feature", capture: cfg.feature.capture } : cfg.slides.find((s) => s.id === slideId);
  if (!slide) throw new Error(`slide ${slideId} 없음`);
  const text = slideId === "feature" ? copy.feature : copy.slides[slideId];
  document.querySelectorAll("[data-wordmark]").forEach((el) => (el.innerHTML = wm));
  document.querySelector(".l1").textContent = text.line1;
  document.querySelector(".l2").textContent = text.line2;
  document.querySelector(".screen img").src = `/store/captures/${lang}/${slide.capture}.png`;
  document.title = `${lang} ${slideId}`;
  // 장점 장(benefits): 체크 표시 + 제목 + 보조 문구 세 줄
  const points = document.querySelector(".points");
  if (points) {
    const check = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="M382-354 721-693q12-12 28-12t28 12q12 12 12 28.5T777-636L410-268q-12 12-28 12t-28-12L182-440q-12-12-11.5-28.5T183-497q12-12 28.5-12t28.5 12l142 143Z"/></svg>';
    points.innerHTML = text.items.map(() => `<li><span class="check">${check}</span><span class="t"></span><span class="s"></span></li>`).join("");
    points.querySelectorAll("li").forEach((li, i) => {
      li.querySelector(".t").textContent = text.items[i].title;
      li.querySelector(".s").textContent = text.items[i].sub;
    });
  }
  await document.fonts.ready;
  await waitImages();
  // 헤드라인 두 줄(l1, l2)이 각각 한 줄에 들어가도록 글자를 줄이되 --min-font 아래로는 줄이지 않는다(그러면 줄바꿈).
  // 휴대폰은 헤드라인 바로 아래(--phone-gap)에 붙인다.
  const h = document.querySelector(".headline");
  const css = getComputedStyle(h);
  const minFont = parseFloat(css.getPropertyValue("--min-font")) || 40;
  const lines = [...h.querySelectorAll(".l1, .l2")];
  const oneLine = () => lines.every((el) => el.offsetHeight < parseFloat(getComputedStyle(el).lineHeight) * 1.5);
  let size = parseFloat(css.fontSize);
  while (!oneLine() && size > minFont) h.style.fontSize = `${(size -= 2)}px`;
  const phone = document.querySelector(".phone");
  if (points) {
    // 장점 목록은 헤드라인 아래, 휴대폰은 목록 아래
    points.style.top = `${h.offsetTop + h.offsetHeight + 64}px`;
    phone.style.top = `${points.offsetTop + points.offsetHeight + parseFloat(getComputedStyle(points).getPropertyValue("--phone-gap"))}px`;
  } else {
    const gap = parseFloat(css.getPropertyValue("--phone-gap"));
    if (gap) phone.style.top = `${h.offsetTop + h.offsetHeight + gap}px`;
  }
  // align: "bottom" — 휴대폰을 캔버스 안에 다 넣고 화면 아래쪽(미니 플레이어 등)이 보이게 위를 자른다.
  if (slide.align === "bottom") {
    const canvasH = document.querySelector(".canvas").offsetHeight;
    phone.style.height = `${canvasH - phone.offsetTop - 70}px`;
    const img = document.querySelector(".screen img");
    img.style.height = "100%";
    img.style.objectFit = "cover";
    img.style.objectPosition = "bottom";
  }
  document.body.dataset.ready = "1";
})().catch((e) => {
  document.body.dataset.ready = "error";
  document.body.dataset.error = String(e);
  console.error(e);
});
