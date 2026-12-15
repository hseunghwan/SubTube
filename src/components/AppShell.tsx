"use client";

/* eslint-disable @next/next/no-img-element -- 채널 아바타는 원본 URL을 그대로 쓴다 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { getJson } from "@/lib/client";
import { useData, useInlinePlayback } from "./DataProvider";
import {
  ChecklistIcon,
  ChevronRight,
  CloseIcon,
  HomeIcon,
  Logo,
  LogoutIcon,
  MenuIcon,
  NewTabIcon,
  PlayInlineIcon,
  RefreshIcon,
  SearchIcon,
  ShortsOffIcon,
  ArrowLeftIcon,
  ArrowUpLeftIcon,
  HistoryIcon,
  GitHubIcon,
  ChevronDownIcon,
} from "./Icons";
import { usePlayer } from "./MiniPlayer";
import ThemeToggle from "./ThemeToggle";

type GuideMode = "full" | "mini";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isWatch = pathname === "/watch";
  const [pref, setPref] = useState<GuideMode>("full");
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 저장된 가이드 모드 복원
      if (localStorage.getItem("guide") === "mini") setPref("mini");
    } catch {}
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 페이지 이동 시 드로어 닫기
    setDrawer(false);
  }, [pathname]);

  // YouTube 드로어처럼 열려 있는 동안 본문 스크롤을 막고 Esc 로 닫는다.
  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  function toggleGuide() {
    // 넓은 화면의 피드에서는 전체/미니 전환, 시청 화면이나 좁은 화면에서는 드로어를 연다.
    if (isWatch || window.innerWidth < 1313) {
      setDrawer((d) => !d);
      return;
    }
    const next = pref === "full" ? "mini" : "full";
    setPref(next);
    try {
      localStorage.setItem("guide", next);
    } catch {}
  }

  return (
    <div className={`app guide-${pref}${isWatch ? " is-watch" : ""}`}>
      <Masthead onMenu={toggleGuide} />
      {!isWatch && (
        <>
          <aside className="guide" aria-label="탐색">
            <GuideContent />
          </aside>
          <aside className="mini-guide" aria-label="탐색">
            <MiniGuide />
          </aside>
        </>
      )}
      {/* YouTube tp-yt-app-drawer: 항상 붙어 있고 열림 상태만 바뀐다(transitionDuration 200, scrim opacity). */}
      <div className={`drawer-layer${drawer ? " open" : ""}`} aria-hidden={!drawer} inert={!drawer}>
        <div className="drawer-scrim" onClick={() => setDrawer(false)} />
          <aside className="drawer" aria-label="탐색">
            <div className="drawer-head">
              <button className="icon-btn" onClick={() => setDrawer(false)} aria-label="메뉴 닫기">
                <MenuIcon />
              </button>
              <Brand />
            </div>
            <GuideContent />
          </aside>
      </div>
      <div className="page-manager">{children}</div>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/" className="brand" aria-label="SubTube 홈">
      <Logo size={34} />
      <span className="brand-text">SubTube</span>
    </Link>
  );
}

