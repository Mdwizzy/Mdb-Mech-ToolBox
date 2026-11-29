import { useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import CalcCenter from './CalcCenter';
import FastenerReference from './FastenerReference';
import KnowledgeBase from './KnowledgeBase';
import Dashboard from './components/Dashboard';
import Converter from './components/Converter';
import Scientific from './components/Scientific';
import FormulaLibrary from './components/FormulaLibrary';
import Materials from './components/Materials';
import AdminDashboard from './admin/AdminDashboard';
import FeedbackForm from './components/FeedbackForm';
import { recordUsage, supabase } from './lib/supabase';
import { readWorkspaceList, writeWorkspaceList } from './lib/workspaceStorage';
import { AuthCallback, AuthGateModal, AuthPage, PolicyPage, ProfilePage, SignedInRoute, UserMenu, WorkspaceNav, WorkspacePage } from './components/AuthPages';
import CommunityWorkspace from './components/CommunityWorkspace';
import MdbLogo from './components/MdbLogo';
import { tools, categories, knowledgeTopicNames } from './data/tools';
import { formulas } from './data/formulas';
import {
  ArrowLeftRight,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Compass,
  Hammer,
  Home,
  Info,
  Layers3,
  Menu,
  Moon,
  MoreHorizontal,
  Search,
  ShieldCheck,
  Sun,
  Wrench,
  X,
} from 'lucide-react';

function PublicApp({ user, isAdmin }: { user: User | null; isAdmin: boolean }) {
  const [page, setPage] = useState(() => new URLSearchParams(location.search).get('tool') || 'Dashboard');
  const [query, setQuery] = useState('');
  const [dark, setDark] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [favs, setFavs] = useState<string[]>(() =>
    []
  );
  const [recent, setRecent] = useState<string[]>(() =>
    JSON.parse(sessionStorage.getItem('toolbox-recent') || '[]')
  );
  const [notice, setNotice] = useState('');
  const [authGate, setAuthGate] = useState(false);

  // Auto-dismiss notification toast
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!user || !supabase) {
      setFavs([]);
      try { setRecent(JSON.parse(sessionStorage.getItem('toolbox-recent') || '[]')); } catch { setRecent([]); }
      return;
    }
    let live = true;
    const client = supabase;
    const localFavorites = readWorkspaceList(user.id, 'favorites');
    const localRecent = readWorkspaceList(user.id, 'recent');
    setFavs(localFavorites);
    setRecent(localRecent);
    client.from('user_favorites').select('tool_name').eq('user_id', user.id).order('created_at', { ascending: false }).then(async ({ data, error }) => {
      if (!live) return;
      if (error) { setNotice('Favorites are saved on this device. Apply the user data migration to sync them to your account.'); return; }
      const cloud = (data || []).map((row) => row.tool_name);
      const names = [...new Set([...localFavorites, ...cloud])];
      setFavs(names);
      writeWorkspaceList(user.id, 'favorites', names);
      const missing = localFavorites.filter((name) => !cloud.includes(name));
      if (missing.length) {
        const { error: saveError } = await client.from('user_favorites').upsert(missing.map((tool_name) => ({ user_id: user.id, tool_name })));
        if (live && saveError) setNotice('Favorites remain saved on this device; cloud sync needs the Supabase user data migration.');
      }
    });
    client.from('recent_tools').select('tool_name').eq('user_id', user.id).order('used_at', { ascending: false }).limit(8).then(async ({ data, error }) => {
      if (!live) return;
      if (error) { setNotice('Recent tools are saved on this device. Apply the user data migration to sync them to your account.'); return; }
      const cloud = (data || []).map((row) => row.tool_name);
      const names = [...new Set([...localRecent, ...cloud])].slice(0, 8);
      setRecent(names);
      writeWorkspaceList(user.id, 'recent', names);
      if (localRecent.length) {
        const { error: saveError } = await client.from('recent_tools').upsert(localRecent.map((tool_name) => ({ user_id: user.id, tool_name, used_at: new Date().toISOString() })));
        if (live && saveError) setNotice('Recent tools remain on this device; cloud sync needs the Supabase user data migration.');
      }
    });
    return () => { live = false; };
  }, [user]);

  // Handle drawer escape key
  useEffect(() => {
    if (!mobileNav) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNav(false);
    };
    document.body.classList.add('drawer-open');
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.classList.remove('drawer-open');
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileNav]);

  const open = (name: string) => {
    if (name === 'Admin Console') {
      if (!user || !isAdmin) return;
      window.location.assign('/admin');
      return;
    }
    setPage(name);
    setMobileNav(false);
    if (name === 'Report an Issue' && !user) { setAuthGate(true); return; }
    const list = [name, ...recent.filter((x) => x !== name)].slice(0, 4);
    setRecent(list);
    if (!user) sessionStorage.setItem('toolbox-recent', JSON.stringify(list));
    else writeWorkspaceList(user.id, 'recent', list);
    const kind = name.toLowerCase().includes('calculator') || name === 'Calculators' ? 'calculator' : name.includes('Converter') || name.includes('Conversions') ? 'conversion' : knowledgeTopicNames.includes(name) || name.includes('Knowledge') ? 'knowledge' : null;
    if (kind) void recordUsage(kind, name);
    if (user && supabase) void supabase.from('recent_tools').upsert({ user_id: user.id, tool_name: name, used_at: new Date().toISOString() }).then(({ error }) => {
      if (error) setNotice('This tool was saved on this device, but cloud sync failed. Apply the Supabase user data migration.');
    });
  };

  const toggleFav = (name: string) => {
    if (!user) { setAuthGate(true); return; }
    const next = favs.includes(name) ? favs.filter((x) => x !== name) : [name, ...favs];
    setFavs(next);
    writeWorkspaceList(user.id, 'favorites', next);
    if (supabase) {
      const request = favs.includes(name)
        ? supabase.from('user_favorites').delete().eq('user_id', user.id).eq('tool_name', name)
        : supabase.from('user_favorites').upsert({ user_id: user.id, tool_name: name });
      void request.then(({ error }) => {
        if (error) setNotice('Favorite saved on this device, but not synced to Supabase. Apply the user data migration.');
      });
    }
  };

  const filtered = useMemo(
    () =>
      tools.filter((t) =>
        (t.name + ' ' + t.category + ' ' + t.description)
          .toLowerCase()
          .includes(query.toLowerCase())
      ),
    [query]
  );

  const matches = [
    ...tools.map((t) => ({ name: t.name, kind: t.category })),
    ...formulas.map((f) => ({ name: f[0] + ' formula', kind: 'Formula' })),
    ...knowledgeTopicNames.map((name) => ({ name, kind: 'Knowledge' })),
  ]
    .filter((x) => (x.name + ' ' + x.kind).toLowerCase().includes(query.toLowerCase()))
    .slice(0, 7);

  return (
    <div className={dark ? 'app dark' : 'app'}>
      {/* Primary Sidebar */}
      <aside
        id="primary-sidebar"
        aria-label="Primary navigation"
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileNav ? 'mobile-open' : ''}`}
      >
        <div className="brand">
          {collapsed ? (
            <div className="brand-mark" title="MDB Mech Toolbox">
              <MdbLogo markOnly className="brand-mark-svg" />
            </div>
          ) : (
            <div
              className="sidebar-brand-link"
              onClick={() => open('Dashboard')}
              role="button"
              tabIndex={0}
              title="MDB Mech Toolbox - Dashboard"
            >
              <MdbLogo className="sidebar-logo-svg" />
            </div>
          )}
          <button
            className="collapse"
            aria-label={mobileNav ? 'Close navigation' : 'Collapse navigation'}
            onClick={() =>
              window.innerWidth <= 760 ? setMobileNav(false) : setCollapsed(!collapsed)
            }
          >
            {mobileNav ? <X size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>

        <div className="workspace">
          <div className="workspace-icon">
            <Compass size={17} />
          </div>
          {!collapsed && (
            <>
              <div>
                <small>WORKSPACE</small>
                <b>Engineering tools</b>
              </div>
              <ChevronDown size={15} />
            </>
          )}
        </div>

        <div className="nav-label">{!collapsed && 'MENU'}</div>

        <nav>
          {[
            ['Dashboard', Home],
            ['Unit Converter', ArrowLeftRight],
            ['Calculators', Wrench],
            ['Scientific Calculator', Calculator],
            ['Fasteners & Spanner', Hammer],
            ['Formula Library', BookOpen],
            ['Materials', Layers3],
            ['Knowledge Base', BookOpen],
            ['Report an Issue', CircleHelp],
            ...(isAdmin ? [['Admin Console', ShieldCheck]] : []),
          ].map(([n, Icon]: any) => (
            <button
              key={n}
              onClick={() => open(n)}
              className={`nav-item ${page === n ? 'active' : ''}`}
              title={collapsed ? n : ''}
            >
              <Icon size={18} />
              {!collapsed && <span>{n}</span>}
              {page === n && !collapsed && <i />}
            </button>
          ))}
        </nav>

        <div className="side-spacer" />

        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => setDark(!dark)}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            {!collapsed && <span>{dark ? 'Light mode' : 'Dark mode'}</span>}
          </button>
          <div className="profile">
            <div className="avatar">ME</div>
            {!collapsed && (
              <div>
                <b>Engineer</b>
                <small>Personal workspace</small>
              </div>
            )}
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>

      <button
        className={`mobile-scrim ${mobileNav ? 'visible' : ''}`}
        aria-label="Close navigation"
        tabIndex={mobileNav ? 0 : -1}
        onClick={() => setMobileNav(false)}
      />

      {/* Main Content Area */}
      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              aria-label={mobileNav ? 'Close navigation' : 'Open navigation'}
              aria-expanded={mobileNav}
              aria-controls="primary-sidebar"
              onClick={() => setMobileNav(!mobileNav)}
            >
              {mobileNav ? <X size={20} /> : <Menu size={20} />}
            </button>

            <div
              className="topbar-brand"
              onClick={() => open('Dashboard')}
              role="button"
              tabIndex={0}
              title="MDB Mech Toolbox - Dashboard"
            >
              <MdbLogo className="topbar-logo-svg" />
            </div>

            <div className="topbar-divider" />

            <div className="crumb">
              <span>Workspace</span>
              <ChevronRight size={14} />
              <b>{page}</b>
            </div>
          </div>

          <div className="top-actions">
            <div className="searchbox">
              <Search size={17} />
              <input
                placeholder="Search tools, formulas, references..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { void recordUsage('search', query, Boolean(matches.length)); if (matches[0]) open(matches[0].name); } }}
              />
              <kbd>⌘ K</kbd>
              {query && (
                <div className="search-pop">
                  {matches.length ? (
                    matches.map((x, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          open(x.name);
                          setQuery('');
                        }}
                      >
                        <Search size={15} />
                        <span>{x.name}</span>
                        <small>{x.kind}</small>
                      </button>
                    ))
                  ) : (
                    <p>No matches found</p>
                  )}
                </div>
              )}
            </div>
            <button className="icon-btn" title="Help">
              <CircleHelp size={18} />
            </button>
            <UserMenu user={user} isAdmin={isAdmin} onOpenAuth={() => setAuthGate(true)} />
          </div>
        </header>

        {/* Page Switcher */}
        {page === 'Report an Issue' ? (
          <FeedbackForm />
        ) : page === 'Dashboard' ? (
          <Dashboard
            tools={tools}
            categories={categories as any}
            favorites={favs}
            recent={recent}
            query={query}
            filtered={filtered}
            open={open}
            toggleFav={toggleFav}
          />
        ) : page === 'Unit Converter' || page === 'Volume Converter' || page === 'Unit Conversions' ? (
          <Converter toast={setNotice} preset={page === 'Volume Converter' ? 'Volume' : undefined} />
        ) : page === 'Scientific Calculator' ? (
          <Scientific toast={setNotice} userId={user?.id} onRequireAuth={() => setAuthGate(true)} />
        ) : page === 'Fasteners & Spanner' || page === 'Bolt & Spanner Reference' || page === 'Fasteners & Workshop' ? (
          <FastenerReference />
        ) : page === 'Formula Library' || page === 'Engineering Formula Library' || page.toLowerCase().endsWith('formula') ? (
          <FormulaLibrary
            toast={setNotice}
            favs={favs}
            toggleFav={toggleFav}
            initialQuery={page.toLowerCase().endsWith('formula') ? page.replace(/\s*formula$/i, '') : undefined}
          />
        ) : page === 'Materials' || page === 'Material Properties' || page === 'Materials & Properties' ? (
          <Materials />
        ) : page === 'Knowledge Base' || page === 'Mechanical Knowledge Base' ? (
          <KnowledgeBase />
        ) : page === 'Maintenance Engineering' ? (
          <KnowledgeBase initialTopic="Maintenance thinking & RCA" />
        ) : knowledgeTopicNames.includes(page) ? (
          <KnowledgeBase initialTopic={page} />
        ) : (
          <CalcCenter page={page} toast={setNotice} userId={user?.id} />
        )}

        <footer>
          <span>
            MECHTOOLBOX <i>·</i> ENGINEERING SUITE
          </span>
          <span>
            For educational and preliminary engineering use <Info size={13} />
          </span>
        </footer>
      </main>

      {notice && (
        <div className="toast">
          <Check size={16} />
          {notice}
        </div>
      )}
      {authGate && <AuthGateModal returnTo={page === 'Dashboard' ? '/' : `/?tool=${encodeURIComponent(page)}`} onClose={() => { setAuthGate(false); if (!user && page === 'Report an Issue') setPage('Dashboard'); }} onAuth={(mode) => location.assign(`/${mode}?next=${encodeURIComponent(page === 'Dashboard' ? '/' : `/?tool=${page}`)}`)} />}
    </div>
  );
}

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(Boolean(supabase));
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!supabase) { setChecking(false); return; }
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setChecking(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let live = true;
    setIsAdmin(false);
    if (!user || !supabase) return () => { live = false; };
    supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle().then(({ data }) => {
      if (live) setIsAdmin(data?.role === 'admin');
    });
    return () => { live = false; };
  }, [user]);
  if (path === '/admin') return <AdminDashboard />;
  if (path === '/login') return <AuthPage mode="login" />;
  if (path === '/register' || path === '/signup') return <AuthPage mode="register" />;
  if (path === '/forgot-password') return <AuthPage mode="forgot" />;
  if (path === '/reset-password') return <AuthPage mode="reset" />;
  if (path === '/auth/callback') return <AuthCallback />;
  if (path === '/terms') return <PolicyPage type="terms" />;
  if (path === '/privacy') return <PolicyPage type="privacy" />;
  if (path === '/profile' || path === '/workspace') {
    if (checking) return <div className="auth-callback"><div className="auth-callback-card">Checking your account…</div></div>;
    return <SignedInRoute user={user}><div className="workspace-app-shell"><WorkspaceNav user={user} isAdmin={isAdmin} currentPath={path}/><main className="workspace-main-content">{path === '/profile' ? <ProfilePage user={user} /> : <><WorkspacePage user={user} /><div className="content workspace-community-wrap"><CommunityWorkspace user={user} /></div></>}</main></div></SignedInRoute>;
  }
  return <PublicApp user={user} isAdmin={isAdmin} />;
}
