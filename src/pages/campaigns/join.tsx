import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSession, signIn } from 'next-auth/react';
import { useRouter } from 'next/router';
import { FaArrowLeft, FaDiscord, FaDoorOpen } from 'react-icons/fa';
import { GameButton, GameCard } from '@/components/game/GameUI';
import { request } from '@/lib/game-client';

const invitePattern = /^[a-f0-9]{64}$/;
function inviteCode(value: string) {
  const trimmed = value.trim();
  return (trimmed.includes('#') ? trimmed.slice(trimmed.lastIndexOf('#') + 1) : trimmed).toLowerCase();
}

export default function Join() {
  const { status } = useSession();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    const fromLink = inviteCode(window.location.hash);
    let saved = '';
    try { saved = sessionStorage.getItem('campaign-invite') ?? ''; } catch {}
    setCode(fromLink || saved);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || status === 'loading') return;
    const normalized = inviteCode(code);
    if (!invitePattern.test(normalized)) {
      setError('That invitation looks incomplete. Ask your host for the full link or code.');
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (status === 'unauthenticated') {
        try { sessionStorage.setItem('campaign-invite', normalized); } catch {}
        await signIn('discord', { callbackUrl: `/campaigns/join#${normalized}` });
        return;
      }
      const result = await request<{ campaignId: string }>('/api/campaigns/join', 'POST', { code: normalized });
      try { sessionStorage.removeItem('campaign-invite'); } catch {}
      const entry=await request<import('@/lib/campaign-client').CampaignEntry>('/api/campaigns/'+encodeURIComponent(result.campaignId)).catch(()=>null);
      await router.replace('/campaigns/'+encodeURIComponent(result.campaignId)+(entry?.campaign.playMode==='multiplayer'&&entry.campaign.experienceType==='adventure'&&entry.campaign.startState==='pre-game'?'/lobby':'/setup'));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to join the adventure.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <div className="game-container game-form-shell game-join">
    <Head><title>Join Adventure | Pokémon DND</title></Head>
    <Link href="/campaigns" className="game-back"><FaArrowLeft aria-hidden="true" /> Your Adventures</Link>
    <header className="adventure-title"><h1><FaDoorOpen aria-hidden="true" /> Join Adventure</h1></header>
    <GameCard>
      <form onSubmit={submit} className="game-form">
        <label htmlFor="invite-code">Invitation link or code</label>
        <p id="invite-help">Paste the invitation your host shared with you.</p>
        <input id="invite-code" className="game-field" aria-describedby="invite-help" autoComplete="off" spellCheck={false} required value={code} onChange={event => { setCode(event.target.value); setError(''); }} />
        {error && <p className="game-error" role="alert">{error}</p>}
        <GameButton type="submit" disabled={busy || status === 'loading' || !code.trim()}>
          {status === 'unauthenticated' ? <FaDiscord aria-hidden="true" /> : <FaDoorOpen aria-hidden="true" />}
          {busy ? 'Opening adventure…' : status === 'unauthenticated' ? 'Sign in with Discord' : 'Join Adventure'}
        </GameButton>
      </form>
    </GameCard>
  </div>;
}
