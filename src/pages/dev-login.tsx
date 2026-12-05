import type { GetServerSideProps } from 'next';
import { GameButton, GameCard, GameLink } from '@/components/game/GameUI';
import { devLoginOrigin, devTrainerAccounts } from '@/lib/dev-login';

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  return devLoginOrigin(req) ? { props: {} } : { notFound: true };
};

export default function DevLogin() {
  return <main className="game-layout min-h-screen">
    <div className="game-container game-form-shell">
      <GameCard>
        <h1>Development sign-in</h1>
        <p>Use a separate browser profile for each test trainer without replacing your owner or other trainer sessions.</p>
        {devTrainerAccounts.map(account => (
          <form key={account.id} method="post" action="/api/auth/dev-login" style={{ marginBottom: 8 }}>
            <input type="hidden" name="trainer" value={account.id} />
            <GameButton type="submit">Sign in as {account.name}</GameButton>
          </form>
        ))}
        <GameLink href="/campaigns/join" variant="secondary">Join Adventure</GameLink>
      </GameCard>
    </div>
  </main>;
}
