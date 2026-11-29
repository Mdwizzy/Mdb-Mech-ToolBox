import { FormEvent, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Calculator, CheckCircle2, ChevronRight, Clock3, Gauge, Image as ImageIcon, KeyRound, LogOut, Mail, ShieldCheck, UserRound, Wrench, X } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase, supabaseConfigured } from '../lib/supabase';
import MdbLogo from './MdbLogo';
import { mergeWorkspaceCalculations, readWorkspaceCalculations, readWorkspaceList, writeWorkspaceList } from '../lib/workspaceStorage';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';
const nextPath = () => new URLSearchParams(location.search).get('next') || '/';

export function AuthPage({ mode: initialMode }: { mode: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => { setMode(initialMode); }, [initialMode]);

  const go = (target: AuthMode) => { setMode(target); setError(''); setMessage(''); };
  const google = async () => {
    if (!supabase) { setError('Authentication is unavailable until Supabase is configured.'); return; }
    setBusy(true); setError('');
    const { error: authError } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}`, queryParams: { access_type: 'offline', prompt: 'consent' } } });
    if (authError) { setError(authError.message); setBusy(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setMessage('');
    if (!supabase) { setError('Authentication is unavailable until Supabase is configured.'); return; }
    if (mode === 'register' && password !== confirm) { setError('The passwords do not match.'); return; }
    setBusy(true);
    if (mode === 'login') {
      const { error: e } = await supabase.auth.signInWithPassword({ email, password });
      if (e) setError(e.message); else location.assign(nextPath());
    } else if (mode === 'register') {
      const { data, error: e } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name, name }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}` } });
      if (e) setError(e.message); else if (data.session) location.assign(nextPath()); else setMessage('Account created. Check your email to confirm your address, then sign in.');
    } else if (mode === 'forgot') {
      const { error: e } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` });
      if (e) setError(e.message); else setMessage('If an account exists for that email, a password reset link is on its way.');
    } else {
      if (password.length < 8) { setError('Choose a password with at least 8 characters.'); setBusy(false); return; }
      if (password !== confirm) { setError('The passwords do not match.'); setBusy(false); return; }
      const { error: e } = await supabase.auth.updateUser({ password });
      if (e) setError(e.message); else { setMessage('Password updated. You can now continue to MechToolbox.'); setTimeout(() => location.assign('/'), 900); }
    }
    setBusy(false);
  };

  const title = mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : 'Choose a new password';
  const subtitle = mode === 'login' ? 'Sign in to continue to your engineering workspace.' : mode === 'register' ? 'Save your work and keep your toolbox in sync.' : mode === 'forgot' ? 'We’ll email you a secure link to reset your password.' : 'Use a strong password you have not used elsewhere.';
  return <main className="auth-shell"><section className="auth-card"><a href="/" className="auth-logo"><MdbLogo className="auth-logo-svg"/></a><div className="auth-heading"><span className="auth-eyebrow"><Wrench size={14}/> MECHANICAL ENGINEERING TOOLBOX</span><h1>{title}</h1><p>{subtitle}</p></div>
    {(mode === 'login' || mode === 'register') && <><button type="button" className="google-auth-button" onClick={google} disabled={busy}><GoogleMark/>Continue with Google</button><div className="auth-divider"><span>or continue with email</span></div></>}
    <form className="auth-form" onSubmit={submit}>
      {mode === 'register' && <label>Full name<div className="auth-input"><UserRound size={17}/><input autoComplete="name" required value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></div></label>}
      {mode !== 'reset' && <label>Email address<div className="auth-input"><Mail size={17}/><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></div></label>}
      {(mode === 'login' || mode === 'register' || mode === 'reset') && <label>Password<div className="auth-input"><KeyRound size={17}/><input type={showPassword?'text':'password'} autoComplete={mode==='login'?'current-password':'new-password'} minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/><button type="button" className="password-toggle" onClick={()=>setShowPassword(!showPassword)}>{showPassword?'Hide':'Show'}</button></div></label>}
      {(mode === 'register' || mode === 'reset') && <label>Confirm password<div className="auth-input"><KeyRound size={17}/><input type={showPassword?'text':'password'} autoComplete="new-password" required value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Enter password again"/></div></label>}
      {mode === 'register' && <label className="auth-consent"><input type="checkbox" required/><span>I agree to the <a href="/terms" target="_blank">Terms</a> and <a href="/privacy" target="_blank">Privacy Policy</a>.</span></label>}
      {error && <p className="auth-alert error" role="alert">{error}</p>}{message && <p className="auth-alert success" role="status"><CheckCircle2 size={16}/>{message}</p>}
      <button className="auth-submit" disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':mode==='register'?'Create account':mode==='forgot'?'Send reset link':'Update password'}<ArrowRight size={17}/></button>
    </form>
    {mode==='login'&&<button className="auth-text-link forgot-link" onClick={()=>go('forgot')}>Forgot password?</button>}
    <div className="auth-bottom">{mode==='login'?<>New to MechToolbox? <button onClick={()=>go('register')}>Create an account</button></>:mode==='register'?<>Already have an account? <button onClick={()=>go('login')}>Sign in</button></>:<button onClick={()=>go('login')} className="auth-back-link"><ArrowLeft size={14}/> Back to sign in</button>}</div>
    <a className="auth-guest-link" href="/">Continue as a guest <ChevronRight size={15}/></a>
  </section><aside className="auth-aside"><div className="auth-aside-grid"/><span className="auth-aside-icon"><Gauge size={27}/></span><p className="auth-eyebrow">BUILT FOR THE WORKSHOP & DESIGN DESK</p><h2>Your engineering tools,<br/>ready when you are.</h2><p className="auth-aside-copy">Use the toolbox freely. Sign in when you want to keep your calculations, favorites and workspace close at hand.</p><div className="auth-feature-list"><span><CheckCircle2/>Engineering calculators</span><span><CheckCircle2/>Personal calculation history</span><span><CheckCircle2/>A workspace that syncs with you</span></div><small>ENGINEERING WITH CONFIDENCE · MECHTOOLBOX</small></aside></main>;
}

function GoogleMark(){return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3A12 12 0 1 1 32 15.2l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.4-.4-3.5Z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8A12 12 0 0 1 32 15.2l5.7-5.7a20 20 0 0 0-31.4 5.2Z"/><path fill="#4CAF50" d="M24 44a20 20 0 0 0 13.5-5.2l-6.2-5.2A12 12 0 0 1 12.8 28l-6.5 5A20 20 0 0 0 24 44Z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4 5.6l6.2 5.2A20 20 0 0 0 44 24c0-1.2-.1-2.4-.4-3.5Z"/></svg>}

export function AuthCallback(){const [state,setState]=useState('Completing sign in…');useEffect(()=>{if(!supabase)return;const client=supabase;let alive=true;const finish=async()=>{const {data}=await client.auth.getSession();if(data.session){location.replace(nextPath());return}setState('Sign-in did not complete. Please return and try again.')};void finish();const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{if(alive&&session)location.replace(nextPath())});return()=>{alive=false;subscription.unsubscribe()}},[]);return <div className="auth-callback"><div className="auth-callback-card"><MdbLogo className="auth-logo-svg"/><h1>{state}</h1><p>If this page stays here, return to the toolbox and try signing in again.</p><a href="/login">Return to sign in</a></div></div>}

export function AuthGateModal({onClose,onAuth,returnTo='/'}:{onClose:()=>void;onAuth:(mode:AuthMode)=>void;returnTo?:string}){
  const [error,setError]=useState('');
  const google=async()=>{
    if(!supabase){setError('Authentication is not connected yet. Configure the Supabase project URL and public key first.');return;}
    const {error:authError}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:`${location.origin}/auth/callback?next=${encodeURIComponent(returnTo)}`}});
    if(authError)setError(authError.message);
  };
  return <div className="auth-modal-scrim" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-gate-title"><button className="auth-modal-close" onClick={onClose} aria-label="Close"><X/></button><div className="auth-gate-icon"><Bookmark/></div><p className="auth-eyebrow">YOUR WORKSPACE</p><h2 id="auth-gate-title">Keep your engineering work together</h2><p>Sign in to save favorites, keep calculation history across devices, and manage your personal workspace.</p>{error&&<p className="auth-alert error" role="alert">{error}</p>}<button className="google-auth-button" onClick={google}><GoogleMark/>Continue with Google</button><button className="auth-submit" onClick={()=>onAuth('login')}>Sign in with email<ArrowRight size={17}/></button><button className="auth-gate-create" onClick={()=>onAuth('register')}>Create a free account</button><button className="auth-gate-guest" onClick={onClose}>Continue browsing</button></section></div>
}

export function UserMenu({user,isAdmin,onOpenAuth}:{user:User|null;isAdmin:boolean;onOpenAuth:()=>void}){const [open,setOpen]=useState(false);const [profile,setProfile]=useState<any>(null);useEffect(()=>{let live=true;if(user&&supabase)supabase.from('profiles').select('display_name,avatar_url').eq('id',user.id).maybeSingle().then(({data})=>{if(live)setProfile(data)});return()=>{live=false}},[user]);if(!user)return <button className="signin-nav-button" onClick={onOpenAuth}>Sign in</button>;const name=profile?.display_name||user.user_metadata?.full_name||user.user_metadata?.name||user.email?.split('@')[0]||'Engineer';const avatar=profile?.avatar_url||user.user_metadata?.avatar_url||user.user_metadata?.picture;return <div className="user-menu-wrap"><button className="user-menu-trigger" onClick={()=>setOpen(!open)} aria-expanded={open}>{avatar?<img src={avatar} alt=""/>:<span>{name.slice(0,2).toUpperCase()}</span>}<ChevronRight size={14}/></button>{open&&<div className="user-menu-pop"><div className="user-menu-identity"><b>{name}</b><small>{user.email}</small></div><a href="/profile"><UserRound/>Profile</a>{isAdmin?<a href="/admin"><ShieldCheck/>Admin Console</a>:<a href="/workspace"><Wrench/>My Workspace</a>}<button onClick={async()=>{await supabase?.auth.signOut();setOpen(false);location.assign('/')}}><LogOut/>Sign out</button></div>}</div>}

function createAvatarImage(file:File):Promise<string>{
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(new Error('This image could not be opened. Choose a JPG, PNG, or WEBP image.'));
    reader.onload=()=>{const image=new Image();image.onerror=()=>reject(new Error('This image could not be opened. Choose a JPG, PNG, or WEBP image.'));image.onload=()=>{const size=Math.min(image.width,image.height);const canvas=document.createElement('canvas');canvas.width=384;canvas.height=384;const context=canvas.getContext('2d');if(!context){reject(new Error('Your browser could not prepare this image.'));return}context.drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,384,384);resolve(canvas.toDataURL('image/jpeg',.82))};image.src=String(reader.result)};
    reader.readAsDataURL(file);
  });
}

export function ProfilePage({user}:{user:User|null}){
  const [name,setName]=useState('');const [avatar,setAvatar]=useState('');const [created,setCreated]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);const [imageError,setImageError]=useState('');const fileInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(!user||!supabase)return;let live=true;setCreated(user.created_at);supabase.from('profiles').select('display_name,avatar_url').eq('id',user.id).maybeSingle().then(({data})=>{if(!live)return;setName(data?.display_name||user.user_metadata?.full_name||user.user_metadata?.name||'');setAvatar(data?.avatar_url||user.user_metadata?.avatar_url||user.user_metadata?.picture||'')});return()=>{live=false}},[user]);
  const chooseAvatar=async(file?:File)=>{if(!file)return;setImageError('');setMessage('');if(!file.type.startsWith('image/')){setImageError('Choose an image file.');return}if(file.size>5*1024*1024){setImageError('Choose an image smaller than 5 MB.');return}try{setAvatar(await createAvatarImage(file))}catch(error){setImageError(error instanceof Error?error.message:'The image could not be processed.')}};
  const save=async(e:FormEvent)=>{e.preventDefault();if(!user||!supabase)return;setBusy(true);setMessage('');const{error}=await supabase.from('profiles').update({display_name:name.trim(),avatar_url:avatar}).eq('id',user.id);if(error)setMessage(`Could not save profile: ${error.message}`);else{setMessage('Profile updated.');window.dispatchEvent(new CustomEvent('mechtoolbox-profile-updated',{detail:{avatar_url:avatar}}))}setBusy(false)};
  return <div className="content page-content profile-page-content"><div className="page-heading"><div className="eyebrow">PERSONAL ACCOUNT</div><h1>Your profile</h1><p>Manage the name and profile picture shown in your MechToolbox workspace.</p></div><form className="panel profile-edit-card" onSubmit={save}>
    <div className="profile-avatar-editor"><div className="profile-preview">{avatar?<img src={avatar} alt="Profile preview"/>:<span>{(name||user?.email||'ME').slice(0,2).toUpperCase()}</span>}</div><div className="profile-avatar-copy"><b>Profile picture</b><small>Choose a JPG, PNG, or WEBP image up to 5 MB. Images are cropped square for your avatar.</small><div className="profile-avatar-actions"><input ref={fileInput} className="profile-file-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>void chooseAvatar(e.target.files?.[0])}/><button type="button" className="profile-upload-button" onClick={()=>fileInput.current?.click()}><ImageIcon size={15}/>Upload from device</button>{avatar&&<button type="button" className="profile-remove-avatar" onClick={()=>{setAvatar('');setImageError('')}}>Remove picture</button>}</div>{imageError&&<p className="profile-image-error" role="alert">{imageError}</p>}</div></div>
    <label>Full name<input value={name} maxLength={100} onChange={e=>setName(e.target.value)} autoComplete="name"/></label><label>Email address<input value={user?.email||''} readOnly aria-readonly="true"/></label><label>Account created<input value={created?new Date(created).toLocaleDateString():''} readOnly/></label><div className="profile-save-row"><button className="primary-btn" disabled={busy}>{busy?'Saving…':'Save profile'}</button>{message&&<p className={message.startsWith('Could not')?'profile-save-error':'profile-save-success'} role="status">{message}</p>}</div>
  </form></div>
}

export function WorkspaceNav({user,isAdmin,currentPath='/workspace'}:{user:User|null;isAdmin:boolean;currentPath?:string}){
  const name=user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email?.split('@')[0]||'Engineer';
  const [avatar,setAvatar]=useState('');
  useEffect(()=>{if(!user||!supabase)return;let live=true;supabase.from('profiles').select('avatar_url').eq('id',user.id).maybeSingle().then(({data})=>{if(live)setAvatar(data?.avatar_url||'')});const update=(event:Event)=>{const custom=event as CustomEvent<{avatar_url?:string}>;setAvatar(custom.detail?.avatar_url||'')};window.addEventListener('mechtoolbox-profile-updated',update);return()=>{live=false;window.removeEventListener('mechtoolbox-profile-updated',update)}},[user]);
  const navLink=(path:string)=>`workspace-nav-link${currentPath===path?' active':''}`;
  return <header className="workspace-topbar"><div className="workspace-topbar-inner">
    <a className="workspace-topbar-brand" href="/" aria-label="MechToolbox home"><MdbLogo className="workspace-nav-logo"/></a>
    <nav className="workspace-topbar-nav" aria-label="Workspace navigation">
      <a href="/" className={navLink('/')}><Wrench size={16}/> Toolbox</a>
      <a href="/workspace" className={navLink('/workspace')} aria-current={currentPath==='/workspace'?'page':undefined}><Bookmark size={16}/> My Workspace</a>
      <a href="/profile" className={navLink('/profile')} aria-current={currentPath==='/profile'?'page':undefined}><UserRound size={16}/> Profile</a>
      {isAdmin&&<a href="/admin" className={navLink('/admin')}><ShieldCheck size={16}/> Admin Console</a>}
    </nav>
    <div className="workspace-topbar-account">{avatar?<img className="workspace-topbar-avatar" src={avatar} alt=""/>:<span className="workspace-topbar-avatar">{name.slice(0,2).toUpperCase()}</span>}<span className="workspace-topbar-user"><b>{name}</b><small>{user?.email}</small></span><button type="button" onClick={async()=>{await supabase?.auth.signOut();location.assign('/')}}><LogOut size={15}/><span>Sign out</span></button></div>
  </div></header>
}

export function WorkspacePage({user}:{user:User|null}){
  const [favorites,setFavorites]=useState<string[]>([]);const [recent,setRecent]=useState<string[]>([]);const [history,setHistory]=useState<any[]>([]);const [errors,setErrors]=useState<string[]>([]);const [loading,setLoading]=useState(true);
  useEffect(()=>{if(!user||!supabase){setLoading(false);return}let live=true;const client=supabase;setLoading(true);setErrors([]);
    const localFavorites=readWorkspaceList(user.id,'favorites');const localRecent=readWorkspaceList(user.id,'recent');const localHistory=readWorkspaceCalculations(user.id);
    setFavorites(localFavorites);setRecent(localRecent);setHistory(localHistory);
    Promise.all([client.from('user_favorites').select('tool_name').eq('user_id',user.id).order('created_at',{ascending:false}),client.from('recent_tools').select('tool_name').eq('user_id',user.id).order('used_at',{ascending:false}).limit(8),client.from('saved_calculations').select('id,tool_name,expression,result,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50)]).then(async([f,r,h])=>{
      if(!live)return;const problems:string[]=[];
      if(f.error){setFavorites(localFavorites);problems.push('Favorite tools are saved on this device. Apply the user data migration to enable account sync.')}else{const cloud=(f.data||[]).map(x=>x.tool_name);const combined=[...new Set([...localFavorites,...cloud])];setFavorites(combined);writeWorkspaceList(user.id,'favorites',combined);const missing=localFavorites.filter(x=>!cloud.includes(x));if(missing.length){const{error}=await client.from('user_favorites').upsert(missing.map(tool_name=>({user_id:user.id,tool_name})));if(error)problems.push('Some favorites could not sync to your account yet.')}}
      if(r.error){setRecent(localRecent);problems.push('Recently used tools are saved on this device. Apply the user data migration to enable account sync.')}else{const cloud=(r.data||[]).map(x=>x.tool_name);const combined=[...new Set([...localRecent,...cloud])].slice(0,8);setRecent(combined);writeWorkspaceList(user.id,'recent',combined);if(localRecent.length){const{error}=await client.from('recent_tools').upsert(localRecent.map(tool_name=>({user_id:user.id,tool_name,used_at:new Date().toISOString()})));if(error)problems.push('Recent tools could not sync to your account yet.')}}
      if(h.error){setHistory(localHistory);problems.push('Calculation history is saved on this device. Apply the user data migration to enable account sync.')}else{const cloud=h.data||[];const combined=mergeWorkspaceCalculations(cloud,localHistory);setHistory(combined);const cloudKeys=new Set(cloud.map(x=>`${x.tool_name}\u0000${x.expression}\u0000${x.result}`));const missing=localHistory.filter(x=>!cloudKeys.has(`${x.tool_name}\u0000${x.expression}\u0000${x.result}`));if(missing.length){const{error}=await client.from('saved_calculations').insert(missing.map(({tool_name,expression,result})=>({user_id:user.id,tool_name,expression,result})));if(error)problems.push('Some calculations could not sync to your account yet.')}}
      if(live){setErrors([...new Set(problems)]);setLoading(false)}
    });return()=>{live=false}},[user]);
  const display=user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email?.split('@')[0]||'Engineer';
  const toolHref=(name:string)=>`/?tool=${encodeURIComponent(name)}`;

  return (
    <div className="content page-content demure-workspace-wrap">
      {/* Demure Hero Banner */}
      <div className="demure-workspace-hero">
        <div className="hero-identity-left">
          <div className="hero-avatar-gem">
            {(display || 'ME').slice(0, 2).toUpperCase()}
            <span className="hero-online-dot" title="Account active and synced" />
          </div>
          <div className="hero-meta-copy">
            <div className="hero-eyebrow-chip">
              <ShieldCheck size={13} />
              <span>YOUR PERSONAL WORKSPACE</span>
            </div>
            <h1>Welcome back, {display}.</h1>
            <p>Your pinned engineering tools and verified calculation records are synced to your account.</p>
          </div>
        </div>

        <div className="hero-stats-row">
          <div className="hero-stat-card">
            <strong>{favorites.length}</strong>
            <span>FAVORITES</span>
          </div>
          <div className="hero-stat-card">
            <strong>{history.length}</strong>
            <span>CALCULATIONS</span>
          </div>
          <div className="hero-stat-card">
            <strong className="status-sync-highlight">{loading ? '...' : 'SYNCED'}</strong>
            <span>STATUS</span>
          </div>
        </div>
      </div>

      {errors.map((message) => (
        <div className="workspace-data-note" key={message}>
          {message} Changes made on another device may not appear until the Supabase user data migration is applied.
        </div>
      ))}

      {/* Grid: Favorites & Recents */}
      <div className="workspace-grid demure-grid">
        {/* Favorite Tools */}
        <section className="panel workspace-panel demure-panel">
          <div className="panel-header-demure">
            <div className="panel-title-group">
              <div className="panel-icon-badge amber-badge">
                <Bookmark size={15} />
              </div>
              <h2>Favorite tools</h2>
            </div>
            <span className="panel-count-pill">{favorites.length} pinned</span>
          </div>

          <div className="workspace-items-list">
            {loading ? (
              <p className="workspace-empty">Loading your favorites…</p>
            ) : favorites.length ? (
              favorites.map((f) => (
                <a className="workspace-row demure-row" href={toolHref(f)} key={f}>
                  <span className="workspace-row-icon amber-icon">
                    <Wrench size={15} />
                  </span>
                  <div className="workspace-row-text">
                    <b>{f}</b>
                    <small>Engineering utility</small>
                  </div>
                  <ChevronRight size={15} className="row-arrow" />
                </a>
              ))
            ) : (
              <p className="workspace-empty">Star tools across the toolbox to pin your favorites here for one-click access.</p>
            )}
          </div>
        </section>

        {/* Recently Used */}
        <section className="panel workspace-panel demure-panel">
          <div className="panel-header-demure">
            <div className="panel-title-group">
              <div className="panel-icon-badge blue-badge">
                <Clock3 size={15} />
              </div>
              <h2>Recently used</h2>
            </div>
            <span className="panel-count-pill">Recent activity</span>
          </div>

          <div className="workspace-items-list">
            {loading ? (
              <p className="workspace-empty">Loading your recent tools…</p>
            ) : recent.length ? (
              recent.map((f, i) => (
                <a className="workspace-row demure-row" href={toolHref(f)} key={f}>
                  <span className="workspace-row-icon blue-icon">
                    <Calculator size={15} />
                  </span>
                  <div className="workspace-row-text">
                    <b>{f}</b>
                    <small>{i === 0 ? 'Last opened' : 'Recently used'}</small>
                  </div>
                  <span className="recent-order-pill">{i === 0 ? 'Active' : `#${i + 1}`}</span>
                </a>
              ))
            ) : (
              <p className="workspace-empty">Tools you open will automatically appear here.</p>
            )}
          </div>
        </section>

        {/* Calculation History Ledger */}
        <section className="panel workspace-panel workspace-history demure-panel">
          <div className="panel-header-demure">
            <div className="panel-title-group">
              <div className="panel-icon-badge purple-badge">
                <Calculator size={15} />
              </div>
              <div>
                <h2>Calculation ledger</h2>
                <small className="panel-sub-desc">Saved formula outputs and engineering math runs</small>
              </div>
            </div>
            <span className="panel-count-pill">{history.length} records</span>
          </div>

          <div className="ledger-scroll-wrap">
            {loading ? (
              <p className="workspace-empty">Loading your calculations…</p>
            ) : history.length ? (
              history.map((row) => (
                <article className="workspace-calculation demure-ledger-row" key={row.id}>
                  <div className="ledger-info">
                    <div className="ledger-meta-line">
                      <span className="ledger-tool-badge">{row.tool_name}</span>
                      <small>{new Date(row.created_at).toLocaleString()}</small>
                    </div>
                    <b className="ledger-expression code-font">{row.expression}</b>
                  </div>
                  <strong className="ledger-result-pill code-font">{row.result}</strong>
                </article>
              ))
            ) : (
              <p className="workspace-empty">Calculations you complete across the toolbox will appear here.</p>
            )}
          </div>
        </section>

      </div>
    </div>
  );
}

