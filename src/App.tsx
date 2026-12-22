import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home as HomeIcon, Map, BookOpen, NotebookPen, Search, Zap, Flame, Settings as SettingsIcon, Menu, X,
  Moon, Sun, ClipboardList, Repeat, BarChart3, FlaskConical, PenLine, Library, Check, CloudOff, Cloud, Copy, CalendarDays, Sparkles, Compass,
  PanelLeftClose, PanelLeftOpen, LogOut, WifiOff, RefreshCw,
} from 'lucide-react';
import { useStore, status, boot, get, all, put, merge, replaceAll, retryFailed, signIn, signOut, browserCopy, installShared, loadStarter, COLLS } from './store';
import { Ctx, Route, Confirm, Modal, saveFile, useApp, hasClaude } from './lib';
import { BACKGROUNDS, AIMS, CAPTURE_TYPES, createNote, currentCourse, flatLessons, resumeTarget, settings, setSetting, streak } from './model';
import { restoreFromFile, prepStarter } from './backup';
import { Home } from './views/Home';
import { Curriculum } from './views/Curriculum';
import { Lesson } from './views/Lesson';
import { Notes } from './views/Notes';
import { Settings, Roadmap } from './views/Settings';
import { Assignments } from './views/Assignments';
import { Revision } from './views/Revision';
import { Projects } from './views/Projects';
import { Journal, Resources } from './views/Journal';
import { Planner } from './views/Planner';
import { Analytics } from './views/Analytics';
import { Mentor } from './views/Mentor';
import { Guide } from './views/Guide';
import { FocusButton } from './focus';
import { dueCards } from './srs';
import { RichTextEditor } from './components/RichTextEditor';
import { NAV_PINNED_STORAGE_KEY, resolveSidebarCollapsed, toggleSidebarState } from './videoProgress';

const VIEWS = ['home', 'curriculum', 'lesson', 'notes', 'assignments', 'projects', 'revision', 'planner', 'analytics', 'journal', 'resources', 'mentor', 'guide', 'roadmap', 'settings'];
// claude.ai reserves #settings, so that view lives under another hash name.
const toHash = (v: string) => (v === 'settings' ? 'preferences' : v);
const fromHash = (h: string) => (h === 'preferences' ? 'settings' : VIEWS.includes(h) && h !== 'settings' ? h : '');
const NAV = [
  { view: 'home', label: 'Home', icon: HomeIcon },
  { view: 'curriculum', label: 'My Curriculum', icon: Map },
  { view: 'lesson', label: 'My Lessons', icon: BookOpen },
  { view: 'notes', label: 'Notes & Knowledge', icon: NotebookPen },
  { view: 'assignments', label: 'Assignments', icon: ClipboardList },
  { view: 'projects', label: 'Projects', icon: FlaskConical },
  { view: 'revision', label: 'Revision Center', icon: Repeat },
  { view: 'planner', label: 'Weekly Planner', icon: CalendarDays },
  { view: 'analytics', label: 'Analytics', icon: BarChart3 },
  { view: 'journal', label: 'Learning Journal', icon: PenLine },
  { view: 'resources', label: 'Resources', icon: Library },
  { view: 'mentor', label: 'AI Mentor', icon: Sparkles },
  { view: 'guide', label: 'How to study', icon: Compass },
  // The AI Mentor runs on the owner's Claude account, so it is offered only where that exists.
].filter((n) => n.view !== 'mentor' || hasClaude);

declare const __BUILD__: string;
const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';
/** Asks the site which build is current. Resolves to the newer build id, or '' when up to date. */
async function newerBuild(): Promise<string> {
  if (BUILD === 'dev' || hasClaude) return '';
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    const v = res.ok ? (await res.json()).build : '';
    return v && v !== BUILD ? String(v) : '';
  } catch { return ''; }
}

