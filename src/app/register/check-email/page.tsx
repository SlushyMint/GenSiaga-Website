import Image from "next/image";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import AuroraBackground from "@/components/AuroraBackground";

export default function CheckEmailPage() {
  return (
    <div className="auth-root">
      <AuroraBackground variant="violet" />

      <div className="auth-card auth-card--center">
        <Image src="/logo.png" alt="GenSiaga" width={130} height={40} priority className="auth-logo" />

        <div className="auth-icon-circle">
          <MailCheck size={28} />
        </div>

        <h1 className="auth-title">Cek email kamu</h1>
        <p className="auth-subtitle">
          Kami sudah mengirim link konfirmasi ke email yang kamu daftarkan. Klik link tersebut untuk
          mengaktifkan akun sebelum masuk.
        </p>

        <p className="auth-switch">
          <Link href="/login">Kembali ke halaman masuk</Link>
        </p>
      </div>
    </div>
  );
}