function Masthead({ onMenu }: { onMenu: () => void }) {
  const { query, setQuery, reload, refreshing, status } = useData();
  const router = useRouter();
  const pathname = usePathname();
  const [draft, setDraft] = useState(query);
  const [focused, setFocused] = useState(false);
  const [overlay, setOverlay] = useState(false); // 좁은 화면: YouTube 앱처럼 전체 화면 검색
  const { collapse } = usePlayer();
  const history = useSearchHistory();
  const inputRef = useRef<HTMLInputElement>(null);

  // 검색어가 바뀌면(주소의 ?q= 복원, 다른 곳에서 지움) 입력칸도 맞춘다.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 외부 검색어와 입력칸 동기화
    setDraft(query);
  }, [query]);

  const narrow = () => window.matchMedia("(max-width: 656px)").matches;

  function run(raw: string) {
    const q = raw.trim();
    setDraft(q);
    setQuery(q);
    if (q) history.add(q);
    inputRef.current?.blur();
    setFocused(false);
    setOverlay(false);
    if (pathname !== "/") router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
  }

  function openOverlay() {
    history.load();
    setOverlay(true);
  }

  // YouTube 처럼 지우면 입력칸에 커서를 둔다(좁은 화면은 검색 화면을 연다).
  function clear() {
    setDraft("");
    setQuery("");
    if (narrow()) openOverlay();
    else requestAnimationFrame(() => inputRef.current?.focus());
  }

  // 검색어가 있으면 좁은 화면에서도 상단바에 검색창을 펼친 채로 둔다.
  const searching = !!query;

  return (
    <header className={`masthead${searching ? " searching" : ""}`}>
      <div className="mh-start">
        {pathname === "/watch" && (
          <button className="icon-btn watch-collapse" onClick={collapse} aria-label="미니 플레이어로 접기" title="미니 플레이어로 접기">
            <ChevronDownIcon />
          </button>
        )}
        <button className="icon-btn" onClick={onMenu} aria-label="메뉴">
          <MenuIcon />
        </button>
        <Brand />
        {status?.mode === "mock" && <span className="mock-tag" title="Google OAuth 키가 없어 가상 데이터를 보여줍니다">MOCK</span>}
      </div>
      <div className="mh-center">
        {searching && (
          <button className="icon-btn search-back" onClick={() => setQuery("")} aria-label="검색 닫기">
            <ArrowLeftIcon />
          </button>
        )}
        <form
          className="searchbox"
          onSubmit={(e) => {
            e.preventDefault();
            run(draft);
          }}
          role="search"
        >
          <div className="search-input">
            {/* YouTube ytSearchboxComponentInnerSearchIcon: 포커스 때만 왼쪽 48px 자리에 보인다 */}
            <span className="search-inner-icon" aria-hidden>
              <SearchIcon size={20} />
            </span>
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={(e) => {
                if (narrow()) {
                  e.currentTarget.blur();
                  openOverlay();
                  return;
                }
                history.load();
                setFocused(true);
              }}
              onBlur={() => setFocused(false)}
              onKeyDown={(e) => e.key === "Escape" && inputRef.current?.blur()}
              placeholder="피드에서 검색"
              aria-label="피드에서 검색"
              role="combobox"
              aria-expanded={focused}
              aria-controls="search-suggest"
              autoComplete="off"
              enterKeyHint="search"
            />
            {draft && (
              <button
                type="button"
                className="search-clear"
                onMouseDown={(e) => e.preventDefault()}
                onClick={clear}
                aria-label="검색어 지우기"
              >
                <CloseIcon />
              </button>
            )}
          </div>
          <button className="search-btn" type="submit" aria-label="검색">
            <SearchIcon />
          </button>
          {focused && (
            <SuggestList
              id="search-suggest"
              className="search-suggest"
              items={history.match(draft)}
              onPick={run}
              onDelete={history.remove}
            />
          )}
        </form>
        <button
          className="circle-btn"
          onClick={() => reload(true)}
          disabled={refreshing}
          aria-label="피드 새로고침"
          title="피드 새로고침"
        >
          <span className={refreshing ? "spin" : undefined}>
            <RefreshIcon />
          </span>
        </button>
      </div>
      <div className="mh-end">
        <button className="icon-btn search-toggle" onClick={openOverlay} aria-label="검색">
          <SearchIcon />
        </button>
        <AccountButton />
      </div>
      <MobileSearch
        open={overlay}
        initial={query}
        history={history}
        onClose={() => setOverlay(false)}
        onSubmit={run}
      />
    </header>
  );
}

type History = ReturnType<typeof useSearchHistory>;