const hostTheme = document.documentElement.getAttribute('data-theme');
function applyTheme(theme: string) {
  const el = document.documentElement;
  if (theme === 'light' || theme === 'dark') el.setAttribute('data-theme', theme);
  else if (hostTheme) el.setAttribute('data-theme', hostTheme);
  else el.removeAttribute('data-theme');
}
const isDark = () => {
  const t = document.documentElement.getAttribute('data-theme');
  return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

export function App() {
  useStore();
  const [route, setRoute] = useState<Route>(() => {
    return { view: fromHash(location.hash.slice(1)) || 'home' };
  });
  const [drawer, setDrawer] = useState(false);
  const [navPinnedCollapsed, setNavPinnedCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NAV_PINNED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [lessonNavExpanded, setLessonNavExpanded] = useState(false);
  const [railTooltip, setRailTooltip] = useState<{ label: string; top: number; left: number } | null>(null);
  const [palette, setPalette] = useState(false);
  const [capture, setCapture] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, setToast] = useState<{ msg: string; action?: { label: string; run: () => void } } | null>(null);
  const [manual, setManual] = useState<{ filename: string; text: string } | null>(null);
  const toastTimer = useRef<any>(null);

  useEffect(() => { boot(); }, []);
  const theme = settings().theme;
  useEffect(() => applyTheme(theme), [theme]);

  const navCollapsed = resolveSidebarCollapsed(route.view, navPinnedCollapsed, lessonNavExpanded);

  useEffect(() => {
    if (route.view !== 'lesson') {
      setLessonNavExpanded(false);
    }
    setRailTooltip(null);
  }, [route.view]);

  useEffect(() => {
    if (!navCollapsed) setRailTooltip(null);
  }, [navCollapsed]);

  const toggleSidebar = useCallback(() => {
    const next = toggleSidebarState(route.view, navPinnedCollapsed, lessonNavExpanded);
    setNavPinnedCollapsed(next.pinnedCollapsed);
    setLessonNavExpanded(next.lessonExpanded);
    try {
      localStorage.setItem(NAV_PINNED_STORAGE_KEY, next.pinnedCollapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
    setRailTooltip(null);
  }, [route.view, navPinnedCollapsed, lessonNavExpanded]);

  const showRailTip = useCallback(
    (label: string, el: HTMLElement) => {
      if (!navCollapsed) return;
      const r = el.getBoundingClientRect();
      setRailTooltip({ label, top: r.top + r.height / 2, left: r.right + 10 });
    },
    [navCollapsed],
  );

  const go = useCallback((r: Route) => {
    setRoute(r);
    setDrawer(false);
    if (location.hash.slice(1) !== toHash(r.view)) history.replaceState(null, '', `#${toHash(r.view)}`);
  }, []);
  useEffect(() => {
    const onHash = () => { const h = fromHash(location.hash.slice(1)); if (h) setRoute((r) => (r.view === h ? r : { view: h })); };
    window.addEventListener('hashchange', onHash);
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (e.defaultPrevented) return;
        const t = e.target;
        if (t instanceof HTMLElement && t.closest('[data-rich-editor="true"]')) return;
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('keydown', onKey); };
  }, []);

  const [stale, setStale] = useState('');
  useEffect(() => {
    let last = 0;
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 5 * 60000) return;
      last = Date.now();
      newerBuild().then((v) => v && setStale(v));
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  const api = useMemo(() => ({
    route, go,
    confirm: (c: Confirm) => setConfirm(c),
    toast: (msg: string, action?: { label: string; run: () => void }) => {
      setToast({ msg, action });
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), action ? 4200 : 3200);
    },
    openPalette: () => setPalette(true),
    openCapture: () => setCapture(true),
    exportText: async (filename: string, text: string, mime?: string) => {
      const r = await saveFile(filename, text, mime);
      if (r === 'saved') api.toast(`Saved ${filename}`);
      else if (r === 'manual') setManual({ filename, text });
    },
  }), [route, go]) as any;

  const confirmModal = confirm && (
    <Modal title={confirm.title} onClose={() => setConfirm(null)}>
      {confirm.body && <p className="muted">{confirm.body}</p>}
      <div className="modal-actions">
        <button className="btn" onClick={() => setConfirm(null)}>Cancel</button>
        <button className={`btn ${confirm.danger ? 'danger' : 'primary'}`} autoFocus onClick={() => { confirm.onYes(); setConfirm(null); }}>{confirm.action}</button>
      </div>
    </Modal>
  );

  if (status.phase === 'loading' || status.phase === 'slow') {
    return (
      <div className="center-screen">
        <div className="brand-mark">PL</div>
        <p className="muted">{status.phase === 'slow' ? 'Your saved data can\u2019t be reached yet. Still trying\u2026' : 'Opening your lab\u2026'}</p>
      </div>
    );
  }
  if (status.phase === 'unconfirmed') {
    return (
      <div className="center-screen">
        <div className="brand-mark">PL</div>
        <h1 className="serif">Couldn’t confirm your saved data</h1>
        <p className="muted measure">The connection to your saved data did not answer in full, so nothing is shown to avoid overwriting it. {status.error}</p>
        <button className="btn primary" onClick={() => { status.phase = 'loading'; boot(); }}>Try again</button>
      </div>
    );
  }
  if (status.phase === 'signin') return <SignIn />;
  if (!get('meta', 'app')) return <Ctx.Provider value={api}><Setup />{confirmModal}{toast && <div className="toast" role="status"><span>{toast.msg}</span></div>}</Ctx.Provider>;

  const st = streak();
  const View = ({ home: Home, curriculum: Curriculum, lesson: Lesson, notes: Notes, roadmap: Roadmap, settings: Settings, assignments: Assignments, projects: Projects, revision: Revision, planner: Planner, analytics: Analytics, journal: Journal, resources: Resources, mentor: hasClaude ? Mentor : Home, guide: Guide } as any)[route.view] || Home;
  const due = dueCards().length;

  return (
    <Ctx.Provider value={api}>
      <div
        className={`shell ${drawer ? 'drawer-open' : ''} ${navCollapsed ? 'nav-collapsed' : ''}`}
        data-nav-collapsed={navCollapsed ? 'true' : 'false'}
      >
        <aside className="sidebar" aria-label="Main navigation">
          <div className="brand">
            <button
              type="button"
              className="icon-btn sidebar-toggle hide-mobile"
              data-testid="sidebar-toggle"
              aria-label={navCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
              aria-expanded={!navCollapsed}
              onClick={toggleSidebar}
              onMouseEnter={(e) => showRailTip('Expand navigation', e.currentTarget)}
              onFocus={(e) => showRailTip('Expand navigation', e.currentTarget)}
              onMouseLeave={() => setRailTooltip(null)}
              onBlur={() => setRailTooltip(null)}
            >
              {navCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={16} />}
            </button>
            <span className="brand-mark sm">PL</span>
            <span className="brand-name">Product Lab</span>
            <button className="icon-btn only-mobile" aria-label="Close menu" onClick={() => setDrawer(false)}><X size={18} /></button>
          </div>
          <nav className="nav">
            {NAV.map((n) => (
              <button
                key={n.view}
                className={`nav-item ${route.view === n.view ? 'active' : ''}`}
                aria-label={n.label}
                aria-current={route.view === n.view ? 'page' : undefined}
                onClick={() => go({ view: n.view })}
                onMouseEnter={(e) => showRailTip(n.view === 'revision' && due > 0 ? `${n.label} (${due} due)` : n.label, e.currentTarget)}
                onFocus={(e) => showRailTip(n.view === 'revision' && due > 0 ? `${n.label} (${due} due)` : n.label, e.currentTarget)}
                onMouseLeave={() => setRailTooltip(null)}
                onBlur={() => setRailTooltip(null)}
              >
                <n.icon size={16} />
                <span className="nav-text">{n.label}</span>
                {n.view === 'revision' && due > 0 && <span className="vtag">{due}</span>}
              </button>
            ))}
          </nav>
          <div className="sidebar-foot">
            <button
              className={`nav-item ${route.view === 'settings' ? 'active' : ''}`}
              aria-label="Settings & data"
              onClick={() => go({ view: 'settings' })}
              onMouseEnter={(e) => showRailTip('Settings & data', e.currentTarget)}
              onFocus={(e) => showRailTip('Settings & data', e.currentTarget)}
              onMouseLeave={() => setRailTooltip(null)}
              onBlur={() => setRailTooltip(null)}
            >
              <SettingsIcon size={16} /> <span className="nav-text">Settings & data</span>
            </button>
            <SaveStatus collapsed={navCollapsed} />
          </div>
        </aside>
        {navCollapsed && railTooltip && (
          <div
            className="nav-rail-tooltip"
            role="tooltip"
            data-testid="nav-rail-tooltip"
            style={{ top: railTooltip.top, left: railTooltip.left }}
          >
            {railTooltip.label}
          </div>
        )}
        <div className="scrim" onClick={() => setDrawer(false)} />

        <div className="main">
          <header className="topbar">
            <button className="icon-btn only-mobile" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu size={18} /></button>
            <button className="search-btn" onClick={() => setPalette(true)}>
              <Search size={15} /> <span>Search everything, or run an action</span> <kbd>⌘K</kbd>
            </button>
            <div className="topbar-right">
              <FocusButton />
              <button className="btn" onClick={() => setCapture(true)}><Zap size={15} /> <span className="hide-sm">Quick capture</span></button>
              <button className={`streak ${st.today ? 'on' : ''}`} onClick={() => go({ view: 'home' })} title={st.today ? 'Today counts toward your streak' : 'To count today: complete a lesson, study 10 focused minutes, review 5 cards, submit an assignment or write a reflection'}>
                <Flame size={15} /> <span className="num">{st.current}</span><span className="hide-sm">&nbsp;day{st.current === 1 ? '' : 's'}</span>
              </button>
              <button className="icon-btn" aria-label="Switch between light and dark" onClick={() => setSetting({ theme: isDark() ? 'light' : 'dark' })}>
                {isDark() ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              {status.user && <AccountMenu />}
            </div>
          </header>
          {stale && (
            <div className="banner"><RefreshCw size={14} /> A newer version of Product Lab is available.
              <button className="btn sm" onClick={() => location.replace(`${location.pathname}?v=${encodeURIComponent(stale)}${location.hash}`)}>Refresh</button>
            </div>
          )}
          {status.mode === 'cloud' && !status.online && (
            <div className="banner"><WifiOff size={14} /> You’re offline. Keep working: changes are kept on this device and sync to your account when the connection returns.</div>
          )}
          {status.mode === 'cloud' && !settings().profileAsked && <Welcome />}
          {status.mode === 'local' && (window as any).claude && (
            <div className="banner"><CloudOff size={14} /> Your account’s saved data isn’t available in this view, so changes stay in this browser only.</div>
          )}
          <main className={`content view-${route.view}`} key={route.view + (route.tab || '')}>
            <View />
          </main>
        </div>
      </div>

      {palette && <Palette onClose={() => setPalette(false)} />}
      {capture && <Capture onClose={() => setCapture(false)} />}
      {confirmModal}
      {manual && (
        <Modal title={`Copy ${manual.filename}`} onClose={() => setManual(null)} wide>
          <p className="muted">This view can’t save files directly. Copy the content and paste it into a file named <b>{manual.filename}</b>.</p>
          <textarea className="input mono" readOnly rows={12} value={manual.text} id="manual-export" />
          <div className="modal-actions">
            <button className="btn" onClick={() => setManual(null)}>Close</button>
            <button className="btn primary" onClick={() => navigator.clipboard.writeText(manual.text).then(() => api.toast('Copied'), () => api.toast('Copy was blocked. Select the text and copy it.'))}><Copy size={15} /> Copy</button>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.msg}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                const fn = toast.action!.run;
                setToast(null);
                fn();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

// ---------- account ----------
function AccountMenu() {
  const [open, setOpen] = useState(false);
  const u = status.user!;
  const app = useApp();
  const initial = (u.name || u.email || '?').trim().charAt(0).toUpperCase();
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!(e.target as HTMLElement)?.closest?.('.account')) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="account">
      <button className="avatar" aria-label={`Account: ${u.name || u.email}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {u.photo ? <img src={u.photo} alt="" referrerPolicy="no-referrer" /> : <span>{initial}</span>}
      </button>
      {open && (
        <div className="account-menu" role="menu">
          <div className="account-who">
            <strong>{u.name || 'Signed in'}</strong>
            {u.email && <span className="muted small">{u.email}</span>}
          </div>
          <button role="menuitem" className="btn ghost" onClick={() => { setOpen(false); app.go({ view: 'settings' }); }}><SettingsIcon size={15} /> Settings & data</button>
          <button role="menuitem" className="btn ghost" onClick={() => { setOpen(false); signOut().catch(() => app.toast('Signing out didn’t work. Try again.')); }}><LogOut size={15} /> Sign out</button>
        </div>
      )}
    </div>
  );
}

// A few questions on first sign-in, so the lab can greet the person and set a goal that fits.
function Welcome() {
  const first = (status.user?.name || '').trim().split(/\s+/)[0] || '';
  const s = settings();
  const [name, setName] = useState(s.name || first);
  const [background, setBackground] = useState('');
  const [aim, setAim] = useState('');
  const [mins, setMins] = useState<number>(s.dailyGoalMin || 30);
  const done = (save: boolean) => setSetting(save ? { name: name.trim(), background, aim, dailyGoalMin: mins, profileAsked: true } : { profileAsked: true });
  return (
    <Modal title="Make the lab yours" onClose={() => done(false)}>
      <p className="muted">Four quick questions. They set your greeting and daily goal and are saved only in your account. You can change or clear them in Settings.</p>
      <div className="form">
        <label>What should we call you?<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your first name" /></label>
        <fieldset className="choice"><legend>Where are you starting from?</legend>
          <div className="seg wrap">{BACKGROUNDS.map((b) => <button type="button" key={b} className={background === b ? 'on' : ''} aria-pressed={background === b} onClick={() => setBackground(background === b ? '' : b)}>{b}</button>)}</div>
        </fieldset>
        <fieldset className="choice"><legend>What are you aiming for?</legend>
          <div className="seg wrap">{AIMS.map((a) => <button type="button" key={a} className={aim === a ? 'on' : ''} aria-pressed={aim === a} onClick={() => setAim(aim === a ? '' : a)}>{a}</button>)}</div>
        </fieldset>
        <fieldset className="choice"><legend>How long can you study on a busy day?</legend>
          <div className="seg wrap">{[15, 30, 45, 60].map((m) => <button type="button" key={m} className={mins === m ? 'on' : ''} aria-pressed={mins === m} onClick={() => setMins(m)}>{m} min</button>)}</div>
        </fieldset>
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={() => done(false)}>Skip</button>
        <button className="btn primary" onClick={() => done(true)}>Save</button>
      </div>
    </Modal>
  );
}

function SaveStatus({ collapsed = false }: { collapsed?: boolean }) {
  const where = status.mode === 'db' ? 'your Claude account' : status.mode === 'cloud' ? 'your Google account' : 'this browser';
  if (status.save === 'error') {
    return (
      <button className="save-status err" onClick={retryFailed} title="Some changes didn’t save. Retry">
        <CloudOff size={13} /> {!collapsed && <span>Some changes didn’t save. Retry</span>}
      </button>
    );
  }
  if (status.save === 'saving' && status.mode === 'cloud' && !status.online) {
    return (
      <div className="save-status" title="Offline. Changes are kept on this device and will sync.">
        <WifiOff size={13} /> {!collapsed && <span>Offline. Will sync later</span>}
      </div>
    );
  }
  if (status.save === 'saving') {
    return (
      <div className="save-status" title="Saving…">
        <Cloud size={13} /> {!collapsed && <span>Saving…</span>}
      </div>
    );
  }
  return (
    <div className="save-status" title={`Saved to ${where}`}>
      <Check size={13} /> {!collapsed && <span>Saved to {where}</span>}
    </div>
  );
}

// ---------- sign-in ----------
function SignIn() {
  return (
    <div className="center-screen setup">
      <div className="brand-mark">PL</div>
      <h1 className="serif">Product Lab</h1>
      <p className="tagline serif">Learn with intention. Build with evidence. Grow with consistency.</p>
      <p className="muted measure">
        A personal workspace for learning Product Management, from first principles to a portfolio-ready capstone.
      </p>
      <ul className="signin-points">
        <li><BookOpen size={16} /> <span><b>101 written lessons in nine stages</b>, each with sources and a video.</span></li>
        <li><Repeat size={16} /> <span><b>Notes, flashcards and assignments</b> that turn reading into skill.</span></li>
        <li><BarChart3 size={16} /> <span><b>A planner, streak and analytics</b> that count only real work.</span></li>
      </ul>
      <div className="setup-actions">
        <button className="btn primary lg" disabled={status.signingIn} onClick={() => signIn()}>
          {status.signingIn ? 'Waiting for Google\u2026' : 'Sign in with Google'}
        </button>
      </div>
      {status.signInError && <p className="muted small" role="alert">{status.signInError}</p>}
      <p className="muted small measure">
        Signing in gives you a private lab. We keep your name, email and what you record in it, so it follows you to any device.
        Nobody else can read it, and you can delete it all from Settings at any time.
      </p>
    </div>
  );
}

// ---------- first run ----------
function Setup() {
  const app = useApp();
  const [busy, setBusy] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const local = useMemo(() => (status.mode === 'cloud' ? browserCopy() : null), []);
  const install = useCallback(async () => {
    setBusy('Installing the academy…');
    try {
      const starter = await loadStarter();
      if (status.mode === 'cloud') await installShared(starter, prepStarter(JSON.parse(JSON.stringify(starter.data))));
      else {
        merge(prepStarter(starter.data));
        put('meta', { id: 'app', schema: 1, installedAt: Date.now() });
      }
      put('meta', { id: 'settings', ...(get('meta', 'settings') || {}), contentVersion: starter.contentVersion || 1 });
    } catch { setBusy(''); app.toast('The starter curriculum couldn’t be loaded. Check your connection and try again.'); }
  }, [app]);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('autostart') === '1') install();
  }, [install]);
  return (
    <div className="center-screen setup">
      <div className="brand-mark">PL</div>
      <h1 className="serif">Product Lab</h1>
      <p className="tagline serif">Learn with intention. Build with evidence. Grow with consistency.</p>
      <p className="muted measure">
        Your personal academy starts with the Product Management curriculum: nine stages and 101 written
        lessons, each with sources and video lessons, plus a small set of examples marked as demo: linked notes, an assignment, a product teardown, a PRD project and flashcards. Everything is editable.
      </p>
      <div className="setup-actions">
        <button className="btn primary lg" disabled={!!busy} onClick={install}>{busy || 'Install the Product Management Academy'}</button>
        <button className="btn" disabled={!!busy} onClick={() => put('meta', { id: 'app', schema: 1, installedAt: Date.now() })}>Start empty</button>
        <button className="btn" disabled={!!busy} onClick={() => fileRef.current?.click()}>Restore a backup</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden id="setup-restore" onChange={(e) => restoreFromFile(e.target.files?.[0], app)} />
      </div>
      {status.mode === 'cloud' && local && (
        <p className="muted measure">
          This browser still holds a lab from before sign-in was added.{' '}
          <button className="btn sm" disabled={!!busy} onClick={() => { setBusy('Moving your data\u2026'); replaceAll(local); }}>Move it into my account</button>
        </p>
      )}
      <p className="muted small">{status.mode === 'db' ? 'Saved to your Claude account, so it follows you across devices.' : status.mode === 'cloud' ? `Saved privately to your Google account${status.user?.email ? ` (${status.user.email})` : ''}, so it follows you across devices.` : 'Saved in this browser only.'}</p>
      {status.mode === 'cloud' && <p className="muted small"><button className="btn ghost sm" onClick={() => signOut()}>Sign out</button></p>}
      {status.save === 'saving' && <p className="muted small">Saving… {status.pendingWrites} left</p>}
    </div>
  );
}

// ---------- command palette ----------
function Palette({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const items = useMemo(() => {
    const out: { label: string; hint: string; run: () => void }[] = [];
    const resume = resumeTarget();
    if (resume) out.push({ label: `Resume: ${resume.lesson.title}`, hint: 'Action', run: () => app.go({ view: 'lesson', lessonId: resume.lesson.id }) });
    out.push({ label: 'New note', hint: 'Action', run: () => app.go({ view: 'notes', noteId: createNote().id }) });
    out.push({ label: 'Quick capture', hint: 'Action', run: () => app.openCapture() });
    out.push({ label: 'Open knowledge graph', hint: 'Action', run: () => app.go({ view: 'notes', tab: 'graph' }) });
    out.push({ label: 'Start revision session', hint: 'Action', run: () => app.go({ view: 'revision', tab: 'review' }) });
    out.push({ label: 'Add assignment', hint: 'Action', run: () => app.go({ view: 'assignments', id: 'new' }) });
    out.push({ label: 'Write journal entry', hint: 'Action', run: () => app.go({ view: 'journal' }) });
    out.push({ label: 'Plan my week', hint: 'Action', run: () => app.go({ view: 'planner' }) });
    if (hasClaude) out.push({ label: 'Ask the AI mentor', hint: 'Action', run: () => app.go({ view: 'mentor' }) });
    out.push({ label: 'Back up my data', hint: 'Action', run: () => app.go({ view: 'settings' }) });
    for (const n of NAV) out.push({ label: n.label, hint: 'Page', run: () => app.go({ view: n.view }) });
    out.push({ label: 'Settings & data', hint: 'Page', run: () => app.go({ view: 'settings' }) });
    out.push({ label: 'Roadmap', hint: 'Page', run: () => app.go({ view: 'roadmap' }) });
    const course = currentCourse();
    if (course) for (const f of flatLessons(course.id)) out.push({ label: f.lesson.title, hint: `Lesson · ${f.stage.title}`, run: () => app.go({ view: 'lesson', lessonId: f.lesson.id }) });
    for (const n of all('notes')) out.push({ label: n.title, hint: `Note · ${n.inbox ? 'Inbox' : n.category}`, run: () => app.go({ view: 'notes', noteId: n.id }), body: n.body + ' ' + (n.tags || []).join(' ') } as any);
    const more: [string, string, string, string?][] = [['assignments', 'Assignment', 'assignments'], ['projects', 'Project', 'projects', 'projects'], ['teardowns', 'Teardown', 'projects', 'teardowns'], ['decisions', 'Decision', 'projects', 'decisions'], ['resources', 'Resource', 'resources'], ['journal', 'Journal', 'journal', 'entries']];
    for (const [coll, hint, view, tab] of more) for (const d of all(coll as any)) out.push({ label: d.title || d.product || d.date || 'Untitled', hint, run: () => app.go({ view, tab, id: d.id }), body: [d.brief, d.notes, d.body, d.context, d.problem].filter(Boolean).join(' ') } as any);
    for (const h of all('highlights')) out.push({
      label: h.text.length > 72 ? `${h.text.slice(0, 69)}…` : h.text,
      hint: `Highlight · ${h.lessonTitle}`,
      run: () => app.go({ view: 'lesson', lessonId: h.lessonId, highlightId: h.id, jumpNonce: Date.now() }),
      body: `${h.text} ${h.lessonTitle} ${h.stageTitle || ''}`,
    } as any);
    return out;
  }, []);
  const shown = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (it: any) => terms.every((t) => (it.label + ' ' + it.hint + ' ' + (it.body || '')).toLowerCase().includes(t));
    return (terms.length ? items.filter(match) : items.slice(0, 9)).slice(0, 40);
  }, [q, items]);
  useEffect(() => setSel(0), [q]);
  const run = (it: any) => { onClose(); it.run(); };
  return (
    <div className="overlay top" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette" role="dialog" aria-label="Search and commands">
        <div className="palette-input">
          <Search size={16} />
          <input
            id="palette-q" autoFocus placeholder="Search lessons, notes, assignments, projects, or run an action" value={q} aria-label="Search"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(shown.length - 1, s + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              if (e.key === 'Enter' && shown[sel]) run(shown[sel]);
            }}
          />
        </div>
        <div className="palette-list">
          {shown.map((it, i) => (
            <button key={i} className={`palette-item ${i === sel ? 'sel' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => run(it)}>
              <span>{it.label}</span><span className="muted small">{it.hint}</span>
            </button>
          ))}
          {!shown.length && <div className="empty small">Nothing matches “{q}”.</div>}
        </div>
      </div>
    </div>
  );
}

// ---------- quick capture ----------
function Capture({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const [type, setType] = useState(CAPTURE_TYPES[0]);
  const [text, setText] = useState('');
  const [html, setHtml] = useState('');
  const save = () => {
    const t = text.trim();
    if (!t) return;
    const first = t.split('\n')[0];
    createNote({
      title: first.length > 70 ? first.slice(0, 67) + '…' : first,
      body: t,
      richHtml: html,
      inbox: true,
      category: 'Personal Insights',
      tags: [type.toLowerCase()],
    });
    app.toast('Captured to your inbox');
    onClose();
  };
  return (
    <Modal title="Quick capture" onClose={onClose}>
      <div className="chips" role="radiogroup" aria-label="Kind of capture">
        {CAPTURE_TYPES.map((t) => (
          <button key={t} role="radio" aria-checked={type === t} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{t}</button>
        ))}
      </div>
      <RichTextEditor
        id="capture-text"
        variant="compact"
        toolbarDock="bottom"
        ariaLabel="Quick capture note"
        minHeight="116px"
        autoFocus
        initialHtml=""
        placeholder="Write it down before it goes. The first line becomes the title."
        onChange={(nextHtml, nextText) => {
          setHtml(nextHtml);
          setText(nextText);
        }}
        onSubmitShortcut={save}
      />
      <div className="modal-actions">
        <span className="muted small grow">Lands in Notes → Inbox. Ctrl/⌘ + Enter saves.</span>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!text.trim()} onClick={save}>Save to inbox</button>
      </div>
    </Modal>
  );
}
