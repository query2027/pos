import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { NavLink, useLocation, useNavigate, useNavigationType } from "react-router";
import { I, Icon, type IconName } from "./icons";
import { avatarGradient, initials } from "../lib/format";
import { buildQr, snapQrSize } from "../lib/qr";
import { haptic, motionReduced } from "../lib/ui/perf";
import { play } from "../lib/ui/sound";
import { arrival, rubberBand, setBackIntent, setNavIntent, velocityTracker, type Enter } from "../lib/ui/motion";
import { springTo, springTransition } from "../lib/ui/spring";
import { tr, trNode, useLocale, useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { openQuickSearch } from "./QuickSearch";

export function Page({
  title,
  eyebrow,
  back,
  left,
  right,
  children,
  tabs = true,
  push = false,
  hideLarge = false,
  search,
  wide = false,
  grouped = false,
}: {
  title: string;
  eyebrow?: ReactNode;
  back?: boolean | string;
  left?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  tabs?: boolean;
  push?: boolean;
  hideLarge?: boolean;
  search?: boolean;
  wide?: boolean;
  grouped?: boolean;
}) {
  const nav = useNavigate();
  const t = useT();
  const { status } = useAuth();
  const heading = t(title);
  const showSearch = !!search && status === "ready";
  const pop = useNavigationType() === "POP";
  const [enter] = useState<Enter>(() => arrival(push, pop));
  useEffect(() => {
    document.title = `${heading} · pOS`;
  }, [heading]);
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`page ${push ? "push" : "fade"} ${tabs ? "" : "no-tabs"} ${hideLarge ? "hide-large" : ""} ${wide ? "wide" : "auto-cols"}${grouped ? " ios-grouped" : ""}`}
      data-enter={enter}
    >
      <header className="navbar">
        <div className="nav-left">
          {back && (
            <button
              className="circle-btn glass"
              data-back=""
              aria-label={t("Back")}
              onClick={() => {
                setBackIntent();
                if (typeof back === "string") nav(back);
                else if (history.length > 1) nav(-1);
                else nav("/");
              }}
            >
              <I.back />
            </button>
          )}
          {left}
        </div>
        {!hideLarge && (
          <div className="nav-title" aria-hidden="true">
            {heading}
          </div>
        )}
        <div className="nav-right">
          {showSearch && <NavButton icon="search" label="Search" tour="search" onClick={() => openQuickSearch()} />}
          {right}
        </div>
      </header>
      {hideLarge && <h1 className="vh">{heading}</h1>}
      {!hideLarge && (
        <div className="large-title">
          {eyebrow && <div className="eyebrow">{trNode(eyebrow)}</div>}
          <h1 className="t-large" style={{ margin: 0 }}>
            {heading}
          </h1>
        </div>
      )}
      {children}
    </main>
  );
}

export function NavButton({ icon, label, onClick, accent, tour }: { icon: IconName; label: string; onClick: () => void; accent?: boolean; tour?: string }) {
  const t = useT();
  return (
    <button
      className={`circle-btn ${accent ? "accent" : "glass"}`}
      type="button"
      data-tour={tour}
      aria-label={t(label)}
      title={t(label)}
      onClick={() => {
        haptic();
        onClick();
      }}
    >
      <Icon name={icon} />
    </button>
  );
}

export function AccountButton() {
  const t = useT();
  const nav = useNavigate();
  const { me } = useAuth();
  const who = me?.profile?.fullName || me?.user.email || t("You");
  return (
    <button
      type="button"
      className="nav-account"
      data-tour="settings"
      aria-label={t("Settings")}
      title={`${t("Settings")} · ${who}`}
      onClick={() => {
        haptic();
        nav("/settings");
      }}
    >
      <span className="avatar" aria-hidden="true" data-initials={initials(who)} style={{ background: avatarGradient(who) }} />
    </button>
  );
}

export interface Tab {
  to: string;
  label: string;
  icon: IconName;
  badge?: number;
  end?: boolean;
}
const SEARCH_KEY = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K";