export function PolicyPage({type}:{type:'terms'|'privacy'}){const privacy=type==='privacy';return <main className="policy-shell"><article className="policy-card"><a className="auth-logo" href="/"><MdbLogo className="auth-logo-svg"/></a><p className="auth-eyebrow">MECHTOOLBOX · {privacy?'PRIVACY':'TERMS'}</p><h1>{privacy?'Privacy overview':'Terms of use'}</h1><p className="policy-updated">For the MechToolbox engineering utility platform.</p>{privacy?<><h2>Information stored</h2><p>When you create an account, Supabase Auth stores your sign-in email and credential securely. Your profile name and avatar, favorites, recently used tools, calculation history, and feedback reports are stored with your account so the workspace can sync across devices.</p><h2>How it is used</h2><p>Account information is used to provide sign-in, account recovery, personal workspace features, and responses to feedback. Database access policies restrict personal records to the account that owns them and authorized administrators.</p><h2>Your choices</h2><p>You can use public calculators, conversions, formulas and references without signing in. You can update your profile or sign out at any time. For account or data deletion requests, contact the MechToolbox site administrator.</p></>:<><h2>Engineering use</h2><p>MechToolbox provides engineering calculations and reference material for educational and preliminary use. You are responsible for checking assumptions, units, applicable codes, standards, and manufacturer data before relying on a result.</p><h2>Accounts</h2><p>Keep your account credentials private and provide accurate account information. Personal workspace data is associated with your signed-in account. Do not attempt to access another user's data or interfere with the service.</p><h2>Service availability</h2><p>Tools and reference material are provided as available and may be corrected or changed. Do not use the platform as the sole basis for safety-critical, regulated, or final design decisions.</p></>}<a className="policy-back" href="/register"><ArrowLeft size={15}/> Back to account creation</a></article></main>}

export function SignedInRoute({user,children}:{user:User|null;children:ReactNode}){useEffect(()=>{if(!user)location.replace(`/login?next=${encodeURIComponent(location.pathname)}`)},[user]);return user?<>{children}</>:<div className="auth-callback"><div className="auth-callback-card"><p>Checking your sign-in…</p></div></div>}

export const authIsConfigured = supabaseConfigured;
