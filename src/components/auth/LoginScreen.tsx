"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  readRecoveryHash,
  requestPasswordReset,
  saveRecoveredPassword,
  useAuth,
} from "@/lib/auth";

/** Layar masuk saat Supabase aktif. */
export function LoginScreen() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [needsOwner, setNeedsOwner] = useState(false);
  const [tableReady, setTableReady] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recovery, setRecovery] = useState(readRecoveryHash);
  const [mode, setMode] = useState<"login" | "forgot" | "reset">(
    recovery && !recovery.expired ? "reset" : "login",
  );
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(
    recovery?.expired ? "Link reset sudah tidak berlaku. Minta link baru." : "",
  );
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Toko baru belum punya akun: tawarkan pembuatan Owner pertama.
  useEffect(() => {
    let active = true;
    fetch("/api/bootstrap")
      .then((r) => r.json())
      .then((json: { needsOwner?: boolean; tableReady?: boolean }) => {
        if (!active) return;
        if (json?.needsOwner) setNeedsOwner(true);
        if (json?.tableReady === false) setTableReady(false);
      })
      .catch(() => {
        /* tanpa Supabase, mode lokal dipakai */
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);

    if (mode !== "login") {
      const res =
        mode === "forgot"
          ? await requestPasswordReset(email)
          : recovery && !recovery.expired
            ? await saveRecoveredPassword(recovery, password)
            : { ok: false, msg: "Link reset sudah tidak berlaku. Minta link baru." };
      setBusy(false);
      if (!res.ok) {
        setError(res.msg);
        return;
      }
      setNotice(res.msg);
      if (mode === "reset") {
        window.history.replaceState(null, "", window.location.pathname);
        setRecovery(null);
        setPassword("");
        setMode("login");
      }
      return;
    }

    if (needsOwner) {
      const res = await fetch("/api/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; msg?: string }
        | null;
      if (!json?.ok) {
        setBusy(false);
        setError(json?.msg || "Gagal membuat akun Owner");
        return;
      }
    }

    const result = await signIn(email, password);
    setBusy(false);
    if (!result.ok) {
      setError(result.msg);
      setPassword("");
      return;
    }

    // Sesi aktif: StoreProvider membaca data toko, AppShell menahan dashboard
    // sampai siap, lalu halaman dashboard yang ditampilkan.
    router.replace("/");
  };

  const switchMode = (next: "login" | "forgot") => {
    setMode(next);
    setError("");
    setNotice("");
    setPassword("");
  };

  const field = "!h-12 !rounded-xl !text-[14px]";

  return (
    <div className="min-h-full grid lg:grid-cols-[1.05fr_1fr] bg-[#f5f7fb] lg:bg-white">
      <aside
        className="relative hidden lg:flex flex-col justify-between overflow-hidden p-12 text-white"
        style={{ background: "linear-gradient(150deg, #04123f 0%, #0e2160 100%)" }}
      >
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 w-96 h-96 rounded-full blur-3xl opacity-30"
          style={{ background: "#fec40b" }}
        />
        <div className="relative font-extrabold tracking-wide">Rainbow Kids</div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight">
            Stok, penjualan, dan piutang dalam <span style={{ color: "#fec40b" }}>satu layar.</span>
          </h2>
          <p className="mt-4 text-[15px] text-white/70">
            Catat nota supplier, buat invoice, dan pantau laba toko tanpa input dua kali.
          </p>
        </div>
        <div className="relative text-[12px] text-white/50">Kasir &amp; Inventory</div>
      </aside>

      <main className="grid place-items-center px-5 py-10 bg-[#f5f7fb] lg:bg-white">
        <form
          className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-[0_10px_40px_rgba(4,18,63,0.08)] lg:p-0 lg:shadow-none"
          onSubmit={submit}
          aria-label="Masuk ke aplikasi"
        >
          <div
            className="w-12 h-12 rounded-2xl grid place-items-center font-extrabold mb-6"
            style={{ background: "#04123f", color: "#fec40b" }}
          >
            RK
          </div>
          <h1 className="text-[26px] font-extrabold leading-tight" style={{ color: "var(--nv)" }}>
            {needsOwner
              ? "Buat akun Owner"
              : mode === "forgot"
                ? "Lupa password"
                : mode === "reset"
                  ? "Password baru"
                  : "Selamat datang"}
          </h1>
          <p className="text-[13px] mt-1.5 mb-6" style={{ color: "var(--mu)" }}>
            {needsOwner
              ? "Toko ini belum punya akun. Buat akun Owner pertama."
              : mode === "forgot"
                ? "Isi email akunmu, nanti dikirim link untuk membuat password baru."
                : mode === "reset"
                  ? "Buat password baru untuk akunmu."
                  : "Masuk dengan email & password yang dibuat Owner."}
          </p>

          {!tableReady && (
            <div
              className="text-[12px] mb-4 rounded-xl px-3 py-2"
              style={{ background: "var(--wab)", border: "1px solid #f6e4a6", color: "var(--wa)" }}
            >
              Tabel data di Supabase belum dibuat. Jalankan <b>supabase/schema.sql</b> di SQL
              Editor Supabase dulu — tanpa itu data toko tidak tersimpan.
            </div>
          )}

          {needsOwner && (
            <div className="mb-4">
              <label className="f" htmlFor="login-name">Nama</label>
              <input
                id="login-name"
                className={field}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                disabled={busy}
                required
              />
            </div>
          )}

          {mode !== "reset" && (<>
          <label className="f" htmlFor="login-email">Email</label>
          <input
            id="login-email"
            className={field}
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            required
          />

          </>)}

          {mode !== "forgot" && (<>
          <label className="f mt-4" htmlFor="login-password">
            {mode === "reset" ? "Password baru" : "Password"}
          </label>
          <div className="relative">
            <input
              id="login-password"
              className={`${field} !pr-24`}
              type={showPassword ? "text" : "password"}
              autoComplete={needsOwner || mode === "reset" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={needsOwner || mode === "reset" ? "Minimal 6 karakter" : "Password"}
              disabled={busy}
              required
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1.5 text-[12px] font-bold"
              style={{ color: "var(--mu)" }}
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
            >
              {showPassword ? "Sembunyi" : "Lihat"}
            </button>
          </div>
          </>)}

          {notice && (
            <div
              role="status"
              className="text-[12.5px] mt-3 rounded-xl px-3 py-2"
              style={{ background: "var(--wab)", color: "var(--wa)" }}
            >
              {notice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="text-[12.5px] mt-3 rounded-xl px-3 py-2"
              style={{ background: "var(--color-danger-bg)", color: "var(--er)" }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn p w-full justify-center mt-6 !h-12 !rounded-xl !text-[14px]"
            disabled={busy}
          >
            {busy
              ? "Memproses..."
              : needsOwner
                ? "Buat akun & masuk"
                : mode === "forgot"
                  ? "Kirim link"
                  : mode === "reset"
                    ? "Simpan password"
                    : "Masuk"}
          </button>

          {!needsOwner && mode !== "reset" && (
            <button
              type="button"
              className="block mx-auto mt-4 text-[13px] font-bold"
              style={{ color: "var(--mu)" }}
              onClick={() => switchMode(mode === "login" ? "forgot" : "login")}
              disabled={busy}
            >
              {mode === "login" ? "Lupa password?" : "Kembali ke halaman masuk"}
            </button>
          )}
        </form>
      </main>
    </div>
  );
}