export function TabBar({ tabs, onIntent }: { tabs: Tab[]; onIntent?: (to: string) => void }) {
  const tl = useT();
  const { pathname } = useLocation();
  const { me } = useAuth();
  const who = me?.profile?.fullName || me?.user.email || tl("You");
  const role = me?.profile?.role;
  const active = tabs.findIndex((t) => (t.end ? pathname === t.to : pathname === t.to || pathname.startsWith(`${t.to}/`)));
  const lens = useRef({ at: active, moves: 0, dir: 1 });
  if (lens.current.at !== active) {
    if (lens.current.at >= 0 && active >= 0) {
      lens.current.moves += 1;
      lens.current.dir = active > lens.current.at ? 1 : -1;
    }
    lens.current.at = active;
  }
  return (
    <>
      <nav className="tabbar glass" aria-label={tl("Main")} data-tour="tabbar" style={{ "--n": tabs.length, "--i": Math.max(0, active) } as CSSProperties}>
        <NavLink to="/" end className="tab-brand" aria-label={tl("pOS home")}>
          <img src="/icons/icon.svg" alt="" width={36} height={36} />
          <span className="wordmark">
            p<i>{tl("OS")}</i>
          </span>
        </NavLink>
        <div className="tab-list">
          <span
            className={`tab-lens ${active < 0 ? "off" : ""}`}
            data-move={lens.current.moves ? (lens.current.moves % 2 ? "a" : "b") : undefined}
            style={{ "--dir": lens.current.dir } as CSSProperties}
            aria-hidden="true"
          />
          {tabs.map((t, i) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className="tab"
              data-tour={`tab:${t.to}`}
              onClick={() => {
                haptic("nav");
                if (active >= 0 && i !== active) setNavIntent(i > active ? "tab-next" : "tab-prev");
                if (pathname === t.to && window.scrollY > 0)
                  window.scrollTo({
                    top: 0,
                    behavior: motionReduced() ? "auto" : "smooth",
                  });
              }}
              onPointerEnter={() => onIntent?.(t.to)}
              onTouchStart={() => onIntent?.(t.to)}
            >
              <Icon name={t.icon} />
              <span>{tl(t.label)}</span>
              {!!t.badge && (
                <span key={t.badge} className="badge" aria-hidden="true">
                  {t.badge > 9 ? "9+" : t.badge}
                </span>
              )}
              {!!t.badge && <span className="vh">{tl("{n} new", { n: t.badge })}</span>}
            </NavLink>
          ))}
        </div>
        <div className="tab-foot">
          <button
            type="button"
            className="tab-util"
            data-tour="search"
            onClick={() => openQuickSearch()}
            aria-keyshortcuts={SEARCH_KEY === "⌘K" ? "Meta+K" : "Control+K"}
          >
            <I.search />
            <span className="tab-util-label">{tl("Search")}</span>
            <kbd className="tab-kbd" aria-hidden="true">
              {SEARCH_KEY}
            </kbd>
          </button>
          <NavLink to="/settings" className="tab-me">
            <Avatar name={who} />
            <span className="tab-me-text">
              <b>{who}</b>
              {role && <span>{tl(role[0].toUpperCase() + role.slice(1))}</span>}
              <span className="vh">{tl("Settings")}</span>
            </span>
            <I.gear />
          </NavLink>
        </div>
      </nav>
      <button
        type="button"
        className="tab-orb glass"
        data-tour="search"
        aria-label={tl("Search")}
        title={tl("Search")}
        onClick={() => {
          haptic("nav");
          openQuickSearch();
        }}
      >
        <I.search />
      </button>
    </>
  );
}

export function Section({
  title,
  action,
  footer,
  children,
  style,
  className,
}: {
  title?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
}) {
  const l = useLocale();
  return (
    <section className={className ? `section ${className}` : "section"} style={style}>
      {(title || action) && (
        <div className="section-head">
          {title ? <h2>{trNode(title, l)}</h2> : <span />}
          {action}
        </div>
      )}
      {children}
      {footer && <div className="section-foot">{trNode(footer, l)}</div>}
    </section>
  );
}

export function Row({
  icon,
  iconBg,
  avatar,
  title,
  sub,
  value,
  end,
  chevron,
  onClick,
  to,
  danger,
  center,
  className = "",
}: {
  icon?: IconName;
  iconBg?: string;
  avatar?: string;
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  end?: ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  to?: string;
  danger?: boolean;
  center?: boolean;
  className?: string;
}) {
  const nav = useNavigate();
  const l = useLocale();
  const inner = (
    <>
      {icon && (
        <span className="icon-sq" style={{ background: iconBg ?? "var(--accent)" }}>
          <Icon name={icon} />
        </span>
      )}
      {avatar !== undefined && <Avatar name={avatar} />}
      <span className="grow">
        <span className="title" style={{ display: "block" }}>
          {trNode(title, l)}
        </span>
        {sub && (
          <span className="sub" style={{ display: "block" }}>
            {trNode(sub, l)}
          </span>
        )}
      </span>
      {(value !== undefined || end || chevron) && (
        <span className="end">
          {value !== undefined && <span className="value">{value}</span>}
          {end}
          {chevron && <I.chevR className="chev" />}
        </span>
      )}
    </>
  );
  const cls = `row ${danger ? "danger" : ""} ${center ? "center" : ""} ${className}`;
  if (onClick || to) {
    return (
      <button type="button" className={cls} onClick={() => (to ? nav(to) : onClick?.())}>
        {inner}
      </button>
    );
  }
  return <div className={cls}>{inner}</div>;
}

