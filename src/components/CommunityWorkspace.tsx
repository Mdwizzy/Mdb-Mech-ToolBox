import { FormEvent, useEffect, useState } from 'react';
import { Bell, Check, Clock3, FileText, MessageSquare, Send, X } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type SubmissionKind = 'formula' | 'knowledge_article' | 'issue' | 'feedback';
type Submission = {
  id: string; kind: SubmissionKind; title: string; category: string; summary: string;
  body: any[]; images: string[]; status: 'pending' | 'approved' | 'rejected'; admin_note: string; created_at: string;
};
type Notice = { id: string; title: string; message: string; read_at: string | null; created_at: string };

const kinds: { value: SubmissionKind; label: string }[] = [
  { value: 'formula', label: 'Submit a formula' },
  { value: 'knowledge_article', label: 'Submit a knowledge article' },
  { value: 'issue', label: 'Report an issue' },
  { value: 'feedback', label: 'Give feedback' },
];

export default function CommunityWorkspace({ user }: { user: User | null }) {
  const [kind, setKind] = useState<SubmissionKind>('formula');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [equation, setEquation] = useState('');
  const [imageOne, setImageOne] = useState('');
  const [imageTwo, setImageTwo] = useState('');
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    if (!supabase || !user) return;
    const [submissionResult, notificationResult] = await Promise.all([
      supabase.from('user_submissions').select('id,kind,title,category,summary,body,images,status,admin_note,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('user_notifications').select('id,title,message,read_at,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50),
    ]);
    if (submissionResult.error || notificationResult.error) {
      setError('Could not load workspace submissions. Confirm the community submissions migration has been applied.');
      return;
    }
    setError('');
    setSubmissions(submissionResult.data || []);
    setNotifications(notificationResult.data || []);
  };

  useEffect(() => { void load(); }, [user?.id]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !user) return;
    setBusy(true); setError(''); setNotice('');
    const images = [imageOne.trim(), imageTwo.trim()].filter(Boolean);
    if (images.length > 2 || images.some((url) => !/^https?:\/\//i.test(url))) {
      setError('Images must be valid http or https image URLs. Add up to two, or leave both blank.');
      setBusy(false); return;
    }
    const body = kind === 'formula'
      ? [{ heading: 'Equation', formula: equation.trim() }, ...(details.trim() ? [{ heading: 'Use and assumptions', text: details.trim() }] : [])]
      : [{ heading: kind === 'knowledge_article' ? 'Article' : 'Details', text: details.trim() }];
    const contentSummary = kind === 'issue' || kind === 'feedback' ? details.trim().slice(0, 280) : summary.trim();
    const payload = { user_id: user.id, kind, title: title.trim(), category: category.trim() || 'General', summary: contentSummary, body, images };
    const { data, error: saveError } = await supabase.from('user_submissions').insert(payload).select('id,kind,title,category,summary,body,images,status,admin_note,created_at').single();
    if (saveError) setError(saveError.message);
    else {
      if (data) setSubmissions((current) => [data as Submission, ...current]);
      setNotice('Submitted for admin review. You’ll see its status and any message here.');
      setTitle(''); setCategory('General'); setSummary(''); setDetails(''); setEquation(''); setImageOne(''); setImageTwo('');
    }
    setBusy(false);
  };

  const markRead = async (item: Notice) => {
    if (!supabase || item.read_at) return;
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase.from('user_notifications').update({ read_at: readAt }).eq('id', item.id).eq('user_id', user?.id);
    if (!updateError) setNotifications((current) => current.map((n) => n.id === item.id ? { ...n, read_at: readAt } : n));
  };

  return <section className="panel community-workspace">
    <div className="community-heading"><div><div className="eyebrow">COMMUNITY & SUPPORT</div><h2>Share with MechToolbox</h2><p>Submit formulas and knowledge articles for review, or send a private issue report or feedback.</p></div><button type="button" className="community-refresh" onClick={() => void load()} title="Refresh workspace"><Clock3 size={16}/> Refresh</button></div>
    {error && <div className="community-message error">{error}</div>}
    {notice && <div className="community-message success"><Check size={16}/>{notice}</div>}
    <div className="community-grid">
      <form className="community-form" onSubmit={submit}>
        <h3><Send size={17}/> New submission</h3>
        <label>What would you like to do?<select value={kind} onChange={(e) => setKind(e.target.value as SubmissionKind)}>{kinds.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
        <label>Title<input required minLength={3} maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'formula' ? 'e.g. Pressure drop in a pipe' : kind === 'knowledge_article' ? 'e.g. Pump seal inspection basics' : kind === 'issue' ? 'Short issue summary' : 'Feedback subject'}/></label>
        {(kind === 'formula' || kind === 'knowledge_article') && <>
          <label>Category<input maxLength={80} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Fluid mechanics"/></label>
          <label>Short summary<textarea required rows={2} maxLength={400} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What should readers learn?"/></label>
          {kind === 'formula' && <label>Formula / equation<input required maxLength={500} value={equation} onChange={(e) => setEquation(e.target.value)} placeholder="e.g. Δp = f (L/D) (ρv²/2)"/></label>}
        </>}
        {(kind === 'issue' || kind === 'feedback') && <label>Category<select value={category} onChange={(e) => setCategory(e.target.value)}>{kind === 'issue' ? <><option value="calculation_error">Incorrect calculation</option><option value="broken_tool">Broken tool</option><option value="reference_error">Incorrect reference</option><option value="technical_issue">Technical issue</option></> : <><option value="suggestion">Suggestion</option><option value="feature_request">Feature request</option></>}</select></label>}
        <label>{kind === 'knowledge_article' ? 'Article content' : kind === 'formula' ? 'Explanation and assumptions (optional)' : 'Details'}<textarea required={kind !== 'formula'} rows={kind === 'knowledge_article' ? 7 : 4} maxLength={10000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={kind === 'knowledge_article' ? 'Write the explanation, steps, safety notes, or examples.' : kind === 'formula' ? 'Explain variables, units, limits, or a worked example.' : 'Describe what happened and include the tool, inputs, and expected behavior.'}/></label>
        {(kind === 'formula' || kind === 'knowledge_article') && <div className="community-images"><b>Optional pictures · maximum two</b><p>Paste direct image links (https://…). Pictures appear publicly only if the content is approved.</p><label>Picture URL 1<input type="url" value={imageOne} onChange={(e) => setImageOne(e.target.value)} placeholder="https://…"/></label><label>Picture URL 2<input type="url" value={imageTwo} onChange={(e) => setImageTwo(e.target.value)} placeholder="https://…"/></label>{(imageOne || imageTwo) && <div className="community-image-previews">{[imageOne, imageTwo].filter(Boolean).map((src) => <img key={src} src={src} alt="Submission preview" onError={(e) => { e.currentTarget.style.display = 'none'; }}/>)}</div>}</div>}
        <button className="primary-btn" disabled={busy}>{busy ? 'Submitting…' : 'Submit for review'}</button>
        <small className="community-private-note">Nothing is published until an admin reviews it. Reports and feedback stay private.</small>
      </form>
      <div className="community-side">
        <section className="community-notifications"><h3><Bell size={17}/> Notifications <span>{notifications.filter((n) => !n.read_at).length}</span></h3>{notifications.length ? notifications.map((item) => <button key={item.id} className={`community-notification ${item.read_at ? '' : 'unread'}`} onClick={() => void markRead(item)}><b>{item.title}</b><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString()}{!item.read_at && ' · New'}</small></button>) : <p className="community-empty">Admin updates will appear here.</p>}</section>
        <section className="community-submissions"><h3><FileText size={17}/> My submissions <span>{submissions.length}</span></h3>{submissions.length ? submissions.map((item) => <article className="community-submission" key={item.id}><div className="community-submission-top"><b>{item.title}</b><span className={`submission-status ${item.status}`}>{item.status}</span></div><small>{item.kind.replace('_', ' ')} · {new Date(item.created_at).toLocaleDateString()}</small>{item.admin_note && <p className="community-admin-note"><MessageSquare size={14}/>{item.admin_note}</p>}</article>) : <p className="community-empty">Your submissions and review status will appear here.</p>}</section>
      </div>
    </div>
  </section>;
}
