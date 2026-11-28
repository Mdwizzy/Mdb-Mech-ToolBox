import { FormEvent, useState } from 'react';
import { Send } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function FeedbackForm() {
  const [kind, setKind] = useState<'issue' | 'feedback'>('issue');
  const [category, setCategory] = useState('technical_issue');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setMessage('');
    if (!supabase) { setMessage('Submissions are unavailable until this app is connected to Supabase.'); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setMessage('Sign in to submit a report or feedback.'); return; }
    setBusy(true);
    const { error } = await supabase.from('user_submissions').insert({
      user_id: user.id,
      kind,
      title: title.trim(),
      category,
      summary: details.trim().slice(0, 280),
      body: [{ heading: 'Details', text: details.trim() }],
      images: [],
    });
    setBusy(false);
    if (error) setMessage(error.message);
    else { setMessage('Sent for admin review. Check My Workspace for status and replies.'); setTitle(''); setDetails(''); }
  };

  return <div className="content page-content"><div className="page-heading"><div className="eyebrow">HELP IMPROVE THE TOOLBOX</div><h1>Report an issue or give feedback</h1><p>Your submission is private and visible to the admin team for review.</p></div>
    <form className="panel feedback-form" onSubmit={submit}>
      <label>Submission type<select value={kind} onChange={(e) => { const next = e.target.value as 'issue' | 'feedback'; setKind(next); setCategory(next === 'issue' ? 'technical_issue' : 'suggestion'); }}><option value="issue">Report an issue</option><option value="feedback">Give feedback</option></select></label>
      <label>Category<select value={category} onChange={(e) => setCategory(e.target.value)}>{kind === 'issue' ? <><option value="calculation_error">Incorrect calculation</option><option value="broken_tool">Broken tool</option><option value="reference_error">Incorrect reference</option><option value="technical_issue">Technical issue</option></> : <><option value="suggestion">Suggestion</option><option value="feature_request">Feature request</option></>}</select></label>
      <label>Short title<input required minLength={3} maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What should we look into?"/></label>
      <label>Details<textarea required rows={7} maxLength={10000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Include the tool, values, units, expected result, or idea."/></label>
      <button className="primary-btn" disabled={busy}><Send size={15}/>{busy ? 'Sending…' : 'Send for review'}</button>
      {message && <p className="feedback-message">{message}</p>}
    </form>
  </div>;
}
