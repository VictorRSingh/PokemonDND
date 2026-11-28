import type { GetServerSideProps } from 'next';
import { GameButton, GameCard, GameLink } from '@/components/game/GameUI';
import { devLoginOrigin } from '@/lib/dev-login';

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  return devLoginOrigin(req) ? { props: {} } : { notFound: true };
};

export default function DevLogin() {
  return <main className="game-layout min-h-screen">
    <div className="game-container game-form-shell">
      <GameCard>
        <h1>Development sign-in</h1>
        <p>Use a separate browser profile to sign in as Test Trainer without replacing your owner session.</p>
        <form method="post" action="/api/auth/dev-login">
          <GameButton type="submit">Sign in as Test Trainer</GameButton>
        </form>
        <GameLink href="/campaigns/join" variant="secondary">Join Adventure</GameLink>
      </GameCard>
    </div>
  </main>;
}
