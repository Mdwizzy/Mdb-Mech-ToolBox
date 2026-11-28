import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

function ContentBlocks({ body }: { body: any }) {
  if (!Array.isArray(body)) return null;
  return <div className="published-content-blocks">{body.map((block: any, index: number) => <div className="published-content-block" key={index}>
    {block.heading && <b>{block.heading}</b>}
    {block.formula && <code>{block.formula}</code>}
    {block.text && <p>{block.text}</p>}
    {block.image_url && <figure className="published-content-image"><img src={block.image_url} alt={block.alt || block.heading || 'Engineering reference image'} loading="lazy"/><figcaption>{block.caption || block.alt || ''}</figcaption></figure>}
    {Array.isArray(block.bullets) && <ul>{block.bullets.map((item: string, i: number) => <li key={i}>{item}</li>)}</ul>}
  </div>)}</div>;
}

export default function PublishedAdminContent({ table, contentTypes }: any) {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    let query = supabase.from(table).select('*').eq('status', 'published').order('updated_at', { ascending: false }).limit(100);
    if (table === 'engineering_content' && contentTypes) query = query.in('content_type', contentTypes);
    query.then(({ data }) => { if (live) setRows(data || []); });
    return () => { live = false; };
  }, [table, JSON.stringify(contentTypes)]);

  if (!rows.length) return null;
  if (table === 'engineering_content') return <section className="panel published-admin-content"><h2>Community and admin contributions</h2><div className="published-content-grid">{rows.map((row) => <article key={row.id}><small>{row.category} · {row.content_type}</small><h3>{row.title}</h3><p>{row.summary}</p><ContentBlocks body={row.body}/></article>)}</div></section>;
  if (table === 'fastener_reference') return <section className="panel published-admin-content"><h2>Additional published fastener references</h2><div className="table-wrap"><table><thead><tr><th>System</th><th>Size</th><th>Type</th><th>Across flats</th><th>Socket</th><th>Thread pitch</th><th>Standard</th><th>Source</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.system}</td><td><b>{row.nominal_size}</b></td><td>{row.fastener_type}</td><td>{row.across_flats ?? '—'}</td><td>{row.socket_size ?? '—'}</td><td>{row.thread_pitch ?? '—'}</td><td>{row.standard || '—'}</td><td>{row.source || '—'}</td></tr>)}</tbody></table></div></section>;
  return <section className="panel published-admin-content"><h2>Additional published material data</h2><div className="published-content-grid">{rows.map((row) => <article key={row.id}><small>{row.standard} · {row.grade}</small><h3>{row.material}</h3><p>{Object.entries(row.properties || {}).map(([key, value]) => `${key}: ${value}`).join(' · ')}</p></article>)}</div></section>;
}
