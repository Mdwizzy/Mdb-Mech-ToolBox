import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Clock3,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Send,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type SubmissionKind = 'formula' | 'knowledge_article' | 'issue' | 'feedback';
type Submission = {
  id: string;
  kind: SubmissionKind;
  title: string;
  category: string;
  summary: string;
  body: any[];
  images: string[];
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at: string;
};
type Notice = { id: string; title: string; message: string; read_at: string | null; created_at: string };

type UploadedImage = {
  name: string;
  size: number;
  dataUrl: string;
};

const kinds: { value: SubmissionKind; label: string; icon: string }[] = [
  { value: 'formula', label: 'Formula', icon: '📐' },
  { value: 'knowledge_article', label: 'Knowledge Article', icon: '📚' },
  { value: 'issue', label: 'Report Issue', icon: '🐞' },
  { value: 'feedback', label: 'Feedback', icon: '💬' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function processDeviceImage(file: File): Promise<UploadedImage> {
  return new Promise((resolve) => {
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = (e) =>
        resolve({ name: file.name, size: file.size, dataUrl: e.target?.result as string });
      reader.readAsDataURL(file);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve({ name: file.name, size: Math.round((dataUrl.length * 3) / 4), dataUrl });
          return;
        }
        resolve({ name: file.name, size: file.size, dataUrl: e.target?.result as string });
      };
      img.onerror = () =>
        resolve({ name: file.name, size: file.size, dataUrl: e.target?.result as string });
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function CommunityWorkspace({ user }: { user: User | null }) {
  const [kind, setKind] = useState<SubmissionKind>('formula');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [equation, setEquation] = useState('');
  const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    if (!supabase || !user) return;
    const [submissionResult, notificationResult] = await Promise.all([
      supabase
        .from('user_submissions')
        .select('id,kind,title,category,summary,body,images,status,admin_note,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('user_notifications')
        .select('id,title,message,read_at,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);
    if (submissionResult.error || notificationResult.error) {
      setError(
        'Could not load workspace submissions. Confirm the community submissions migration has been applied.'
      );
      return;
    }
    setError('');
    setSubmissions(submissionResult.data || []);
    setNotifications(notificationResult.data || []);
  };

  useEffect(() => {
    void load();
  }, [user?.id]);

  const handleDeviceFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const remainingSlots = 2 - uploadedImages.length;
    if (remainingSlots <= 0) {
      setError('You can attach a maximum of two pictures.');
      return;
    }
    setError('');
    const selected = Array.from(files).slice(0, remainingSlots);
    const valid = selected.filter((f) => f.type.startsWith('image/'));
    if (!valid.length) {
      setError('Please choose valid image files (PNG, JPG, WEBP, or SVG).');
      return;
    }

    try {
      const processed = await Promise.all(valid.map(processDeviceImage));
      setUploadedImages((prev) => [...prev, ...processed].slice(0, 2));
    } catch {
      setError('Could not process selected image. Please try another file.');
    }
  };

  const removeUploadedImage = (index: number) => {
    setUploadedImages((prev) => prev.filter((_, i) => i !== index));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !user) return;
    setBusy(true);
    setError('');
    setNotice('');

    const images = uploadedImages.map((img) => img.dataUrl);
    if (images.length > 2) {
      setError('You can attach a maximum of two pictures.');
      setBusy(false);
      return;
    }

    const body =
      kind === 'formula'
        ? [
            { heading: 'Equation', formula: equation.trim() },
            ...(details.trim() ? [{ heading: 'Use and assumptions', text: details.trim() }] : []),
          ]
        : [{ heading: kind === 'knowledge_article' ? 'Article' : 'Details', text: details.trim() }];
    const contentSummary =
      kind === 'issue' || kind === 'feedback' ? details.trim().slice(0, 280) : summary.trim();
    const payload = {
      user_id: user.id,
      kind,
      title: title.trim(),
      category: category.trim() || 'General',
      summary: contentSummary,
      body,
      images,
    };
    const { data, error: saveError } = await supabase
      .from('user_submissions')
      .insert(payload)
      .select('id,kind,title,category,summary,body,images,status,admin_note,created_at')
      .single();
    if (saveError) {
      setError(saveError.message);
    } else {
      if (data) setSubmissions((current) => [data as Submission, ...current]);
      setNotice('Submitted for admin review. You’ll see its status and any message here.');
      setTitle('');
      setCategory('General');
      setSummary('');
      setDetails('');
      setEquation('');
      setUploadedImages([]);
    }
    setBusy(false);
  };

  const markRead = async (item: Notice) => {
    if (!supabase || item.read_at) return;
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('user_notifications')
      .update({ read_at: readAt })
      .eq('id', item.id)
      .eq('user_id', user?.id);
    if (!updateError)
      setNotifications((current) =>
        current.map((n) => (n.id === item.id ? { ...n, read_at: readAt } : n))
      );
  };

  return (
    <section className="community-workspace community-workspace-page">
      <div className="community-heading">
        <div>
          <div className="eyebrow">COMMUNITY & SUPPORT</div>
          <h2>Share with MechToolbox</h2>
          <p>Submit formulas and knowledge articles for review, or send private reports and feedback.</p>
        </div>
        <button
          type="button"
          className="community-refresh"
          onClick={() => void load()}
          title="Refresh workspace"
        >
          <Clock3 size={15} /> Refresh
        </button>
      </div>

      {error && <div className="community-message error">{error}</div>}
      {notice && (
        <div className="community-message success">
          <Check size={16} />
          {notice}
        </div>
      )}

      <div className="community-grid">
        <form className="community-form demure-form community-contribution-card" onSubmit={submit}>
          <div className="form-head-title">
            <Send size={16} />
            <h3>New Contribution</h3>
          </div>

          {/* Segmented Type Pill Switcher */}
          <div className="community-type-switcher" role="tablist">
            {kinds.map((item) => (
              <button
                type="button"
                key={item.value}
                role="tab"
                aria-selected={kind === item.value}
                className={`type-pill ${kind === item.value ? 'selected' : ''}`}
                onClick={() => setKind(item.value)}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <label className="field-block">
            <span>Title</span>
            <input
              required
              minLength={3}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'formula'
                  ? 'e.g. Pressure drop in a pipe'
                  : kind === 'knowledge_article'
                  ? 'e.g. Pump seal inspection basics'
                  : kind === 'issue'
                  ? 'Short issue summary'
                  : 'Feedback subject'
              }
            />
          </label>

          {(kind === 'formula' || kind === 'knowledge_article') && (
            <>
              <label className="field-block">
                <span>Category</span>
                <input
                  maxLength={80}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Fluid mechanics, Solid mechanics, Thermodynamics"
                />
              </label>
              <label className="field-block">
                <span>Short summary</span>
                <textarea
                  required
                  rows={2}
                  maxLength={400}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="What will engineers learn or calculate with this?"
                />
              </label>
              {kind === 'formula' && (
                <label className="field-block">
                  <span>Formula / equation</span>
                  <input
                    required
                    maxLength={500}
                    value={equation}
                    onChange={(e) => setEquation(e.target.value)}
                    placeholder="e.g. Δp = f · (L / D) · (ρ · v² / 2)"
                    className="code-font"
                  />
                </label>
              )}
            </>
          )}

          {(kind === 'issue' || kind === 'feedback') && (
            <label className="field-block">
              <span>Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {kind === 'issue' ? (
                  <>
                    <option value="calculation_error">Incorrect calculation</option>
                    <option value="broken_tool">Broken tool</option>
                    <option value="reference_error">Incorrect reference</option>
                    <option value="technical_issue">Technical issue</option>
                  </>
                ) : (
                  <>
                    <option value="suggestion">Suggestion</option>
                    <option value="feature_request">Feature request</option>
                  </>
                )}
              </select>
            </label>
          )}

          <label className="field-block">
            <span>
              {kind === 'knowledge_article'
                ? 'Article content'
                : kind === 'formula'
                ? 'Explanation, variables & assumptions (optional)'
                : 'Details'}
            </span>
            <textarea
              required={kind !== 'formula'}
              rows={kind === 'knowledge_article' ? 7 : 4}
              maxLength={10000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={
                kind === 'knowledge_article'
                  ? 'Write step-by-step procedure, maintenance steps, safety precautions, or examples.'
                  : kind === 'formula'
                  ? 'Define variables, units, valid ranges, Reynolds limits, or worked practical numbers.'
                  : 'Describe what happened: include the tool, your inputs, and expected output.'
              }
            />
          </label>

          {/* Device Image Uploader Zone (No links required) */}
          {(kind === 'formula' || kind === 'knowledge_article') && (
            <div className="community-device-uploader">
              <div className="uploader-header">
                <b>Supporting pictures · max 2</b>
                <small>Upload diagrams, test photos, or schematics directly from your device</small>
              </div>

              {/* Drag & Drop Zone */}
              <div
                className={`upload-drop-card ${isDragOver ? 'dragover' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  void handleDeviceFiles(e.dataTransfer.files);
                }}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  multiple
                  className="device-file-input-hidden"
                  onChange={(e) => void handleDeviceFiles(e.target.files)}
                />
                <div className="upload-icon-gem">
                  <UploadCloud size={20} />
                </div>
                <div className="upload-main-text">Drop images here or choose from your device</div>
                <div className="upload-sub-text">PNG, JPG, WEBP, or SVG up to 5 MB each</div>
                <button
                  type="button"
                  className="browse-device-action-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadedImages.length >= 2}
                >
                  <ImageIcon size={14} />
                  Choose from Device
                </button>
              </div>

              {/* Live Image Previews */}
              {uploadedImages.length > 0 && (
                <div className="uploaded-previews-grid">
                  {uploadedImages.map((img, idx) => (
                    <div className="uploaded-preview-item" key={idx}>
                      <img src={img.dataUrl} alt={img.name} className="uploaded-preview-img" />
                      <div className="uploaded-preview-info">
                        <span className="uploaded-file-name" title={img.name}>
                          {img.name}
                        </span>
                        <span className="uploaded-file-size">
                          {formatBytes(img.size)} · Device file
                        </span>
                        <span className="uploaded-ready-pill">Ready to submit</span>
                      </div>
                      <button
                        type="button"
                        className="uploaded-remove-btn"
                        onClick={() => removeUploadedImage(idx)}
                        title="Remove image"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <button className="primary-btn submit-btn" disabled={busy}>
            {busy ? 'Submitting…' : 'Submit for review'}
          </button>
          <small className="community-private-note">
            Nothing is published until an admin reviews it. Reports and feedback stay private.
          </small>
        </form>

        {/* Side Panel: Notifications and My Submissions */}
        <div className="community-side">
          {/* Notifications */}
          <section className="community-notifications demure-side-card">
            <div className="side-card-title">
              <div className="title-left">
                <Bell size={16} />
                <h3>Notifications</h3>
              </div>
              <span className="count-pill">{notifications.filter((n) => !n.read_at).length}</span>
            </div>
            {notifications.length ? (
              <div className="notif-list">
                {notifications.map((item) => (
                  <button
                    key={item.id}
                    className={`community-notification ${item.read_at ? '' : 'unread'}`}
                    onClick={() => void markRead(item)}
                  >
                    <b>{item.title}</b>
                    <p>{item.message}</p>
                    <small>
                      {new Date(item.created_at).toLocaleString()}
                      {!item.read_at && ' · New'}
                    </small>
                  </button>
                ))}
              </div>
            ) : (
              <p className="community-empty">Admin updates will appear here.</p>
            )}
          </section>

          {/* Submissions */}
          <section className="community-submissions demure-side-card">
            <div className="side-card-title">
              <div className="title-left">
                <FileText size={16} />
                <h3>My Submissions</h3>
              </div>
              <span className="count-pill">{submissions.length}</span>
            </div>
            {submissions.length ? (
              <div className="subs-list">
                {submissions.map((item) => (
                  <article className="community-submission" key={item.id}>
                    <div className="community-submission-top">
                      <b>{item.title}</b>
                      <span className={`submission-status ${item.status}`}>{item.status}</span>
                    </div>
                    <small>
                      {item.kind.replace('_', ' ')} · {new Date(item.created_at).toLocaleDateString()}
                    </small>
                    {item.admin_note && (
                      <p className="community-admin-note">
                        <MessageSquare size={13} />
                        {item.admin_note}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="community-empty">Your submissions and review status will appear here.</p>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}