export function Avatar({ name, size }: { name: string; size?: "lg" }) {
  return (
    <span className={`avatar ${size ?? ""}`} aria-hidden="true" style={{ background: avatarGradient(name) }}>
      {initials(name)}
    </span>
  );
}

const STATUS: Record<string, { label: string; cls: string; icon?: IconName }> = {
  paid: { label: "Paid", cls: "green", icon: "check" },
  due: { label: "Due", cls: "orange", icon: "calendar" },
  upcoming: { label: "Upcoming", cls: "gray" },
  partial: { label: "Partly paid", cls: "orange", icon: "rupee" },
  awaiting: { label: "To confirm", cls: "purple", icon: "clock" },
  overdue: { label: "Overdue", cls: "red solid", icon: "alert" },
  open: { label: "Open", cls: "orange" },
  in_progress: { label: "In progress", cls: "blue" },
  done: { label: "Done", cls: "green", icon: "check" },
  pending: { label: "Pending", cls: "purple", icon: "clock" },
  confirmed: { label: "Confirmed", cls: "green", icon: "check" },
  rejected: { label: "Rejected", cls: "red" },
};
export function StatusPill({ status, label, plain }: { status: string; label?: string; plain?: boolean }) {
  const s = STATUS[status] ?? { label: status, cls: "gray" };
  const t = useT();
  return (
    <span className={`pill ${s.cls}`}>
      {!plain && s.icon && <Icon name={s.icon} />}
      {t(label ?? s.label)}
    </span>
  );
}
export const PRIORITY_COLOR: Record<string, string> = {
  high: "var(--red)",
  medium: "var(--orange)",
  low: "var(--green)",
};
export const PRIORITY_TEXT: Record<string, string> = {
  high: "var(--red-text)",
  medium: "var(--orange-text)",
  low: "var(--green-text)",
};
const PRIORITY: Record<string, { short: string; long: string; cls: string }> = {
  high: { short: "Urgent", long: "Urgent", cls: "red" },
  medium: { short: "Medium", long: "Medium priority", cls: "orange" },
  low: { short: "Low", long: "Low priority", cls: "green" },
};
export function priorityLabel(priority: string, long = false): string {
  const p = PRIORITY[priority] ?? PRIORITY.medium;
  return tr(long ? p.long : p.short);
}
export function PriorityPill({ priority }: { priority: string }) {
  useT();
  return <span className={`pill ${(PRIORITY[priority] ?? PRIORITY.medium).cls}`}>{priorityLabel(priority)}</span>;
}

export function Skeleton({ rows = 3, avatar = true }: { rows?: number; avatar?: boolean }) {
  const t = useT();
  return (
    <div className="list" aria-busy="true" aria-label={t("Loading")}>
      {Array.from({ length: rows }, (_, i) => (
        <div className="sk-row" key={i}>
          {avatar && <div className="sk" style={{ width: 40, height: 40, borderRadius: 20 }} />}
          <div style={{ flex: 1 }}>
            <div className="sk" style={{ height: 14, width: `${60 - i * 7}%` }} />
            <div className="sk" style={{ height: 12, width: `${38 + i * 5}%`, marginTop: 8 }} />
          </div>
          <div className="sk" style={{ height: 22, width: 64, borderRadius: 11 }} />
        </div>
      ))}
    </div>
  );
}
export function SkeletonPage({ variant = "home" }: { variant?: "home" | "list" | "detail" }) {
  if (variant === "list")
    return (
      <div className="section stack-12">
        <div className="sk" style={{ height: 36, borderRadius: 18 }} />
        <Skeleton rows={6} />
      </div>
    );
  if (variant === "detail")
    return (
      <div className="section stack-12">
        <div className="sk" style={{ height: 120, borderRadius: 26 }} />
        <div className="sk" style={{ height: 50, borderRadius: 25 }} />
        <Skeleton rows={3} avatar={false} />
      </div>
    );
  return (
    <div className="section stack-12">
      <div className="sk" style={{ height: 96, borderRadius: 26 }} />
      <div className="sk" style={{ height: 150, borderRadius: 28 }} />
      <Skeleton rows={3} />
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: ReactNode }) {
  const t = useT();
  return (
    <div className="empty">
      <div className="em-ic">
        <Icon name={icon} />
      </div>
      <h2>{t(title)}</h2>
      <p>{t(text)}</p>
      {action}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: { message: string; status?: number }; retry?: () => void }) {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const t = useT();
  return (
    <Empty
      icon={offline ? "wifiOff" : "alert"}
      title={offline ? "You're offline" : "Couldn't load this"}
      text={offline ? "pOS needs a connection to show the latest rent and requests. We'll be ready when you're back online." : error.message}
      action={
        retry && (
          <button className="btn tinted md auto" onClick={retry}>
            {t("Try again")}
          </button>
        )
      }
    />
  );
}

