import LoginPanel from '../../components/LoginPanel';
import Logo from '../../components/Logo';

export default function LoginPage() {
  return (
    <main className="login">
      <Logo size={40} />
      <h1 className="h-page">Vào học</h1>
      <p className="muted">
        Đăng nhập bằng Google hoặc Facebook, hoặc dùng mã mời do người phụ trách lớp gửi.
      </p>
      <LoginPanel />
    </main>
  );
}
