import LoginPanel from '../../components/LoginPanel';
import Logo from '../../components/Logo';

export default function LoginPage() {
  return (
    <main className="login">
      <Logo size={40} />
      <h1 className="h-page">Sign in to {`Try2AT`}</h1>
      <p className="muted">
        Create a free account to track your progress across all web security topics, or sign in with
        an access code.
      </p>
      <LoginPanel />
    </main>
  );
}
