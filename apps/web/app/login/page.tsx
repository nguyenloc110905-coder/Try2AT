import LoginPanel from '../../components/LoginPanel';
import Logo from '../../components/Logo';

export default function LoginPage() {
  return (
    <main id="main-content" className="login" aria-labelledby="login-title">
      <Logo size={40} />
      <h1 id="login-title" className="h-page">
        Đăng nhập vào Try2AT
      </h1>
      <p className="muted">
        Đăng nhập bằng Google hoặc Facebook, hoặc dùng mã mời do giảng viên gửi.
      </p>
      <LoginPanel />
    </main>
  );
}