type ToastAction = { label: string; run: () => void };
type ToastT = {
  id: number;
  text: string;
  icon: IconName;
  out?: boolean;
  action?: ToastAction;
};
type ToastFn = (text: string, icon?: IconName, action?: ToastAction) => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastT | null>(null);
  const timer = useRef<number>(0);
  const hide = useCallback((id: number) => {
    setToast((t) => (t && t.id === id ? { ...t, out: true } : t));
    timer.current = window.setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), 260);
  }, []);
  const show = useCallback<ToastFn>(
    (text, icon = "checkCircle", action) => {
      clearTimeout(timer.current);
      const id = Date.now();
      setToast({ id, text, icon, action });
      timer.current = window.setTimeout(() => hide(id), action ? 5200 : 2400);
    },
    [hide],
  );
  const l = useLocale();
  const tdrag = useRef<{ y: number; dy: number } | null>(null);
  const ttrack = useRef(velocityTracker());
  const onToastDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest(".toast-action")) return;
    clearTimeout(timer.current);
    tdrag.current = { y: e.clientY, dy: 0 };
    ttrack.current.reset();
    ttrack.current.track(0);
    e.currentTarget.style.transition = "none";
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onToastMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = tdrag.current;
    if (!d) return;
    const raw = e.clientY - d.y;
    d.dy = raw <= 0 ? raw : rubberBand(raw, 18);
    // Track what is on screen (after the rubber band) so the release spring starts at the visible speed.
    ttrack.current.track(d.dy);
    e.currentTarget.style.translate = `0 ${d.dy.toFixed(1)}px`;
  };
  const onToastUp = (e: React.PointerEvent<HTMLDivElement>, id: number, hasAction: boolean) => {
    const d = tdrag.current;
    tdrag.current = null;
    if (!d) return;
    const el = e.currentTarget;
    const v = ttrack.current.velocity();
    const tapped = Math.abs(d.dy) < 4;
    const still = motionReduced();
    if (d.dy < -18 || v < -0.35 || (tapped && !hasAction)) {
      // Thrown up: keep the flick's speed on the way out (the exit animation fades it meanwhile).
      const to = Math.min(d.dy, 0) - 30;
      el.style.transition = still ? "none" : springTransition("translate", springTo(d.dy, to, Math.min(0, v), "snappy"));
      el.style.translate = `0 ${to}px`;
      hide(id);
    } else {
      el.style.transition = still ? "none" : springTransition("translate", springTo(d.dy, 0, v, "bouncy"));
      el.style.translate = "";
      timer.current = window.setTimeout(() => hide(id), hasAction ? 4000 : 1800);
    }
  };
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className={`toast-wrap ${toast?.action ? "has-action" : ""}`} role="status" aria-live="polite">
        {toast && (
          <div
            key={toast.id}
            className={`toast ${toast.out ? "out" : ""}`}
            onPointerDown={onToastDown}
            onPointerMove={onToastMove}
            onPointerUp={(e) => onToastUp(e, toast.id, !!toast.action)}
            onPointerCancel={(e) => onToastUp(e, toast.id, !!toast.action)}
          >
            <Icon
              name={toast.icon}
              className={toast.icon === "checkCircle" ? "toast-pop" : undefined}
              style={{ color: toast.icon === "alert" ? "#ff6961" : "#30d158" }}
            />
            <span className="toast-text">{trNode(toast.text, l)}</span>
            {toast.action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  haptic();
                  toast.action?.run();
                  clearTimeout(timer.current);
                  hide(toast.id);
                }}
              >
                {trNode(toast.action.label, l)}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

const WIDE_QUERY = "(min-width: 768px) and (min-height: 500px)";

function useWideScreen(): boolean {
  const [wide, setWide] = useState(() => typeof matchMedia === "function" && matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(WIDE_QUERY);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  onDone,
  doneLabel = "Done",
  doneDisabled,
  busy,
  dock = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  onDone?: () => void;
  doneLabel?: string;
  doneDisabled?: boolean;
  busy?: boolean;
  dock?: boolean;
}) {
  const wideScreen = useWideScreen();
  const docked = dock && wideScreen;
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  const tracker = useRef(velocityTracker());
  const closingRef = useRef(false);
  const dragApi = useRef({
    start: (_y: number) => {},
    move: (_y: number) => {},
    end: () => {},
  });
  const dockedRef = useRef(docked);
  dockedRef.current = docked;
  const tl = useT();

  useEffect(() => {
    if (open) {
      if (!mounted && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
      if (!mounted) play("open");
      setMounted(true);
      setClosing(false);
    } else if (mounted) {
      play("close");
      setClosing(true);
      const t = setTimeout(() => {
        setMounted(false);
        setClosing(false);
      }, 270);
      return () => clearTimeout(t);
    }
  }, [open]);

  useLayoutEffect(() => {
    const panel = sheet.current;
    if (!mounted || !panel) return;
    const previous = opener.current;
    if (!panel.contains(document.activeElement)) panel.focus();
    const onKey = (e: KeyboardEvent) => {
      const roots = document.querySelectorAll(".sheet-root");
      if (roots[roots.length - 1] !== panel.parentElement || e.defaultPrevented) return;
      if (dockedRef.current && !panel.contains(document.activeElement)) return;
      if (dockedRef.current && e.key === "Tab") return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      } else if (e.key === "Tab") {
        const items = [...panel.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex]")].filter(
          (item) =>
            item.tabIndex >= 0 &&
            !item.matches(":disabled") &&
            !item.closest("[inert]") &&
            item.getClientRects().length > 0 &&
            getComputedStyle(item).visibility === "visible",
        );
        const first = items[0];
        const last = items.at(-1);
        const active = document.activeElement;
        if (!first || !panel.contains(active) || active === panel || active === (e.shiftKey ? first : last)) {
          e.preventDefault();
          ((e.shiftKey ? last : first) ?? panel).focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const active = document.activeElement;
      if ((active === document.body || panel.contains(active)) && previous?.isConnected) previous.focus();
    };
  }, [mounted]);

  dragApi.current = {
    start(y: number) {
      const el = sheet.current;
      if (!el || closingRef.current) return;
      drag.current = { y, t: performance.now(), dy: 0 };
      tracker.current.reset();
      tracker.current.track(0);
      el.style.animation = "none";
      el.style.transition = "none";
      el.parentElement?.setAttribute("data-drag", "");
    },
    move(y: number) {
      const el = sheet.current;
      const d = drag.current;
      if (!d || !el) return;
      const raw = y - d.y;
      tracker.current.track(raw);
      d.dy = raw >= 0 ? raw : rubberBand(raw, 56);
      el.style.transform = `translate3d(0, ${d.dy.toFixed(1)}px, 0)`;
      el.parentElement?.style.setProperty("--sheet-p", Math.min(1, Math.max(0, d.dy) / Math.max(1, el.offsetHeight)).toFixed(3));
    },
    end() {
      const el = sheet.current;
      const d = drag.current;
      drag.current = null;
      if (!d || !el) return;
      const root = el.parentElement;
      const v = tracker.current.velocity();
      const h = el.offsetHeight;
      const projected = d.dy + Math.max(0, v) * 200;
      const dismiss = d.dy > 8 && v > -0.1 && (projected > h * 0.5 || v > 0.9 || d.dy > 160);
      const still = motionReduced();
      if (dismiss) {
        // Velocity spring towards just below the screen. Snappy covers ~90% of the travel in about half its
        // duration, so the sheet is off screen early; the tail plays out during the 270 ms close.
        const s = springTo(d.dy, h * 1.05, Math.max(0, v), "snappy");
        const ms = still ? 0 : Math.min(320, s.duration);
        root?.setAttribute("data-drag", "release");
        root?.style.setProperty("--release-ms", `${ms}ms`);
        root?.style.setProperty("--sheet-p", "1");
        el.style.transition = still ? "none" : springTransition("transform", s);
        el.style.transform = "translate3d(0, 105%, 0)";
        closingRef.current = true;
        setTimeout(() => closeRef.current(), Math.max(0, ms - 30));
      } else {
        // Springs back up carrying the finger's speed: a quick flick up snaps, a slow let-go settles softly.
        const s = springTo(d.dy, 0, v, "bouncy");
        const ms = still ? 0 : s.duration;
        root?.setAttribute("data-drag", "release");
        root?.style.setProperty("--release-ms", `${Math.min(ms, 420)}ms`);
        root?.style.setProperty("--sheet-p", "0");
        el.style.transition = still ? "none" : springTransition("transform", s);
        el.style.transform = "";
        setTimeout(() => {
          if (drag.current || closingRef.current) return;
          root?.removeAttribute("data-drag");
        }, ms);
      }
    },
  };

  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el || closing === closingRef.current) return;
    closingRef.current = false;
    el.style.animation = "";
    el.style.transition = "";
    el.style.transform = "";
    el.parentElement?.removeAttribute("data-drag");
  }, [closing]);

  useEffect(() => {
    closingRef.current = false;
    const body = sheet.current?.querySelector<HTMLElement>(".sheet-body");
    if (!mounted || docked || !body) return;
    let y0 = 0,
      x0 = 0,
      mode: "idle" | "scroll" | "drag" = "idle";
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      y0 = e.touches[0].clientY;
      x0 = e.touches[0].clientX;
      mode = "idle";
    };
    const onMove = (e: TouchEvent) => {
      const y = e.touches[0].clientY;
      if (mode === "idle") {
        const dy = y - y0;
        const dx = e.touches[0].clientX - x0;
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        const target = e.target as Element | null;
        if (dy > 0 && Math.abs(dy) > Math.abs(dx) && body.scrollTop <= 0 && !target?.closest("input[type='range'], textarea, .qr, canvas, [data-no-swipe]")) {
          mode = "drag";
          dragApi.current.start(y0 + 6);
        } else {
          mode = "scroll";
          return;
        }
      }
      if (mode !== "drag") return;
      if (e.cancelable) e.preventDefault();
      dragApi.current.move(y);
    };
    const onEnd = () => {
      if (mode === "drag") dragApi.current.end();
      mode = "idle";
    };
    body.addEventListener("touchstart", onStart, { passive: true });
    body.addEventListener("touchmove", onMove, { passive: false });
    body.addEventListener("touchend", onEnd, { passive: true });
    body.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      body.removeEventListener("touchstart", onStart);
      body.removeEventListener("touchmove", onMove);
      body.removeEventListener("touchend", onEnd);
      body.removeEventListener("touchcancel", onEnd);
    };
  }, [mounted, docked]);

  if (!mounted) return null;

  const onDown = (e: React.PointerEvent) => {
    if (docked || (e.target as HTMLElement).closest("button")) return;
    dragApi.current.start(e.clientY);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => dragApi.current.move(e.clientY);
  const onUp = () => dragApi.current.end();

  return createPortal(
    <div
      className={`sheet-root ${closing ? "closing" : ""} ${docked ? "docked" : ""}`}
      role="dialog"
      aria-modal={docked ? "false" : "true"}
      aria-label={tl(title)}
    >
      {!docked && <div className="scrim" onClick={onClose} />}
      <div ref={sheet} tabIndex={-1} className={`sheet ${closing ? "closing" : ""}`}>
        <div className="sheet-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <button className="circle-btn plain" aria-label={tl("Close")} onClick={onClose}>
            <I.x />
          </button>
          <h3>{tl(title)}</h3>
          {onDone ? (
            <button
              className="circle-btn accent"
              aria-label={tl(doneLabel)}
              disabled={doneDisabled || busy}
              style={{ opacity: doneDisabled ? 0.35 : 1 }}
              onClick={() => {
                haptic();
                onDone();
              }}
            >
              {busy ? <Spinner /> : <I.check />}
            </button>
          ) : (
            <span />
          )}
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Spinner({ size = 20 }: { size?: number }) {
  const t = useT();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={t("Working")} style={{ animation: "spin 0.8s linear infinite" }}>
      <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const counted = new Set<string>();
export function CountUp({ value, format, id, duration = 900 }: { value: number; format: (n: number) => string; id: string; duration?: number }) {
  const [shown, setShown] = useState(() => (counted.has(id) || motionReduced() ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    counted.add(id);
    const start = from.current;
    if (start === value || motionReduced()) {
      from.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      const n = Math.round(start + (value - start) * eased);
      from.current = n;
      setShown(n);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, id, duration]);
  return (
    <span className="count-up">
      <span aria-hidden="true">{format(shown)}</span>
      <span className="vh">{format(value)}</span>
    </span>
  );
}

export function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  stack,
  inputMode,
  prefix,
  big,
  autoFocus,
  maxLength,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  stack?: boolean;
  inputMode?: "numeric" | "tel" | "email" | "text" | "decimal";
  prefix?: string;
  big?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
  autoComplete?: string;
}) {
  const id = useRef(`f${Math.random().toString(36).slice(2, 8)}`).current;
  const t = useT();
  placeholder = placeholder && t(placeholder);
  return (
    <div className={`field ${stack || big ? "stack" : ""} ${big ? "big" : ""}`}>
      <label htmlFor={id}>{t(label)}</label>
      <div className="hstack" style={{ flex: 1, gap: 4 }}>
        {prefix && <span className="prefix">{prefix}</span>}
        {type === "textarea" ? (
          <textarea id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} maxLength={maxLength} />
        ) : (
          <input
            id={id}
            type={type}
            value={value}
            placeholder={placeholder}
            inputMode={inputMode}
            autoFocus={autoFocus}
            maxLength={maxLength}
            autoComplete={autoComplete}
            enterKeyHint="next"
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </div>
    </div>
  );
}

export function SelectField<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  const id = useRef(`s${Math.random().toString(36).slice(2, 8)}`).current;
  const t = useT();
  return (
    <div className="field">
      <label htmlFor={id}>{t(label)}</label>
      <select
        id={id}
        value={String(value)}
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value);
          if (o) onChange(o.value);
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {t(o.label)}
          </option>
        ))}
      </select>
    </div>
  );
}

