import Link from 'next/link';
import InviteForm from '../../components/InviteForm';
import { BRAND } from '../../lib';

export default function LoginPage() {
  return (
    <main className="login">
      <Link href="/" className="logo"><span className="logo-mark" aria-hidden>▸</span>{BRAND}</Link>
      <h1 className="h-page">Vào học</h1>
      <p className="muted">Nhập mã mời do người phụ trách lớp gửi cho bạn.</p>
      <InviteForm />
    </main>
  );
}
