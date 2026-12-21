// 앱 아이콘은 모두 Google Material Symbols 한 세트에서 가져온다(Rounded, wght 300, GRAD 0, opsz 24 · Apache-2.0).
// 쓰는 것만 src/components/icons/material/*.svg 로 두고 scripts/material-symbols.mjs 가 paths.ts 로 옮긴다.
// 규칙: 크기는 size(px), 색은 currentColor, 선택·켜짐 상태는 fill(FILL 1)로 바꾼다.
import Image from "next/image";
import { paths } from "./icons/paths";
import { WORDMARK_HEIGHT, WORDMARK_PATH, WORDMARK_VIEWBOX, WORDMARK_WIDTH } from "./wordmarkPath";

type Path = keyof typeof paths;
type Base<T> = T extends `${infer B}-fill` ? B : T;
export type IconName = Base<Path>;
type P = { size?: number };

/** flip: 좌우로 뒤집는다(Material Symbols 의 RTL 미러링과 같은 변환). */
export function Icon({ name, size = 24, fill = false, flip = false }: P & { name: IconName; fill?: boolean; flip?: boolean }) {
  // 일시정지처럼 FILL 1 판만 둔 아이콘은 fill 없이도 그것을 쓴다.
  const filled = `${name}-fill` as Path;
  const d = (fill || !(name in paths)) && filled in paths ? paths[filled] : paths[name as Path];
  return (
    <svg width={size} height={size} viewBox="0 -960 960 960" fill="currentColor" aria-hidden focusable="false">
      <path d={d} transform={flip ? "matrix(-1 0 0 1 960 0)" : undefined} />
    </svg>
  );
}

function icon(name: IconName, fill = false) {
  const Named = ({ size }: P) => <Icon name={name} size={size} fill={fill} />;
  Named.displayName = `Icon(${name})`;
  return Named;
}

export const MenuIcon = icon("menu");
export const HomeIcon = ({ size, filled }: P & { filled?: boolean }) => <Icon name="home" size={size} fill={filled} />;
export const ChecklistIcon = icon("checklist");
export const SearchIcon = icon("search");
export const RefreshIcon = icon("refresh");
export const SunIcon = icon("light_mode");
export const MoonIcon = icon("dark_mode");
export const AutoThemeIcon = icon("contrast");
export const NewTabIcon = icon("open_in_new");
export const ChevronRight = icon("chevron_right");
export const LogoutIcon = icon("logout");
export const CheckIcon = icon("check");
export const CloseIcon = icon("close");
export const ArrowLeftIcon = icon("arrow_back");
export const VolumeOffIcon = icon("volume_off");
export const VolumeOnIcon = icon("volume_up");
/** 자막(CC). 켜짐은 FILL 1. */
export const CaptionsIcon = ({ size, on }: P & { on?: boolean }) => <Icon name="closed_caption" size={size} fill={on} />;
export const PlayInlineIcon = icon("smart_display");
export const HistoryIcon = icon("history");
export const ArrowUpLeftIcon = icon("north_west");
export const MoreVertIcon = icon("more_vert");
export const ClockIcon = icon("schedule");
export const BookmarkIcon = ({ size, filled }: P & { filled?: boolean }) => <Icon name="bookmark" size={size} fill={filled} />;
/** YouTube 앱의 공유 버튼과 같은 휘어진 화살표: reply 를 좌우로 뒤집는다. */
export const ShareIcon = ({ size }: P) => <Icon name="reply" size={size} flip />;
export const ThumbUpIcon = ({ size, filled }: P & { filled?: boolean }) => <Icon name="thumb_up" size={size} fill={filled} />;
export const ThumbDownIcon = ({ size, filled }: P & { filled?: boolean }) => <Icon name="thumb_down" size={size} fill={filled} />;
export const PinIcon = icon("keep");
export const PlusIcon = icon("add");
export const LockIcon = icon("lock");
export const GlobeIcon = icon("language");
export const LinkIcon = icon("link");
export const PlayIcon = icon("play_arrow", true);
/** 카드 조회수 앞의 재생 표시 */
export const PlayOutlineIcon = icon("play_arrow");
export const PauseIcon = icon("pause", true);
export const ChevronDownIcon = icon("expand_more");
/** 미니 플레이어 → 시청 화면으로 펼치기 */
export const ExpandIcon = icon("pip_exit");

// ── 브랜드 자산: Material Symbols 로 바꾸지 않는다 ──

/** subtube 로고 (public/icons/logo-mark.svg, YouTube 아이콘과 같은 29:20 판). size 는 가로 폭. */
export function Logo({ size = 29 }: P) {
  return <Image src="/icons/logo-mark.svg" width={size} height={Math.round((size * 20) / 29)} alt="" unoptimized priority />;
}
/**
 * "SubTube" 워드마크(assets/brand/wordmark). 색은 currentColor 라 다크·라이트를 따라간다. height 는 px.
 * label 이 있으면 그 이름의 이미지로, 없으면 장식으로(감싼 링크·제목이 이름을 가질 때) 그린다.
 */
export function Wordmark({ height = WORDMARK_HEIGHT, label }: { height?: number; label?: string }) {
  const width = +((height * WORDMARK_WIDTH) / WORDMARK_HEIGHT).toFixed(2);
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <svg className="wordmark" width={width} height={height} viewBox={WORDMARK_VIEWBOX} fill="currentColor" focusable="false" {...a11y}>
      <path d={WORDMARK_PATH} />
    </svg>
  );
}
/** GitHub 마크(GitHub 브랜드 자산) */
export const GitHubIcon = ({ size = 24 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false">
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
  </svg>
);
