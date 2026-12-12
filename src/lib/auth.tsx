"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "./supabase";
import { roleFromMetadata } from "./roles";
import type { Role } from "./types";

type Result = { ok: boolean; msg: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Pesan error Supabase Auth diterjemahkan agar mudah dipahami pengguna. */
const AUTH_ERRORS: Record<string, string> = {
  "Invalid login credentials": "Email atau password salah",
  "User not found": "Email atau password salah",
  "Email not confirmed": "Email belum dikonfirmasi. Cek kotak masuk email.",
  "Email rate limit exceeded": "Terlalu banyak percobaan masuk. Coba lagi nanti.",
  "User is banned": "Akun ini dinonaktifkan Owner. Hubungi Owner toko.",
  "Too many requests": "Terlalu banyak percobaan masuk. Coba lagi nanti.",
};

function authError(message: string): string {
  return AUTH_ERRORS[message] ?? message;
}

/**
 * Role akun yang sedang masuk. Dibaca dari `app_metadata` (hanya service role
 * yang bisa menulis); `user_metadata` tidak lagi dipakai sebagai fallback.
 */
export function roleOfSession(
  user: Session["user"] | null | undefined,
): Role | null {
  if (!user) return null;
  return roleFromMetadata(user.app_metadata);
}

/**
 * Token dari link "lupa password" ada di hash URL. `null` bila alamat ini
 * bukan dari link tersebut; `expired` bila linknya sudah tidak berlaku.
 */
export function readRecoveryHash() {
  if (typeof window === "undefined") return null;
  const hash = new URLSearchParams(window.location.hash.slice(1));
  if (hash.get("error_code") === "otp_expired") return { expired: true as const };
  if (hash.get("type") !== "recovery") return null;
  return {
    expired: false as const,
    access_token: hash.get("access_token") ?? "",
    refresh_token: hash.get("refresh_token") ?? "",
  };
}

/** Kirim email berisi link untuk membuat password baru. */
export async function requestPasswordReset(email: string): Promise<Result> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, msg: "Supabase belum dikonfigurasi" };

  const mail = email.trim().toLowerCase();
  if (!EMAIL_RE.test(mail)) return { ok: false, msg: "Format email tidak valid" };

  const { error } = await supabase.auth.resetPasswordForEmail(mail, {
    redirectTo: window.location.origin,
  });
  if (error) return { ok: false, msg: "Email gagal dikirim. Coba lagi beberapa menit lagi." };
  return { ok: true, msg: "Kalau email itu terdaftar, link reset sudah dikirim. Cek kotak masuk & spam." };
}

/**
 * Simpan password baru memakai token dari link email. Memakai klien sementara
 * supaya sesi utama (gerbang login) tidak berubah di tengah proses.
 */
export async function saveRecoveredPassword(
  tokens: { access_token: string; refresh_token: string },
  password: string,
): Promise<Result> {
  if (password.length < 6) return { ok: false, msg: "Password minimal 6 karakter" };

  const temp = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    { auth: { persistSession: false, autoRefreshToken: false, storageKey: "rk-recovery" } },
  );
  const session = await temp.auth.setSession(tokens);
  if (session.error) return { ok: false, msg: "Link sudah tidak berlaku. Minta link baru." };

  const { error } = await temp.auth.updateUser({ password });
  if (error) {
    return {
      ok: false,
      msg: error.code === "same_password"
        ? "Password baru harus berbeda dari password lama"
        : error.message,
    };
  }
  await temp.auth.signOut();
  return { ok: true, msg: "Password sudah diganti. Silakan masuk." };
}

type AuthValue = {
  /** True bila Supabase (URL + anon key) tersedia. */
  configured: boolean;
  /** False selama sesi tersimpan masih dibaca. */
  ready: boolean;
  session: Session | null;
  signIn: (email: string, password: string) => Promise<Result>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  // Tanpa Supabase tidak perlu menunggu apa pun: langsung mode lokal.
  const [ready, setReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;

    // Link reset dibuka di perangkat yang masih login: keluar dulu supaya
    // form password baru yang tampil, bukan dashboard.
    const start = readRecoveryHash()
      ? supabase.auth.signOut({ scope: "local" })
      : Promise.resolve();

    start.then(() => supabase.auth.getSession()).then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  /**
   * Verifikasi email & password pengguna ke Supabase Auth.
   * Mengembalikan `ok: false` beserta pesan siap tampil bila gagal.
   */
  const signIn = useCallback(
    async (email: string, password: string): Promise<Result> => {
      const supabase = getSupabase();
      if (!supabase) return { ok: false, msg: "Supabase belum dikonfigurasi" };

      const mail = email.trim().toLowerCase();
      if (!mail) return { ok: false, msg: "Isi email" };
      if (!EMAIL_RE.test(mail)) {
        return { ok: false, msg: "Format email tidak valid" };
      }
      if (!password) return { ok: false, msg: "Isi password" };

      const { data, error } = await supabase.auth.signInWithPassword({
        email: mail,
        password,
      });
      if (error) return { ok: false, msg: authError(error.message) };
      if (!data.user) return { ok: false, msg: "Gagal masuk. Coba lagi." };

      return { ok: true, msg: `Masuk sebagai ${data.user.email ?? mail}` };
    },
    [],
  );

  const signOut = useCallback(async () => {
    await getSupabase()?.auth.signOut();
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      configured: isSupabaseConfigured,
      ready,
      session,
      signIn,
      signOut,
    }),
    [ready, session, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return ctx;
}