export function MenuPicker<T extends string | number>({
  label,
  value,
  onChange,
  options,
  active = false,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  active?: boolean;
}) {
  const t = useT();
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <label className={`menu-picker${active ? " active" : ""}`}>
      <span className="menu-picker-value">{current?.label ?? ""}</span>
      <I.chevUD className="menu-picker-chev" />
      <select
        aria-label={t(label)}
        value={String(value)}
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value);
          if (o) {
            haptic("tap");
            onChange(o.value);
          }
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Toggle({
  label,
  sub,
  checked,
  onChange,
  disabled = false,
  reason,
}: {
  label: string;
  sub?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  reason?: string;
}) {
  const t = useT();
  const id = useId();
  const note = disabled && reason ? reason : sub;
  return (
    <label className={`row toggle-row${disabled ? " is-disabled" : ""}${checked ? " is-on" : ""}`}>
      <span className="grow">
        <span className="title" style={{ display: "block" }}>
          {t(label)}
        </span>
        {note && (
          <span id={`${id}-note`} className="sub" style={{ display: "block", whiteSpace: "normal" }}>
            {disabled && reason && <I.lock className="toggle-lock" aria-hidden="true" />}
            {t(note)}
          </span>
        )}
      </span>
      <span className="switch-state" aria-hidden="true">
        {t(checked ? "On" : "Off")}
      </span>
      <span className="switch">
        <input
          type="checkbox"
          role="switch"
          aria-label={t(label)}
          aria-describedby={note ? `${id}-note` : undefined}
          checked={checked}
          disabled={disabled}
          onChange={(e) => {
            haptic(e.target.checked ? "toggleOn" : "toggleOff");
            onChange(e.target.checked);
          }}
        />
        <span />
      </span>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  const i = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const t = useT();
  return (
    <div className="seg" role="group" aria-label={t(label)} style={{ "--n": options.length, "--i": i } as CSSProperties}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => {
            if (o.value !== value) haptic("nav");
            onChange(o.value);
          }}
        >
          {t(o.label)}
        </button>
      ))}
    </div>
  );
}

