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
  const gap = parseFloat(css.getPropertyValue("--phone-gap"));
  if (gap) phone.style.top = `${h.offsetTop + h.offsetHeight + gap}px`;
  document.body.dataset.ready = "1";
})().catch((e) => {
  document.body.dataset.ready = "error";
  document.body.dataset.error = String(e);
  console.error(e);
});