/** 사용자별 최근 검색어(서버 저장). 처음 열 때 한 번 불러온다. */
function useSearchHistory() {
  const [items, setItems] = useState<string[]>([]);
  const loaded = useRef(false);
  return useMemo(
    () => ({
      items,
      load() {
        if (loaded.current) return;
        loaded.current = true;
        // 불러오는 사이 추가한 검색어가 덮이지 않게 합친다.
        getJson<{ items: string[] }>("/api/search-history").then(
          (r) =>
            r.ok &&
            setItems((xs) => {
              const seen = new Set(xs.map((x) => x.toLowerCase()));
              return [...xs, ...r.data.items.filter((x) => !seen.has(x.toLowerCase()))].slice(0, 30);
            }),
        );
      },
      add(q: string) {
        setItems((xs) => [q, ...xs.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 30));
        fetch("/api/search-history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q }),
        }).catch(() => undefined);
      },
      remove(q: string) {
        setItems((xs) => xs.filter((x) => x !== q));
        fetch(`/api/search-history?q=${encodeURIComponent(q)}`, { method: "DELETE" }).catch(() => undefined);
      },
      // 입력 중에는 최근 검색어 중 입력과 일치하는 것만
      match(draft: string) {
        const d = draft.trim().toLowerCase();
        return (d ? items.filter((x) => x.toLowerCase().includes(d)) : items).slice(0, 12);
      },
    }),
    [items],
  );
}

/** 최근 검색어 목록. 넓은 화면은 검색창 아래 드롭다운(YouTube 웹), 좁은 화면은 전체 화면 목록(YouTube 앱). */
function SuggestList({
  id,
  className,
  items,
  onPick,
  onDelete,
  onFill,
}: {
  id?: string;
  className: string;
  items: string[];
  onPick: (q: string) => void;
  onDelete: (q: string) => void;
  onFill?: (q: string) => void;
}) {
  if (!items.length) return null;
  return (
    <ul id={id} className={className} role="listbox" aria-label="최근 검색어">
      {items.map((q) => (
        <li key={q} role="option" aria-selected={false}>
          <button
            type="button"
            className="suggest-item"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(q)}
          >
            <HistoryIcon />
            <span className="suggest-text">{q}</span>
          </button>
          {onFill && (
            <button
              type="button"
              className="icon-btn suggest-fill"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onFill(q)}
              aria-label={`'${q}' 입력칸에 넣기`}
            >
              <ArrowUpLeftIcon />
            </button>
          )}
          <button
            type="button"
            className="suggest-delete"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onDelete(q)}
            aria-label={`'${q}' 검색 기록에서 삭제`}
          >
            {onFill ? <CloseIcon size={20} /> : "삭제"}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * 좁은 화면 검색 화면. 오너가 찍은 YouTube 앱 녹화(60fps)를 프레임 단위로 재면
 * 오른쪽에서 밀려 들어오며 약 150ms(감속), 닫을 때 오른쪽으로 약 150ms(가속) 나간다.
 */
function MobileSearch({
  open,
  initial,
  history,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial: string;
  history: History;
  onClose: () => void;
  onSubmit: (q: string) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const [draft, setDraft] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 열 때 현재 검색어로 시작하고 다음 프레임에 밀어 넣는다
      setDraft(initial);
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), 150);
    return () => window.clearTimeout(t);
  }, [open, initial]);

  // 키보드가 바로 뜨도록 열자마자 포커스(iOS 는 사용자 탭과 같은 흐름이어야 해서 마운트 직후)
  useEffect(() => {
    if (mounted && open) inputRef.current?.focus();
  }, [mounted, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  return (
    <div className={`m-search${shown ? " open" : ""}`} role="dialog" aria-label="검색">
      <form
        className="m-search-bar"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(draft);
        }}
        role="search"
      >
        <button type="button" className="icon-btn" onClick={onClose} aria-label="뒤로">
          <ArrowLeftIcon />
        </button>
        <div className="m-search-input">
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="피드에서 검색"
            aria-label="피드에서 검색"
            autoComplete="off"
            enterKeyHint="search"
          />
          {draft && (
            <button
              type="button"
              className="icon-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setDraft("");
                inputRef.current?.focus();
              }}
              aria-label="검색어 지우기"
            >
              <CloseIcon size={20} />
            </button>
          )}
        </div>
        <button type="submit" className="icon-btn" aria-label="검색">
          <SearchIcon />
        </button>
      </form>
      <SuggestList
        className="m-suggest"
        items={history.match(draft)}
        onPick={onSubmit}
        onDelete={history.remove}
        onFill={(q) => {
          setDraft(q);
          inputRef.current?.focus();
        }}
      />
    </div>
  );
}

