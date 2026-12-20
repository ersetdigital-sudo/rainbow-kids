"use client";
/* eslint-disable @next/next/no-img-element -- logo invoice dari Pengaturan Toko berupa data URL */

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { formatDate } from "@/lib/date";
import { rp } from "@/lib/format";
import {
  arStatus,
  itemProfit,
  saleCost,
  saleDiscount,
  saleOps,
  salePaid,
  saleProfit,
  saleSub,
  saleTotal,
  variantLabel,
} from "@/lib/calc";
import { useStore } from "@/lib/store";
import { PageHead } from "@/components/ui/PageHead";

export function InvoiceView({ invoiceId }: { invoiceId?: string }) {
  const { db } = useStore();
  const fallback = db.sales[db.sales.length - 1]?.id ?? "";
  const [selected, setSelected] = useState(invoiceId ?? fallback);
  const wrapRef = useRef<HTMLDivElement>(null);
  /** Dokumen yang sedang dicetak; null = keduanya (Ctrl+P). */
  const [doc, setDoc] = useState<"jalan" | "faktur" | null>(null);
  /** Skala lembar A4 mengikuti lebar layar supaya selalu tampil utuh (210mm = 794px). */
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => {
      const cs = getComputedStyle(el);
      const avail =
        el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      setZoom(Math.min(1, Math.max(0.3, avail / 794)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sale =
    db.sales.find((s) => s.id === selected) ??
    (invoiceId ? null : db.sales[db.sales.length - 1]);
  if (!sale) {
    if (invoiceId) {
      return (
        <>
          <PageHead
            title="Invoice"
            subtitle="Invoice tidak ditemukan di data penjualan."
          />
          <div className="card p-8 text-center">
            <div className="font-bold text-lg" style={{ color: "var(--nv)" }}>
              Invoice sudah dihapus
            </div>
            <p className="text-sm mt-1" style={{ color: "var(--mu)" }}>
              Invoice {invoiceId} sudah dihapus dari data penjualan.
            </p>
            <Link href="/sales" className="btn mt-4">
              Kembali ke daftar penjualan
            </Link>
          </div>
        </>
      );
    }
    return <p className="text-sm">Belum ada invoice.</p>;
  }

  const b = db.biz;
  // Rekening tujuan transfer selalu dari Pengaturan Toko (satu rekening
  // untuk semua invoice), tidak lagi per toko.
  const transferTo = b.bank;
  // Logo & catatan kaki invoice berasal dari Pengaturan Toko.
  const logo = db.prefs.logo;
  const note = db.prefs.note.trim();
  const st = arStatus(sale);
  const statusStyle =
    st === "Lunas"
      ? { background: "#E7F6EC", color: "#15803D" }
      : st === "Terlambat"
        ? { background: "#fdecec", color: "#b91c1c" }
        : { background: "#fdf3e1", color: "#b45309" };

  /** Cetak satu dokumen saja; judul halaman dipakai browser sebagai nama file PDF. */
  const printDoc = (which: "jalan" | "faktur") => {
    const title = document.title;
    flushSync(() => setDoc(which));
    document.title = `${which === "jalan" ? "Surat Jalan" : "Faktur Penjualan"} ${sale.id}`;
    window.addEventListener(
      "afterprint",
      () => {
        document.title = title;
        setDoc(null);
      },
      { once: true },
    );
    window.print();
  };
  const address = db.customers.find(
    (c) => c.id === sale.customerId || c.name === sale.customer,
  )?.address;

  const header = (title: string, withStatus: boolean) => (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              borderBottom: "3px solid #FEC40B",
              paddingBottom: 14,
            }}
          >
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              {logo ? (
                <img
                  src={logo}
                  alt={`Logo ${b.name || "toko"}`}
                  style={{
                    width: 52,
                    height: 52,
                    objectFit: "contain",
                    borderRadius: 12,
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 12,
                    background: "#04123F",
                    color: "#FEC40B",
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 800,
                    fontSize: 20,
                  }}
                >
                  {(b.name || "TS")
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join("")
                    .toUpperCase()}
                </div>
              )}
              <div>
                <div style={{ fontWeight: 800, fontSize: 17 }}>{b.name}</div>
                <div style={{ color: "#555", lineHeight: 1.5 }}>
                  {b.addr}
                  <br />
                  {b.phone} · {b.email}
                  {b.npwp?.trim() ? (
                    <>
                      <br />
                      NPWP {b.npwp}
                    </>
                  ) : null}
                </div>
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 800,
                  letterSpacing: ".05em",
                  color: "#04123F",
                }}
              >
                {title}
              </div>
              <div style={{ marginTop: 4 }}>{sale.id}</div>
              <div style={{ marginTop: 8, display: withStatus ? undefined : "none" }}>
                <span
                  style={{
                    display: "inline-block",
                    padding: "3px 10px",
                    borderRadius: 99,
                    fontWeight: 700,
                    fontSize: 11,
                    ...statusStyle,
                  }}
                >
                  {st === "Lunas" ? "LUNAS" : "BELUM LUNAS"}
                </span>
              </div>
            </div>
          </div>
  );

  return (
    <>
      <PageHead
        title="Invoice"
        subtitle="Template A4 — logo, rekening, dan catatan kaki mengikuti Pengaturan Toko."
        actions={
          <>
            <select
              className="w-48"
              value={sale.id}
              onChange={(e) => setSelected(e.target.value)}
              aria-label="Pilih invoice"
            >
              {db.sales
                .slice()
                .reverse()
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}
                  </option>
                ))}
            </select>
            <button type="button" className="btn" onClick={() => printDoc("jalan")}>
              PDF Surat Jalan
            </button>
            <button type="button" className="btn p" onClick={() => printDoc("faktur")}>
              PDF Faktur
            </button>
            <Link href="/settings" className="btn">
              Atur alamat toko
            </Link>
          </>
        }
      />

      <div className="invwrap" ref={wrapRef}>
        {/* Lembar 1: surat jalan. */}
        <div className={`a4${doc === "faktur" ? " skip-print" : ""}`} style={{ zoom }}>
          {header("SURAT JALAN", false)}
          <div style={{ display: "flex", justifyContent: "space-between", margin: "18px 0" }}>
            <div style={{ maxWidth: 380 }}>
              <div style={{ color: "#777", fontSize: 10, textTransform: "uppercase", letterSpacing: ".08em" }}>
                Dikirim kepada
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, marginTop: 3 }}>{sale.customer}</div>
              {address && <div style={{ color: "#555" }}>{address}</div>}
            </div>
            <div style={{ textAlign: "right" }}>
              <span style={{ color: "#777" }}>Tanggal:</span> {formatDate(sale.date)}
            </div>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#F5F7FB" }}>
                {["No", "Barang", "Qty", "Harga", "Jumlah"].map((h, i) => (
                  <th key={h} style={{ padding: 8, textAlign: i > 1 ? "right" : "left", fontSize: 10.5, textTransform: "uppercase" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sale.items.map((i, k) => (
                <tr key={k} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: 8 }}>{k + 1}</td>
                  <td style={{ padding: 8 }}>
                    {variantLabel(db, i.vid)}
                    {i.note ? ` — ${i.note}` : ""}
                  </td>
                  <td style={{ padding: 8, textAlign: "right" }}>{i.qty}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{rp(i.price)}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{rp(i.qty * i.price)}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 800, borderTop: "2px solid #111" }}>
                <td style={{ padding: 8 }} />
                <td style={{ padding: 8 }}>Total barang</td>
                <td style={{ padding: 8, textAlign: "right" }}>
                  {sale.items.reduce((a, i) => a + i.qty, 0)}
                </td>
                <td style={{ padding: 8 }} />
                <td style={{ padding: 8, textAlign: "right" }}>{rp(saleSub(sale))}</td>
              </tr>
              {saleDiscount(sale) > 0 && (
                <>
                  <tr>
                    <td colSpan={4} style={{ padding: "4px 8px", textAlign: "right" }}>
                      Diskon{sale.discountNote ? ` (${sale.discountNote})` : ""}
                    </td>
                    <td style={{ padding: "4px 8px", textAlign: "right" }}>− {rp(saleDiscount(sale))}</td>
                  </tr>
                  <tr style={{ fontWeight: 800 }}>
                    <td colSpan={4} style={{ padding: "4px 8px", textAlign: "right" }}>Total</td>
                    <td style={{ padding: "4px 8px", textAlign: "right" }}>{rp(saleTotal(sale))}</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>

          <div style={{ marginTop: 48, display: "flex", justifyContent: "space-between" }}>
            {["Penerima", "Pengirim", "Hormat kami"].map((role) => (
              <div key={role} style={{ textAlign: "center", width: 150 }}>
                <div>{role},</div>
                <div style={{ height: 70 }} />
                <div style={{ borderTop: "1px solid #333", paddingTop: 4, fontWeight: 600, minHeight: 22 }}>
                  {role === "Hormat kami" ? b.name : ""}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Lembar 2: faktur penjualan, untuk penagihan. */}
        <div className={`a4${doc === "jalan" ? " skip-print" : ""}`} style={{ zoom }}>
          {header("FAKTUR PENJUALAN", true)}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              margin: "18px 0",
            }}
          >
            <div>
              <div
                style={{
                  color: "#777",
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: ".08em",
                }}
              >
                Ditagihkan kepada
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, marginTop: 3 }}>
                {sale.customer}
              </div>
            </div>
            <div style={{ textAlign: "right", lineHeight: 1.7 }}>
              <span style={{ color: "#777" }}>Tanggal:</span> {formatDate(sale.date)}
              <br />
              <span style={{ color: "#777" }}>Jatuh tempo:</span>{" "}
              {sale.due ? formatDate(sale.due) : "—"}
              <br />
              <span style={{ color: "#777" }}>Pembayaran:</span>{" "}
              {sale.type === "tempo" ? "Tempo" : "COD"}
            </div>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#F5F7FB" }}>
                {["No", "Barang", "Qty", "Harga", "Jumlah"].map((h, i) => (
                  <th
                    key={h}
                    style={{
                      padding: 8,
                      textAlign: i > 1 ? "right" : "left",
                      fontSize: 10.5,
                      textTransform: "uppercase",
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sale.items.map((i, k) => (
                <tr key={k} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: 8 }}>{k + 1}</td>
                  <td style={{ padding: 8 }}>
                    {variantLabel(db, i.vid)}
                    {i.note ? ` — ${i.note}` : ""}
                  </td>
                  <td style={{ padding: 8, textAlign: "right" }}>{i.qty}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{rp(i.price)}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>
                    {rp(i.qty * i.price)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              marginTop: 14,
            }}
          >
            <div style={{ width: 260, lineHeight: 2 }}>
              <div
                style={{ display: "flex", justifyContent: "space-between" }}
              >
                <span>Subtotal</span>
                <span>{rp(saleSub(sale))}</span>
              </div>
              {saleDiscount(sale) > 0 && (
                <div
                  style={{ display: "flex", justifyContent: "space-between" }}
                >
                  <span>
                    Diskon
                    {sale.discountNote ? ` (${sale.discountNote})` : ""}
                  </span>
                  <span>− {rp(saleDiscount(sale))}</span>
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: 800,
                  fontSize: 15,
                  borderTop: "2px solid #111",
                  paddingTop: 4,
                }}
              >
                <span>Total</span>
                <span>{rp(saleTotal(sale))}</span>
              </div>
              <div
                style={{ display: "flex", justifyContent: "space-between", color: "#555" }}
              >
                <span>Dibayar</span>
                <span>{rp(salePaid(sale))}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: 700,
                }}
              >
                <span>Sisa tagihan</span>
                <span>{rp(Math.max(saleTotal(sale) - salePaid(sale), 0))}</span>
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: 40,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
            }}
          >
            <div style={{ color: "#555", lineHeight: 1.6, fontSize: 11 }}>
              <b>Pembayaran transfer ke:</b>
              <br />
              {transferTo}
              <br />
              Mohon cantumkan no. invoice saat transfer.
            </div>
            <div style={{ textAlign: "center", width: 160 }}>
              <div>Hormat kami,</div>
              <div style={{ height: 60 }} />
              <div
                style={{
                  borderTop: "1px solid #333",
                  paddingTop: 4,
                  fontWeight: 600,
                }}
              >
                {b.name}
              </div>
            </div>
          </div>

          {note ? (
            <div
              style={{
                marginTop: 18,
                borderTop: "1px solid #E6E8F0",
                paddingTop: 10,
                color: "#555",
                fontSize: 10.5,
                lineHeight: 1.6,
              }}
            >
              {note}
            </div>
          ) : null}
        </div>
      </div>

      <p className="text-xs mt-4" style={{ color: "var(--mu)" }}>
        <Link href="/sales" style={{ color: "var(--gold-3)", fontWeight: 600 }}>
          ← Kembali ke daftar penjualan
        </Link>
      </p>

      {/* Panel internal: tidak ikut tercetak, tidak tampil di dokumen toko. */}
      <div className="card p-5 mt-4 no-print">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="font-bold">Rincian internal invoice</div>
          <span className="text-xs" style={{ color: "var(--mu)" }}>
            Untuk catatan internal — tidak ikut dicetak di invoice
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-5 mt-3">
          <div>
            <div className="text-[12px] font-bold uppercase tracking-wide mb-1" style={{ color: "var(--mu)" }}>
              Pembayaran
            </div>
            {sale.payments.length === 0 ? (
              <div className="text-[13px]" style={{ color: "var(--mu)" }}>
                Belum ada pembayaran
              </div>
            ) : (
              sale.payments.map((p, i) => (
                <div
                  key={i}
                  className="flex justify-between text-[13px] py-1 border-b"
                  style={{ borderColor: "#F0F1F6" }}
                >
                  <span>
                    {formatDate(p.date)} · {p.method}
                    {p.status === "Diajukan" && (
                      <span style={{ color: "var(--wa)" }}> (diajukan)</span>
                    )}
                  </span>
                  <span className="num font-semibold">{rp(p.amt)}</span>
                </div>
              ))
            )}
            <div
              className="flex justify-between text-[13px] py-2 font-bold"
            >
              <span>Sisa tagihan</span>
              <span className="num">
                {rp(Math.max(saleTotal(sale) - salePaid(sale), 0))}
              </span>
            </div>
          </div>

          <div>
            <div className="text-[12px] font-bold uppercase tracking-wide mb-1" style={{ color: "var(--mu)" }}>
              Laba transaksi
            </div>
            <div className="flex justify-between text-[13px] py-1 border-b" style={{ borderColor: "#F0F1F6" }}>
              <span style={{ color: "var(--mu)" }}>
                Total penjualan{saleDiscount(sale) > 0 && " (setelah diskon)"}
              </span>
              <span className="num">{rp(saleTotal(sale))}</span>
            </div>
            <div className="flex justify-between text-[13px] py-1 border-b" style={{ borderColor: "#F0F1F6" }}>
              <span style={{ color: "var(--mu)" }}>− Modal barang</span>
              <span className="num">{rp(saleCost(sale))}</span>
            </div>
            <div className="flex justify-between text-[13px] py-1 border-b" style={{ borderColor: "#F0F1F6" }}>
              <span style={{ color: "var(--mu)" }}>− Ongkos kirim &amp; biaya</span>
              <span className="num">{rp(saleOps(sale))}</span>
            </div>
            <div
              className="flex justify-between text-[14px] py-2 font-bold"
              style={{ color: saleProfit(sale) >= 0 ? "var(--ok)" : "var(--er)" }}
            >
              <span>Laba transaksi</span>
              <span className="num">{rp(saleProfit(sale))}</span>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div
            className="text-[12px] font-bold uppercase tracking-wide mb-1"
            style={{ color: "var(--mu)" }}
          >
            Laba per barang (per unit)
          </div>
          {sale.items.map((i, k) => (
            <div
              key={k}
              className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px] py-1 border-b"
              style={{ borderColor: "#F0F1F6" }}
            >
              <span className="font-semibold" style={{ color: "var(--nv)" }}>
                {variantLabel(db, i.vid)}
                {i.note ? ` — ${i.note}` : ""}
              </span>
              <span className="num" style={{ color: "var(--mu)" }}>
                {i.qty} × {rp(i.price)} · modal {rp(i.cost)}/unit
              </span>
              <span
                className="num"
                style={{ color: itemProfit(i) >= 0 ? "var(--ok)" : "var(--er)" }}
              >
                laba {rp(itemProfit(i))}/unit · total{" "}
                {rp(itemProfit(i) * i.qty)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
