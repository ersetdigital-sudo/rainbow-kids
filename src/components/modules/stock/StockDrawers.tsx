"use client";

import { findVariant, qtyDelta, variantLabel } from "@/lib/calc";
import { formatDate } from "@/lib/date";
import { rp } from "@/lib/format";
import { useStore } from "@/lib/store";
import { Drawer } from "@/components/ui/Drawer";
import type { HistoryEntry } from "@/lib/types";

/** Tampilan satu kejadian: warna selalu ditemani ikon dan teks. */
function look(h: HistoryEntry) {
  const delta = qtyDelta(h.desc);
  if (h.desc.startsWith("Barang dihapus"))
    return { icon: "✕", label: "Dihapus", tone: "b-er", delta: null };
  if (delta !== null && delta > 0)
    return { icon: "↑", label: "Stok masuk", tone: "b-ok", delta };
  if (delta !== null && delta < 0)
    return { icon: "↓", label: "Stok keluar", tone: "b-er", delta };
  if (h.type === "Harga")
    return { icon: "Rp", label: "Harga berubah", tone: "b-wa", delta: null };
  return { icon: "•", label: h.type, tone: "b-in", delta: null };
}

/* ---------- Riwayat varian ---------- */
export function VariantHistoryDrawer({
  vid,
  onClose,
}: {
  vid: string | null;
  onClose: () => void;
}) {
  const { db } = useStore();
  const variant = vid ? findVariant(db, vid) : null;
  const entries = db.history.filter((h) => h.vid === vid).slice().reverse();
  const days = [...new Set(entries.map((h) => h.date))];
  const sum = (sign: 1 | -1) =>
    entries.reduce((a, h) => {
      const d = qtyDelta(h.desc);
      return d !== null && Math.sign(d) === sign ? a + Math.abs(d) : a;
    }, 0);

  return (
    <Drawer
      open={Boolean(vid)}
      onClose={onClose}
      title={`Riwayat · ${vid ? variantLabel(db, vid) : ""}`}
    >
      {variant && (
        <div
          className="grid grid-cols-3 gap-2 rounded-2xl p-3 mb-5 text-white"
          style={{ background: "linear-gradient(135deg, #04123f, #0e2160)" }}
        >
          {[
            { label: "Stok sekarang", value: variant.stock },
            { label: "Total masuk", value: `+${sum(1)}` },
            { label: "Total keluar", value: `−${sum(-1)}` },
          ].map((s) => (
            <div key={s.label} className="px-2 py-1">
              <div className="text-[11px] text-white/70">{s.label}</div>
              <div className="num text-2xl font-extrabold">{s.value}</div>
            </div>
          ))}
          <div className="col-span-3 border-t border-white/15 px-2 pt-2 text-[12px] text-white/70">
            Harga kulak <b className="num" style={{ color: "#fec40b" }}>{rp(variant.cost)}</b> / pcs
          </div>
        </div>
      )}

      {entries.length === 0 && (
        <div className="py-10 text-center text-sm" style={{ color: "var(--mu)" }}>
          Belum ada riwayat
        </div>
      )}

      {days.map((day) => (
        <section key={day} className="mb-4">
          <h4
            className="text-[11px] font-extrabold uppercase mb-2"
            style={{ color: "var(--mu)", letterSpacing: "0.08em" }}
          >
            {formatDate(day)}
          </h4>
          <ol className="space-y-2">
            {entries
              .filter((h) => h.date === day)
              .map((h, i) => {
                const l = look(h);
                return (
                  <li
                    key={i}
                    className="flex items-start gap-3 rounded-2xl bg-white p-3"
                    style={{
                      border: "1px solid var(--ln)",
                      boxShadow: "0 1px 2px rgba(4,18,63,0.05)",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className={`bd ${l.tone} !grid place-items-center !w-10 !h-10 !p-0 !rounded-xl flex-none !text-[15px] font-extrabold before:!hidden`}
                    >
                      {l.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[13.5px]" style={{ color: "var(--nv)" }}>
                        {l.label}
                      </div>
                      <div className="text-[12.5px] break-words">{h.desc}</div>
                      <div className="text-[11.5px] mt-1" style={{ color: "var(--mu)" }}>
                        oleh {h.user}
                      </div>
                    </div>
                    {l.delta !== null && (
                      <span className={`bd ${l.tone} num flex-none !text-[14px] font-extrabold`}>
                        {l.delta > 0 ? "+" : "−"}
                        {Math.abs(l.delta)}
                      </span>
                    )}
                  </li>
                );
              })}
          </ol>
        </section>
      ))}
    </Drawer>
  );
}
