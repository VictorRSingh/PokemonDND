import Link from 'next/link';
import { useRouter } from 'next/router';
import { signOut, useSession } from 'next-auth/react';
import type { ReactNode } from 'react';
import { FaBookOpen, FaChevronDown, FaUser } from 'react-icons/fa';

export function TrainerAvatar({ image, name }: { image?: string | null; name?: string | null }) {
  return <span className="game-avatar" aria-hidden="true">{image
    ? <img src={image} alt="" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }} />
    : null}<span>{name?.trim().charAt(0).toUpperCase() || <FaUser />}</span></span>;
}

export function GameNavigation() {
  const { data: session } = useSession();
  const { pathname } = useRouter();
  const trainers = pathname === '/app' || pathname.startsWith('/dm/');
  return <header className="game-header">
    <Link href="/" className="game-brand"><span className="game-ball" aria-hidden="true" /><span>Pokémon<span>DND</span></span></Link>
    <nav aria-label="Game navigation">
      <Link href="/campaigns" aria-current={trainers ? undefined : 'page'}><FaBookOpen aria-hidden="true" /> Adventures</Link>
      <Link href="/app" aria-current={trainers ? 'page' : undefined}><FaUser aria-hidden="true" /> Trainers</Link>
    </nav>
    {session?.user ? <details className="game-account">
      <summary><TrainerAvatar image={session.user.image} name={session.user.name} /><span>{session.user.name || 'Trainer'}</span><FaChevronDown aria-hidden="true" /></summary>
      <button type="button" onClick={() => void signOut({ callbackUrl: '/' })}>Sign out</button>
    </details> : null}
  </header>;
}

export default function GameLayout({ children }: { children: ReactNode }) {
  return <div className="game-layout"><GameNavigation /><main className="game-main">{children}</main></div>;
}
