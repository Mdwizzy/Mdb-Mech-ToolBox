import { useEffect, useMemo, useState } from 'react';
import { Bell, Check, Eye, FileText, Image, MessageSquare, Send, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Submission = {
  id: string; user_id: string; kind: 'formula' | 'knowledge_article' | 'issue' | 'feedback';
  title: string; category: string; summary: string; body: any[]; images: string[];
  status: 'pending' | 'approved' | 'rejected'; admin_note: string; created_at: string;
  published_content_id: string | null;
};

const toBlocks = (submission: Submission) => [
  ...(Array.isArray(submission.body) ? submission.body : []),
  ...(submission.images || []).map((image, index) => ({ heading: `Image ${index + 1}`, image_url: image, alt: `${submission.title} image ${index + 1}` })),
];

export default function CommunityReview() {
  const [items, setItems] = useState<Submission[]>([]);
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [notifyId, setNotifyId] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState<Submission | null>(null);

  const load = async () => {
    if (!supabase) return;
    const { data, error: loadError } = await supabase.from('user_submissions').select('*').order('created_at', { ascending: false }).limit(300);
    if (loadError) setError(`${loadError.message}. Apply the community submissions migration if the table is missing.`);
    else { setError(''); setItems((data || []) as Submission[]); }
  };
  useEffect(() => { void load(); }, []);
  const visible = useMemo(() => items.filter((item) => filter === 'all' || item.status === 'pending'), [items, filter]);

  const notify = async (item: Submission, title: string, text: string) => {
    if (!supabase || !text.trim()) return false;
    const { error: notifyError } = await supabase.from('user_notifications').insert({ user_id: item.user_id, submission_id: item.id, title: title.trim(), message: text.trim() });
    if (notifyError) { setError(`Review saved, but the notification could not be sent: ${notifyError.message}`); return false; }
    return true;
  };

  const review = async (item: Submission, decision: 'approved' | 'rejected') => {
    if (!supabase) return;
    setBusyId(item.id); setError(''); setNotice('');
    let publishedId: string | null = null;
    if (decision === 'approved' && (item.kind === 'formula' || item.kind === 'knowledge_article')) {
      const { data: { user } } = await supabase.auth.getUser();
      const type = item.kind === 'formula' ? 'formula' : 'article';
      const { data, error: publishError } = await supabase.from('engineering_content').insert({
        title: item.title,
        slug: `${item.title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 90) || type}-${item.id.slice(0, 8)}`,
        content_type: type,
        category: item.category || 'General',
        summary: item.summary || '',
        body: toBlocks(item),
        sources: [],
        status: 'published',
        featured: false,
        created_by: user?.id,
      }).select('id').single();
      if (publishError || !data) { setError(publishError?.message || 'Could not publish the approved content.'); setBusyId(''); return; }
      publishedId = data.id;
    }
    const { data: { user } } = await supabase.auth.getUser();
    const adminNote = (notes[item.id] || '').trim();
    const { error: updateError } = await supabase.from('user_submissions').update({
      status: decision,
      admin_note: adminNote,
      reviewed_by: user?.id,
      reviewed_at: new Date().toISOString(),
      published_content_id: publishedId,
    }).eq('id', item.id);
    if (updateError) {
      if (publishedId) await supabase.from('engineering_content').delete().eq('id', publishedId);
      setError(updateError.message); setBusyId(''); return;
    }
    const label = item.kind === 'formula' || item.kind === 'knowledge_article'
      ? decision === 'approved' ? 'Your submission is approved and now published' : 'Your submission was not approved'
      : decision === 'approved' ? 'Your report has been reviewed' : 'Your report was closed without approval';
    const body = adminNote || (decision === 'approved' && (item.kind === 'formula' || item.kind === 'knowledge_article')
      ? 'Your contribution is now available in the public MechToolbox reference library.'
      : 'Open My Workspace to see your submission status.');
    const sent = await notify(item, label, body);
    setNotice(sent ? 'Review saved and user notified.' : 'Review saved. Notification needs attention.');
    setBusyId('');
    await load();
  };

  const remove = async (item: Submission) => {
    if (!supabase || !confirm(`Delete “${item.title}” and any published copy? This cannot be undone.`)) return;
    setBusyId(item.id); setError('');
    if (item.published_content_id) {
      const { error: contentError } = await supabase.from('engineering_content').delete().eq('id', item.published_content_id);
      if (contentError) { setError(contentError.message); setBusyId(''); return; }
    }
    const { error: deleteError } = await supabase.from('user_submissions').delete().eq('id', item.id);
    if (deleteError) setError(deleteError.message); else { setNotice('Submission and any published copy deleted.'); await load(); }
    setBusyId('');
  };

  const sendMessage = async (item: Submission) => {
    if (!message.trim()) return;
    setBusyId(item.id); setError('');
    const sent = await notify(item, 'Message from the MechToolbox admin', message);
    if (sent) { setNotice(`Notification sent to ${item.title}'s submitter.`); setNotifyId(''); setMessage(''); }
    setBusyId('');
  };

  return <div className="admin-panel community-review-panel">
    <div className="admin-manager-toolbar"><div><h2>Community submissions</h2><p>Review contributions and private reports. Approved formulas and articles are published for everyone.</p></div><div className="community-review-tools"><select className="admin-select" value={filter} onChange={(e) => setFilter(e.target.value as 'pending' | 'all')}><option value="pending">Pending review</option><option value="all">All submissions</option></select><button className="admin-primary compact" onClick={() => void load()}>Refresh</button></div></div>
    {error && <div className="admin-inline-error">{error}</div>}{notice && <div className="admin-notice">{notice}</div>}
    {visible.length ? <div className="community-review-list">{visible.map((item) => <article className="community-review-card" key={item.id}>
      <header><div><span className={`submission-status ${item.status}`}>{item.status}</span><span className="community-kind">{item.kind.replace('_', ' ')} · {item.category}</span><h3>{item.title}</h3><small>Submitted {new Date(item.created_at).toLocaleString()} · User {item.user_id}</small></div><button className="admin-icon-button" title="View details" onClick={() => setPreview(item)}><Eye size={17}/></button></header>
      <p>{item.summary || item.body?.map((block: any) => block.text || block.formula).filter(Boolean).join(' ') || 'No summary provided.'}</p>
      {item.images?.length > 0 && <div className="community-review-images">{item.images.slice(0, 2).map((src, i) => <a href={src} target="_blank" rel="noreferrer" key={src}><img src={src} alt={`${item.title} image ${i + 1}`}/><span><Image size={13}/> Picture {i + 1}</span></a>)}</div>}
      {item.admin_note && <p className="community-review-old-note"><MessageSquare size={14}/> Previous review note: {item.admin_note}</p>}
      {item.status === 'pending' && <label className="community-review-note">Review note (optional)<textarea value={notes[item.id] || ''} onChange={(e) => setNotes((all) => ({ ...all, [item.id]: e.target.value }))} rows={2} placeholder="Give the user a helpful reason or next step."/></label>}
      <div className="community-review-actions">{item.status === 'pending' && <><button className="admin-primary compact" disabled={busyId === item.id} onClick={() => void review(item, 'approved')}><Check size={14}/>{item.kind === 'issue' || item.kind === 'feedback' ? 'Mark reviewed' : 'Approve & publish'}</button><button className="community-reject" disabled={busyId === item.id} onClick={() => void review(item, 'rejected')}><X size={14}/>Reject</button></>}<button onClick={() => { setNotifyId(notifyId === item.id ? '' : item.id); setMessage(''); }}><Bell size={14}/>Send notification</button><button className="community-delete" disabled={busyId === item.id} onClick={() => void remove(item)}><Trash2 size={14}/>Delete</button></div>
      {notifyId === item.id && <div className="community-notify-form"><textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} maxLength={1000} placeholder="Write a private in-app notification for this user."/><button className="admin-primary compact" disabled={busyId === item.id || !message.trim()} onClick={() => void sendMessage(item)}><Send size={14}/>Send</button></div>}
    </article>)}</div> : <div className="admin-empty">{filter === 'pending' ? 'No submissions are waiting for review.' : 'No submissions have been sent yet.'}</div>}
    {preview && <div className="admin-modal-scrim" onMouseDown={(e) => e.target === e.currentTarget && setPreview(null)}><section className="admin-editor community-preview"><header><div><h2><FileText size={17}/> {preview.title}</h2><p>{preview.kind.replace('_', ' ')} · {preview.category} · {preview.status}</p></div><button className="admin-icon-button" onClick={() => setPreview(null)}><X/></button></header><p>{preview.summary}</p>{preview.body?.map((block: any, i: number) => <section key={i}><h3>{block.heading}</h3>{block.formula && <code>{block.formula}</code>}{block.text && <p>{block.text}</p>}</section>)}{preview.images?.map((src, i) => <img className="community-preview-image" src={src} alt={`Submission image ${i + 1}`} key={src}/>)}</section></div>}
  </div>;
}