function AccountButton() {
  const { status } = useData();
  const [open, setOpen] = useState(false);
  if (!status) return <span className="avatar-btn" />;
  if (status.mode === "live" && !status.loggedIn) {
    return (
      <a className="pill-outline" href="/api/auth/login" data-ga-placement="topbar">
        <span className="g-circle">G</span> 로그인
      </a>
    );
  }
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    // 화면 상태를 모두 초기화하려고 전체 새로고침한다.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.href = "/";
  }
  async function disconnect() {
    if (
      !confirm(
        "SubTube 연결을 해제할까요?\n\nGoogle 권한을 철회하고, 서버에 저장한 내 데이터(토큰, 구독 목록, 고른 채널, 설정, 검색어)를 모두 지웁니다. YouTube 계정의 좋아요·재생목록은 그대로 남습니다.",
      )
    )
      return;
    const res = await fetch("/api/account", { method: "DELETE" });
    if (!res.ok) {
      alert("연결 해제에 실패했습니다. 잠시 뒤 다시 시도하세요.");
      return;
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.href = "/";
  }
  return (
    <div className="account">
      <button className="avatar-btn" onClick={() => setOpen((o) => !o)} aria-label="계정 메뉴" aria-expanded={open}>
        {status.picture ? (
          <img className="avatar-img" src={status.picture} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="avatar-initial">{status.mode === "mock" ? "M" : (status.email?.[0] ?? "나").toUpperCase()}</span>
        )}
      </button>
      {open && (
        <div className="menu" role="menu" onMouseLeave={() => setOpen(false)}>
          <div className="menu-head">
            {status.mode === "mock" ? "목업 모드" : "Google 계정 연결됨"}
            {status.email && <div className="menu-email">{status.email}</div>}
          </div>
          {status.mode === "live" ? (
            <button className="menu-item" role="menuitem" onClick={logout}>
              <LogoutIcon /> 로그아웃
            </button>
          ) : null}
          {status.mode === "live" ? (
            <button className="menu-item" role="menuitem" onClick={disconnect}>
              <LogoutIcon /> 연결 해제 및 데이터 삭제
            </button>
          ) : (
            <div className="menu-note">
              <code>.env.local</code>에 OAuth 키를 넣으면 실제 구독으로 전환됩니다.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function GuideEntry({
  href,
  onClick,
  active,
  icon,
  label,
  trailing,
}: {
  href?: string;
  onClick?: () => void;
  active?: boolean;
  icon: React.ReactNode;
  label: string;
  trailing?: React.ReactNode;
}) {
  const inner = (
    <>
      <span className="ge-icon">{icon}</span>
      <span className="ge-title">{label}</span>
      {trailing}
    </>
  );
  const cls = `guide-entry${active ? " active" : ""}`;
  return href ? (
    <Link href={href} className={cls} onClick={onClick} aria-current={active ? "page" : undefined}>
      {inner}
    </Link>
  ) : (
    <button className={cls} onClick={onClick} aria-pressed={active}>
      {inner}
    </button>
  );
}

function GuideContent() {
  const pathname = usePathname();
  const { channels, selected, channelFilter, setChannelFilter, settings, updateSettings } = useData();
  const inlinePlayback = useInlinePlayback();
  const subs = channels.filter((c) => selected.includes(c.id));
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? subs : subs.slice(0, 7);

  return (
    <div className="guide-scroll">
      <section className="guide-section">
        <GuideEntry
          href="/"
          active={pathname === "/" && !channelFilter}
          icon={<HomeIcon filled={pathname === "/"} />}
          label="피드"
          onClick={() => setChannelFilter(null)}
        />
      </section>

      <section className="guide-section">
        <Link
          href="/channels"
          className={`guide-section-title${pathname === "/channels" ? " active" : ""}`}
          title="채널 고르기 · ID로 추가"
        >
          고른 채널 <ChevronRight size={20} />
          <span className="guide-section-action">관리</span>
        </Link>
        {shown.map((c) => (
          <GuideEntry
            key={c.id}
            href="/"
            active={pathname === "/" && channelFilter === c.id}
            onClick={() => setChannelFilter(c.id)}
            icon={c.thumbnail ? <img className="ge-avatar" src={c.thumbnail} alt="" /> : <span className="ge-avatar" />}
            label={c.title}
          />
        ))}
        {subs.length > 7 && (
          <GuideEntry
            onClick={() => setExpanded((e) => !e)}
            icon={<span className={`chev${expanded ? " up" : ""}`}><ChevronRight /></span>}
            label={expanded ? "간략히 보기" : `${subs.length - 7}개 더보기`}
          />
        )}
        {subs.length === 0 && <p className="guide-note">아직 고른 채널이 없습니다.</p>}
      </section>

      <section className="guide-section">
        <h3 className="guide-section-title static">설정</h3>
        <GuideEntry
          icon={<ShortsOffIcon />}
          label="Shorts 숨기기"
          active={settings.hideShorts}
          onClick={() => updateSettings({ hideShorts: !settings.hideShorts })}
          trailing={<Switch on={settings.hideShorts} />}
        />
        <GuideEntry
          icon={<NewTabIcon />}
          label="새 탭에서 재생"
          active={settings.playMode === "tab"}
          onClick={() => updateSettings({ playMode: settings.playMode === "tab" ? "embed" : "tab" })}
          trailing={<Switch on={settings.playMode === "tab"} />}
        />
      </section>

      <section className="guide-section">
        <GuideEntry
          icon={<PlayInlineIcon />}
          label="피드에서 재생"
          active={inlinePlayback}
          onClick={() => updateSettings({ inlinePlayback: !inlinePlayback })}
          trailing={<Switch on={inlinePlayback} />}
        />
        <ThemeToggle variant="guide" />
      </section>

      <footer className="guide-footer">
        SubTube · 구독을 끊지 않고 고른 채널만 보기
        <br />
        Google 계정이면 누구나 무료로 쓸 수 있습니다
        <br />
        <Link href="/privacy">개인정보처리방침</Link> · <Link href="/terms">이용약관</Link>
        <a
          className="guide-github"
          href="https://github.com/hseunghwan/subtube"
          target="_blank"
          rel="noopener noreferrer"
        >
          <GitHubIcon size={16} />
          GitHub
        </a>
      </footer>
    </div>
  );
}

function Switch({ on }: { on: boolean }) {
  return <span className={`switch${on ? " on" : ""}`} aria-hidden />;
}

function MiniGuide() {
  const pathname = usePathname();
  const { setChannelFilter, reload } = useData();
  return (
    <>
      <Link href="/" className={`mini-entry${pathname === "/" ? " active" : ""}`} onClick={() => setChannelFilter(null)}>
        <HomeIcon filled={pathname === "/"} />
        <span>피드</span>
      </Link>
      <Link href="/channels" className={`mini-entry${pathname === "/channels" ? " active" : ""}`}>
        <ChecklistIcon />
        <span>채널 선택</span>
      </Link>
      <button className="mini-entry" onClick={() => reload(true)}>
        <RefreshIcon />
        <span>새로고침</span>
      </button>
    </>
  );
}
