// subtube 자체 아이콘. 24px 그리드의 단순한 선/면 도형으로 직접 그렸다.
import Image from "next/image";

type P = { size?: number };
const svg = (size: number, children: React.ReactNode, fill = true) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill ? "currentColor" : "none"}
    stroke={fill ? "none" : "currentColor"}
    strokeWidth={fill ? 0 : 2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    focusable="false"
  >
    {children}
  </svg>
);

export const MenuIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M3 6h18M3 12h18M3 18h18" />, false);
export const HomeIcon = ({ size = 24, filled }: P & { filled?: boolean }) =>
  filled
    ? svg(size, <path d="M12 3 3 10v11h6v-6h6v6h6V10z" />)
    : svg(size, <path d="M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z" />, false);
export const ChecklistIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M10 6h11M10 12h11M10 18h11M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17" />, false);
export const SearchIcon = ({ size = 24 }: P) =>
  svg(size, <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>, false);
export const RefreshIcon = ({ size = 24 }: P) =>
  svg(size, <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>, false);
export const SunIcon = ({ size = 24 }: P) =>
  svg(size, <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>, false);
export const MoonIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />, false);
export const AutoThemeIcon = ({ size = 24 }: P) =>
  svg(size, <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" /></>, false);
export const ShortsOffIcon = ({ size = 24 }: P) =>
  svg(size, <><rect x="6" y="3" width="12" height="18" rx="3" /><path d="m10.5 9.5 4 2.5-4 2.5z" /><path d="M3 3l18 18" /></>, false);
export const NewTabIcon = ({ size = 24 }: P) =>
  svg(size, <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>, false);
export const ChevronRight = ({ size = 24 }: P) => svg(size, <path d="m9 6 6 6-6 6" />, false);
export const LogoutIcon = ({ size = 24 }: P) =>
  svg(size, <><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" /><path d="M10 8l-4 4 4 4M6 12h10" /></>, false);
export const CheckIcon = ({ size = 24 }: P) => svg(size, <path d="m5 12 5 5 9-10" />, false);
export const CloseIcon = ({ size = 24 }: P) => svg(size, <path d="M6 6l12 12M18 6 6 18" />, false);
export const ArrowLeftIcon = ({ size = 24 }: P) => svg(size, <path d="M20 12H4m6-6-6 6 6 6" />, false);

/** subtube 로고 (public/icons/logo-mark.svg, YouTube 아이콘과 같은 29:20 판). size 는 가로 폭. */
export function Logo({ size = 29 }: P) {
  return <Image src="/icons/logo-mark.svg" width={size} height={Math.round((size * 20) / 29)} alt="" unoptimized priority />;
}
export const VolumeOffIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6" />, false);
export const VolumeOnIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />, false);
/** 자막(CC). 켜짐은 면 상자에 글자를 비워 낸 모양, 꺼짐은 선 상자. */
export const CaptionsIcon = ({ size = 24, on }: P & { on?: boolean }) =>
  on
    ? svg(
        size,
        <>
          <rect x="3" y="5" width="18" height="14" rx="2.5" fill="currentColor" />
          <path d="M11 10a2.5 2.5 0 1 0 0 4M17.5 10a2.5 2.5 0 1 0 0 4" stroke="#000" />
        </>,
        false,
      )
    : svg(size, <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M11 10a2.5 2.5 0 1 0 0 4M17.5 10a2.5 2.5 0 1 0 0 4" /></>, false);
export const PlayInlineIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M3 5h18v14H3zM10 9v6l5-3z" />, false);
export const HistoryIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4M12 7.5V12l3 2" />, false);
export const ArrowUpLeftIcon = ({ size = 24 }: P) => svg(size, <path d="M17 17 7 7M7 15V7h8" />, false);
export const MoreVertIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M12 7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm0 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm0 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" />);
export const ClockIcon = ({ size = 24 }: P) => svg(size, <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2" />, false);
export const BookmarkIcon = ({ size = 24, filled }: P & { filled?: boolean }) =>
  filled ? svg(size, <path d="M6 3h12v18l-6-4.5L6 21z" />) : svg(size, <path d="M6.5 3.5h11v16.5L12 16l-5.5 4z" />, false);
export const ShareIcon = ({ size = 24 }: P) => svg(size, <path d="M14 5l7 7-7 7v-4c-5 0-8.5 1.5-11 5 1-5 4-10 11-11z" />, false);
export const ThumbUpIcon = ({ size = 24, filled }: P & { filled?: boolean }) =>
  filled
    ? svg(size, <path d="M3 10h4v11H3zM9 21h8.5a2 2 0 0 0 2-1.6l1.4-7A2 2 0 0 0 19 10h-5.5l.9-4.2A1.8 1.8 0 0 0 12.6 4L8.9 10.2A2 2 0 0 0 9 11z" />)
    : svg(size, <path d="M7 10v11H3V10zM7 11l4.2-6.6a1.6 1.6 0 0 1 2.9 1.2L13.4 10H19a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.6 21H7" />, false);
export const ThumbDownIcon = ({ size = 24, filled }: P & { filled?: boolean }) =>
  filled
    ? svg(size, <path d="M21 14h-4V3h4zM15 3H6.5a2 2 0 0 0-2 1.6l-1.4 7A2 2 0 0 0 5 14h5.5l-.9 4.2a1.8 1.8 0 0 0 1.8 1.8l3.7-6.2A2 2 0 0 0 15 13z" />)
    : svg(size, <path d="M17 14V3h4v11zM17 13l-4.2 6.6a1.6 1.6 0 0 1-2.9-1.2l.7-4.4H5a2 2 0 0 1-2-2.4l1.4-7A2 2 0 0 1 6.4 3H17" />, false);
export const PinIcon = ({ size = 24 }: P) => svg(size, <path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7" />, false);
export const PlusIcon = ({ size = 24 }: P) => svg(size, <path d="M12 5v14M5 12h14" />, false);
export const LockIcon = ({ size = 24 }: P) => svg(size, <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />, false);
export const GlobeIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z" />, false);
export const LinkIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />, false);
export const GitHubIcon = ({ size = 24 }: P) =>
  svg(
    size,
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />,
  );
export const PlayIcon = ({ size = 24 }: P) => svg(size, <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />);
export const PauseIcon = ({ size = 24 }: P) => svg(size, <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />);
export const ChevronDownIcon = ({ size = 24 }: P) => svg(size, <path d="m6 9 6 6 6-6" />, false);
/** 미니 플레이어 → 시청 화면으로 펼치기(왼쪽 위 화살표가 있는 창). */
export const ExpandIcon = ({ size = 24 }: P) =>
  svg(size, <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M14 9h-4v4M10 9l5 5" /></>, false);
export const FullscreenIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />, false);
export const FullscreenExitIcon = ({ size = 24 }: P) =>
  svg(size, <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />, false);
export const SettingsIcon = ({ size = 24 }: P) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.2 6.5l1.9 1.1M17.9 16.4l1.9 1.1M4.2 17.5l1.9-1.1M17.9 7.6l1.9-1.1" />
      <circle cx="12" cy="12" r="7" />
    </>,
    false,
  );
/** 두 번 탭 앞/뒤 10초 표시(삼각형 셋). */
export const SeekArrowsIcon = ({ size = 24, back }: P & { back?: boolean }) =>
  svg(size, <path d={back ? "M11 6v12l-6-6zM19 6v12l-6-6z" : "M13 6v12l6-6zM5 6v12l6-6z"} />);
