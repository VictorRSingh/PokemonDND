
import { useEffect, useRef, useState } from 'react';
import { GameButton } from '@/components/game/GameUI';
import { request } from '@/lib/game-client';

type Invite = { id: string; expiresAt: string; maxUses: number; useCount: number; revokedAt: string | null };

export default function Invitations({ id, blocked, compact }: { id: string; blocked?: string; compact?: boolean }) {
  const path = `/api/campaigns/${encodeURIComponent(id)}/invitations`;
  const [rows, setRows] = useState<Invite[]>();
  const [hours, setHours] = useState(24);
  const [maxUses, setMaxUses] = useState(1);
  const [link, setLink] = useState<{ inviteId: string; url: string }>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  useEffect(() => {
    let live = true;
    request<Invite[]>(path).then(data => { if (live) setRows(data); })
      .catch(error => { if (live) setError(error.message); });
    return () => { live = false; };
  }, [path]);

  async function mutate(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (error) { setError(error instanceof Error ? error.message : 'Invitation could not be updated.'); }
    finally { locked.current = false; setBusy(false); }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setNotice('Invitation link copied.');
    } catch {
      setNotice('Select the link field and copy it manually.');
    }
  }

  return <section className={compact ? 'space-y-3' : 'mt-6 rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-3'}>
    {!compact && <h2 className="text-xl font-bold">Invitations</h2>}
    {blocked && <p role="status">{blocked} You can still view or revoke existing invitations.</p>}
    <form onSubmit={event => {
      event.preventDefault();
      if (!blocked) void mutate(async () => {
        const { invitation, code } = await request<{ invitation: Invite; code: string }>(path, 'POST', { hours, maxUses });
        setLink({ inviteId: invitation.id, url: `${window.location.origin}/campaigns/join#${code}` });
        setRows(previous => [invitation, ...(previous ?? [])]);
      });
    }}>
      <fieldset disabled={busy || !rows || !!blocked} className="flex flex-wrap items-end gap-3">
        <label>Expires in hours<input className="game-field block w-24" type="number" min={1} max={168} required value={hours} onChange={event => setHours(event.target.valueAsNumber || 0)} /></label>
        <label>Maximum uses<input className="game-field block w-24" type="number" min={1} max={100} required value={maxUses} onChange={event => setMaxUses(event.target.valueAsNumber || 0)} /></label>
        <GameButton type="submit">Generate invitation</GameButton>
      </fieldset>
    </form>
    {link && <div className="space-y-2">
      <p>Copy this link now. It cannot be retrieved later.</p>
      <input aria-label="Invitation link" readOnly value={link.url} className="game-field w-full" onFocus={event => event.target.select()} />
      <GameButton variant="secondary" onClick={() => void copy()}>Copy link</GameButton>
    </div>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="text-red-400">{error}</p>}
    {rows ? rows.length ? <ul className="space-y-2">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700 pt-2">
      <span>{row.useCount}/{row.maxUses} uses · {row.revokedAt ? 'Revoked' : new Date(row.expiresAt) <= new Date() ? 'Expired' : `Expires ${new Date(row.expiresAt).toLocaleString()}`}</span>
      {!row.revokedAt && <GameButton variant="secondary" disabled={busy} onClick={() => void mutate(async () => {
        await request(`${path}/${row.id}`, 'DELETE');
        setRows(previous => previous?.map(invite => invite.id === row.id ? { ...invite, revokedAt: new Date().toISOString() } : invite));
        setLink(previous => previous?.inviteId === row.id ? undefined : previous);
        setNotice('Invitation revoked.');
      })}>Revoke</GameButton>}
    </li>)}</ul> : <p>No invitations yet.</p> : !error && <p role="status">Loading invitations...</p>}
  </section>;
}
