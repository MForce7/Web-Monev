import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { inputClass, linkClass } from "@components/login/constants";
import LoginBackground from "@components/login/loginBackground";
import LoginCard from "@components/login/loginCard";
import { useAuth } from "@lib/AuthContext";
import { supabase } from "@lib/supabase";

const PASSWORD_MIN_LENGTH = 8;

export default function ResetPasswordPage() {
  const { session, passwordRecovery, clearPasswordRecovery } = useAuth();
  const [linkError, setLinkError] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (params.get("error_code") === "otp_expired") {
      return "Tautan reset sudah kedaluwarsa atau telah digunakan. Minta tautan baru untuk melanjutkan.";
    }
    if (params.has("error")) {
      return params.get("error_description") ?? "Tautan reset tidak valid. Minta tautan baru untuk melanjutkan.";
    }
    return null;
  });
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const canSetPassword = passwordRecovery && Boolean(session);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (params.has("error")) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
  }, []);

  async function onRequestReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);
    setLinkError(null);
    setBusy(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        setNotice({ type: "err", text: "Permintaan reset password gagal: " + error.message });
        return;
      }

      setNotice({
        type: "ok",
        text: "Jika email terdaftar, tautan persetujuan untuk mengatur ulang password telah dikirim. Buka tautan tersebut untuk melanjutkan.",
      });
    } catch (error) {
      setNotice({
        type: "err",
        text: "Permintaan reset password gagal: " + (error instanceof Error ? error.message : String(error)),
      });
    } finally {
      setBusy(false);
    }
  }

  async function onSetPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);

    if (!canSetPassword) {
      setNotice({ type: "err", text: "Sesi persetujuan tidak tersedia. Minta tautan reset password yang baru." });
      return;
    }
    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      setNotice({ type: "err", text: `Password baru minimal ${PASSWORD_MIN_LENGTH} karakter.` });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ type: "err", text: "Konfirmasi password baru tidak cocok." });
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setNotice({ type: "err", text: "Password belum berhasil diperbarui: " + error.message });
        return;
      }

      clearPasswordRecovery();
      setCompleted(true);
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      setNotice({
        type: "err",
        text: "Password belum berhasil diperbarui: " + (error instanceof Error ? error.message : String(error)),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <LoginBackground>
      <LoginCard>
        <div className="relative z-10 my-auto space-y-5">
          <div className="text-center">
            <h2 className="mb-2 text-2xl font-bold text-[#8b0000]">
              {completed ? "Password diperbarui" : canSetPassword ? "Atur password baru" : "Lupa password?"}
            </h2>
            <p className="text-sm text-gray-600">
              {completed
                ? "Password akun berhasil diperbarui."
                : canSetPassword
                  ? "Tautan persetujuan email berhasil dibuka. Masukkan password baru."
                  : "Masukkan email akun. Tautan persetujuan akan dikirim ke email tersebut."}
            </p>
          </div>

          {completed ? (
            <Link
              to="/dashboard"
              className="block rounded-full bg-blue-500 px-6 py-3 text-center font-semibold text-white transition hover:bg-blue-600"
            >
              Kembali ke aplikasi
            </Link>
          ) : canSetPassword ? (
            <form onSubmit={onSetPassword} className="space-y-4">
              <label htmlFor="reset-new-password" className="block text-sm font-medium text-gray-700">
                Password baru
                <input
                  id="reset-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                  className={`${inputClass} mt-1`}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              <label htmlFor="reset-confirm-password" className="block text-sm font-medium text-gray-700">
                Konfirmasi password baru
                <input
                  id="reset-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                  className={`${inputClass} mt-1`}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-blue-500 px-6 py-3 font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "Menyimpan..." : "Simpan password baru"}
              </button>
            </form>
          ) : (
            <>
              {linkError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {linkError}
                </p>
              )}
              <form onSubmit={onRequestReset} className="space-y-4">
                <label htmlFor="reset-email" className="block text-sm font-medium text-gray-700">
                  Email akun
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    className={`${inputClass} mt-1`}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@contoh.id"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-full bg-blue-500 px-6 py-3 font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? "Mengirim..." : "Kirim tautan persetujuan"}
                </button>
              </form>
            </>
          )}

          {notice && (
            <p
              role={notice.type === "err" ? "alert" : "status"}
              className={`text-sm ${notice.type === "err" ? "text-red-700" : "text-teal-700"}`}
            >
              {notice.text}
            </p>
          )}

          {!completed && (
            <p className="text-center text-sm">
              <Link to="/login" className={linkClass}>
                Kembali ke halaman masuk
              </Link>
            </p>
          )}
        </div>
      </LoginCard>
    </LoginBackground>
  );
}