export function FormError({ text }: { text: string }) {
  const t = useT();
  return text ? (
    <div className="form-error" role="alert">
      {t(text)}
    </div>
  ) : null;
}

export function QR({ text, label, size = 220, caption }: { text: string; label: string; size?: number; caption?: ReactNode }) {
  const [qr, setQr] = useState<{ svg: string; count: number } | null>(null);
  useEffect(() => {
    let alive = true;
    buildQr(text).then((q) => {
      if (alive) setQr(q);
    });
    return () => {
      alive = false;
    };
  }, [text]);
  const px = qr ? snapQrSize(qr.count, size) : size;
  return (
    <figure className="qr" role="img" aria-label={label}>
      {qr ? (
        <div className="qr-code" style={{ width: px }} dangerouslySetInnerHTML={{ __html: qr.svg }} />
      ) : (
        <div className="qr-code sk" style={{ width: size }} />
      )}
      {caption ? <figcaption className="qr-caption">{caption}</figcaption> : null}
    </figure>
  );
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function Lightbox({ src, onClose }: { src: string | null; onClose: () => void }) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const view = useRef({ s: 1, x: 0, y: 0 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef({
    dist: 0,
    s0: 1,
    x0: 0,
    y0: 0,
    mx: 0,
    my: 0,
    moved: false,
    lastTap: 0,
    downY: 0,
    downX: 0,
  });
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!src) return;
    view.current = { s: 1, x: 0, y: 0 };
    const previous = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      } else if (e.key === "Tab") {
        e.preventDefault();
        root.current?.querySelector<HTMLElement>("button")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, [src]);

  if (!src) return null;

  const paint = (active: boolean, drag = 0) => {
    const el = root.current;
    if (!el) return;
    const v = view.current;
    el.style.setProperty("--ls", v.s.toFixed(3));
    el.style.setProperty("--lx", `${v.x.toFixed(1)}px`);
    el.style.setProperty("--ly", `${(v.y + drag).toFixed(1)}px`);
    el.style.setProperty("--ldrag", Math.min(1, Math.abs(drag) / 300).toFixed(3));
    el.toggleAttribute("data-active", active);
    el.toggleAttribute("data-zoomed", v.s > 1.01);
    el.toggleAttribute("data-closing-drag", drag !== 0);
  };
  const clamp = () => {
    const v = view.current;
    if (v.s <= 1) {
      v.s = 1;
      v.x = 0;
      v.y = 0;
      return;
    }
    const mx = (window.innerWidth * (v.s - 1)) / 2;
    const my = (window.innerHeight * (v.s - 1)) / 2;
    v.x = Math.max(-mx, Math.min(mx, v.x));
    v.y = Math.max(-my, Math.min(my, v.y));
  };
  const zoomAt = (s: number, cx: number, cy: number) => {
    const v = view.current;
    const next = Math.max(1, Math.min(5, s));
    const ox = cx - window.innerWidth / 2;
    const oy = cy - window.innerHeight / 2;
    v.x = ox - ((ox - v.x) * next) / v.s;
    v.y = oy - ((oy - v.y) * next) / v.s;
    v.s = next;
    clamp();
  };

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = g.current;
    const v = view.current;
    st.moved = false;
    st.s0 = v.s;
    st.x0 = v.x;
    st.y0 = v.y;
    st.downX = e.clientX;
    st.downY = e.clientY;
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      st.dist = Math.hypot(a.x - b.x, a.y - b.y);
      st.mx = (a.x + b.x) / 2;
      st.my = (a.y + b.y) / 2;
    }
  };
  const onMove = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = g.current;
    const v = view.current;
    if (Math.hypot(e.clientX - st.downX, e.clientY - st.downY) > 8) st.moved = true;
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (st.dist > 0) {
        v.s = st.s0;
        v.x = st.x0;
        v.y = st.y0;
        zoomAt((st.s0 * d) / st.dist, st.mx, st.my);
        v.x += (a.x + b.x) / 2 - st.mx;
        v.y += (a.y + b.y) / 2 - st.my;
        clamp();
      }
      paint(true);
    } else if (pts.current.size === 1) {
      if (v.s > 1) {
        v.x = st.x0 + (e.clientX - st.downX);
        v.y = st.y0 + (e.clientY - st.downY);
        clamp();
        paint(true);
      } else {
        paint(true, e.clientY - st.downY);
      }
    }
  };
  const onUp = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.delete(e.pointerId);
    const st = g.current;
    const v = view.current;
    if (pts.current.size === 1) {
      const [p] = [...pts.current.values()];
      st.downX = p.x;
      st.downY = p.y;
      st.x0 = v.x;
      st.y0 = v.y;
      st.dist = 0;
      return;
    }
    if (pts.current.size) return;
    const dy = e.clientY - st.downY;
    if (v.s <= 1 && st.moved && Math.abs(dy) > 110) {
      haptic("nav");
      onClose();
      return;
    }
    if (!st.moved) {
      const now = performance.now();
      if (now - st.lastTap < 300) {
        st.lastTap = 0;
        if (v.s > 1.01) view.current = { s: 1, x: 0, y: 0 };
        else zoomAt(2.5, e.clientX, e.clientY);
        haptic("nav");
        paint(false);
        return;
      }
      st.lastTap = now;
      if (v.s <= 1.01)
        setTimeout(() => {
          if (g.current.lastTap === now && view.current.s <= 1.01) closeRef.current();
        }, 300);
    }
    clamp();
    paint(false);
  };
  const onWheel = (e: React.WheelEvent) => {
    zoomAt(view.current.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
    paint(false);
  };

  return createPortal(
    <div
      ref={root}
      className="lightbox zoomable"
      role="dialog"
      aria-modal="true"
      aria-label={t("Photo")}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
    >
      <img src={src} alt="" draggable={false} />
      <button
        className="circle-btn glass"
        style={{
          position: "absolute",
          top: "calc(var(--safe-t) + 12px)",
          right: 16,
          color: "#fff",
        }}
        aria-label={t("Close")}
        onClick={onClose}
      >
        <I.x />
      </button>
      <span className="lightbox-hint">{t("Pinch or double-tap to zoom · swipe down to close")}</span>
    </div>,
    document.body,
  );
}
