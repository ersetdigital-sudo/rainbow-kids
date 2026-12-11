"use client";

import { useMemo, useState } from "react";
import { formatDate, TODAY } from "@/lib/date";
import { rp, initials } from "@/lib/format";
import {
  activeProducts,
  lastPurchaseOf,
  matchVariant,
  purchaseTotal,
  supplierStatus,
  variantLabel,
} from "@/lib/calc";
import { useStore, type PurchaseDraft } from "@/lib/store";
import type { Purchase } from "@/lib/types";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { MoneyInput, NumberInput } from "@/components/ui/NumericInput";
import { Picker } from "@/components/ui/Picker";

/* ---------- Form pembelian ---------- */
export function PurchaseFormDrawer({
  open,
  onClose,
  purchase,
}: {
  open: boolean;
  onClose: () => void;
  /** Diisi = mode ubah nota yang sudah tercatat; kosong = catat nota baru. */
  purchase?: Purchase | null;
}) {
  const { db, savePurchase, revisePurchase, addSupplier, toast } = useStore();
  const variants = useMemo(
    () => db.products.flatMap((p) => p.variants),
    [db.products],
  );
  const [pickerOpen, setPickerOpen] = useState(false);

  /** Supplier baru yang masih menunggu approval (belum ada di db.suppliers). */
  const pendingSuppliers = useMemo(
    () =>
      db.approvals.filter(
        (a) => a.kind === "supplier" && a.status === "Menunggu",
      ),
    [db.approvals],
  );

  // State di-reset lewat remount (parent memberi key berbeda tiap dibuka).
  const [draft, setDraft] = useState<PurchaseDraft>(() =>
    purchase
      ? {
          supplier: purchase.supplier,
          nota: purchase.nota,
          date: purchase.date,
          items: purchase.items.map((i) => ({
            ...i,
            name: variantLabel(db, i.vid),
          })),
        }
      : {
          supplier: "",
          nota: "",
          date: TODAY,
          items: [{ vid: "", name: "", qty: 1, cost: 0 }],
        },
  );
  const selectedPending = pendingSuppliers.some(
    (a) =>
      (a.supplierRequest?.name ?? a.supplierName ?? "") === draft.supplier,
  );

  const total = draft.items.reduce((a, i) => a + i.qty * i.cost, 0);
  const diff = draft.items.filter((i) => {
    const v = variants.find((x) => x.id === i.vid);
    return v && v.cost !== i.cost;
  });

  const setItem = (
    index: number,
    patch: Partial<PurchaseDraft["items"][number]>,
  ) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((it, i) => (i === index ? { ...it, ...patch } : it)),
    }));

  const submit = () => {
    const res = purchase ? revisePurchase(purchase.id, draft) : savePurchase(draft);
    toast(res.msg);
    if (res.ok) onClose();
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        title={purchase ? `Ubah nota ${purchase.nota}` : "Catat pembelian dari nota"}
        footer={
          <>
            <button type="button" className="btn" onClick={onClose}>
              Batal
            </button>
            <button type="button" className="btn p" onClick={submit}>
              {purchase ? "Ajukan revisi nota" : "Ajukan nota belanja"}
            </button>
          </>
        }
      >
        <div
          className="flex gap-2.5 rounded-2xl p-3 mb-4 text-[12px]"
          style={{ background: "var(--acs)", color: "#7a5800" }}
        >
          <Icon name="purch" className="w-4 h-4 flex-none mt-0.5" />
          <p>
            {purchase ? (
              <>
                Revisi nota <b>{purchase.id}</b> ({purchase.supplier}). Setelah Owner
                menyetujui, stok dan harga modal mengikuti isi nota ini.
              </>
            ) : (
              <>
                Salin isi nota baris per baris. Stok dan harga modal baru tercatat
                setelah Owner menyetujui.
              </>
            )}
          </p>
        </div>

        <div
          className="grid grid-cols-2 gap-3 rounded-2xl p-3.5"
          style={{ background: "#f5f7fb" }}
        >
          <div className="col-span-2">
            <label className="f">Supplier</label>
            <button
              type="button"
              className="btn w-full justify-between !h-12 !rounded-xl"
              onClick={() => setPickerOpen(true)}
            >
              <span
                className="flex items-center gap-2 min-w-0 text-left"
                style={draft.supplier ? undefined : { color: "var(--mu)" }}
              >
                <span className="truncate">
                  {draft.supplier || "Pilih supplier..."}
                </span>
                {selectedPending && (
                  <span className="bd b-wa flex-none">Menunggu approval</span>
                )}
              </span>
              <span aria-hidden="true">▾</span>
            </button>
          </div>
          <div className="min-w-0">
            <label className="f" htmlFor="nota-no">No. nota / struk</label>
            <input
              id="nota-no"
              className="!h-12 !rounded-xl !bg-white"
              value={draft.nota}
              onChange={(e) => setDraft({ ...draft, nota: e.target.value })}
            />
          </div>
          <div className="min-w-0">
            <label className="f" htmlFor="nota-date">Tanggal nota</label>
            <input
              id="nota-date"
              type="date"
              className="!h-12 !rounded-xl !bg-white w-full min-w-0 !px-2"
              value={draft.date}
              onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            />
          </div>
        </div>

        <div className="flex items-center justify-between mt-6 mb-3">
          <h3 className="font-extrabold text-[15px]" style={{ color: "var(--nv)" }}>
            Daftar barang
          </h3>
          <span className="bd b-in">{draft.items.length} jenis</span>
        </div>
        <datalist id="nota-barang">
          {activeProducts(db.products).flatMap((p) => p.variants).map((v) => (
            <option key={v.id} value={variantLabel(db, v.id)} />
          ))}
        </datalist>
        <div className="space-y-3">
          {draft.items.map((it, i) => {
            const stock = variants.find((v) => v.id === it.vid)?.stock;
            const last = lastPurchaseOf(db, it.vid, purchase?.id);
            const delta = last ? it.cost - last.cost : 0;
            const pct = last && last.cost ? (delta / last.cost) * 100 : 0;
            const named = Boolean((it.name ?? "").trim());
            return (
              <div
                key={i}
                className="rounded-2xl overflow-hidden bg-white"
                style={{
                  border: "1px solid var(--ln)",
                  boxShadow: "0 1px 2px rgba(4,18,63,0.05)",
                }}
              >
                <div className="p-3.5">
                  <div className="flex items-center justify-between mb-2.5">
                    <span
                      className="grid place-items-center w-7 h-7 rounded-lg text-[12px] font-extrabold"
                      style={{ background: "#04123f", color: "#fec40b" }}
                    >
                      {i + 1}
                    </span>
                    <button
                      type="button"
                      className="grid place-items-center w-9 h-9 rounded-xl transition hover:bg-[#fdecec] disabled:opacity-30 disabled:pointer-events-none"
                      style={{ color: "var(--er)" }}
                      disabled={draft.items.length < 2}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          items: d.items.filter((_, idx) => idx !== i),
                        }))
                      }
                      aria-label={`Hapus barang ${i + 1}`}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></svg>
                    </button>
                  </div>
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-12">
                      <label className="f" htmlFor={`nota-barang-${i}`}>
                        Nama barang
                      </label>
                      <input
                        id={`nota-barang-${i}`}
                        list="nota-barang"
                        className="!h-12 !rounded-xl"
                        value={it.name ?? ""}
                        placeholder="Ketik nama barang"
                        onChange={(e) => {
                          const v = matchVariant(db.products, e.target.value);
                          setItem(i, {
                            name: e.target.value,
                            vid: v?.id ?? "",
                            ...(v ? { cost: v.cost } : {}),
                          });
                        }}
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="f">Qty</label>
                      <NumberInput
                        aria-label={`Qty barang ${i + 1}`}
                        className="!h-12 !rounded-xl text-center font-bold"
                        value={it.qty}
                        onChange={(qty) => setItem(i, { qty })}
                      />
                    </div>
                    <div className="col-span-8">
                      <label className="f">Harga kulak / pcs</label>
                      <MoneyInput
                        aria-label={`Harga kulak barang ${i + 1}`}
                        className="!h-12 !rounded-xl font-bold"
                        value={it.cost}
                        onChange={(cost) => setItem(i, { cost })}
                      />
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-end justify-between gap-3 px-3.5 py-3"
                  style={{ background: "#f7f8fc", borderTop: "1px solid var(--ln)" }}
                >
                  <div className="min-w-0 text-[11.5px] space-y-1" style={{ color: "var(--mu)" }}>
                    {!named && <div>Isi nama barang</div>}
                    {named && stock === undefined && (
                      <span className="bd b-wa">Barang baru</span>
                    )}
                    {named && stock !== undefined && (
                      <div>
                        {purchase
                          ? `Sisa stok saat ini ${stock}`
                          : `Sisa stok ${stock} → ${stock + it.qty}`}
                      </div>
                    )}
                    {last && (
                      <div>
                        Terakhir {rp(last.cost)} ({formatDate(last.date)} · {last.nota}){" "}
                        {delta !== 0 ? (
                          <span style={{ color: delta > 0 ? "var(--er)" : "var(--ok)" }}>
                            {delta > 0 ? "naik" : "turun"} {rp(Math.abs(delta))} (
                            {Math.abs(pct).toFixed(1)}%)
                          </span>
                        ) : (
                          <span>sama</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="text-right flex-none">
                    <div className="text-[11px]" style={{ color: "var(--mu)" }}>Subtotal</div>
                    <div className="num text-[17px] font-extrabold" style={{ color: "var(--nv)" }}>
                      {rp(it.qty * it.cost)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="mt-3 w-full rounded-2xl py-3 text-[13px] font-bold transition hover:border-[#c99300] hover:bg-[#fffaf0]"
          style={{ border: "1.5px dashed #cfd5e2", color: "var(--in)" }}
          onClick={() =>
            setDraft((d) => ({
              ...d,
              items: [...d.items, { vid: "", name: "", qty: 1, cost: 0 }],
            }))
          }
        >
          + Tambah barang
        </button>

        <div
          className="mt-4 rounded-3xl p-5 text-white"
          style={{ background: "linear-gradient(135deg, #04123f, #0e2160)" }}
        >
          <div className="flex items-end justify-between gap-3">
            <div className="text-[12px] text-white/70">
              Total pembelian
              <div>{draft.items.reduce((a, i) => a + i.qty, 0)} pcs</div>
            </div>
            <div className="num text-[26px] font-extrabold" style={{ color: "#fec40b" }}>
              {rp(total)}
            </div>
          </div>
          {diff.length > 0 && (
            <div className="mt-3 border-t border-white/15 pt-2 text-[12px]" style={{ color: "#fec40b" }}>
              {diff.length} barang harganya berbeda dari harga modal saat ini.
              Perubahan ikut diajukan dalam approval.
            </div>
          )}
          <div className="mt-2 text-[12px] text-white/60">
            Status bayar awal: <b>Belum Lunas</b>. Pelunasan juga butuh approval Owner.
          </div>
        </div>
      </Drawer>

      <Picker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Supplier"
        value={draft.supplier}
        options={[
          ...pendingSuppliers.map((a) => ({
            id: a.supplierId ?? `pending-${a.id}`,
            name: a.supplierRequest?.name ?? a.supplierName ?? "",
            sub: a.supplierRequest?.phone,
            badges: <span className="bd b-wa">Menunggu approval</span>,
          })),
          ...db.suppliers
            .filter((s) => supplierStatus(s) !== "Diarsipkan")
            .map((s) => ({
              id: s.id,
              name: s.name,
              sub: s.phone,
              badges:
                supplierStatus(s) === "Menunggu" ? (
                  <span className="bd b-wa">Menunggu approval</span>
                ) : undefined,
            })),
        ]}
        onSelect={(o) => setDraft((d) => ({ ...d, supplier: o.name }))}
        onCreate={(name) => {
          const res = addSupplier({ name });
          if (res.ok && res.supplier)
            setDraft((d) => ({ ...d, supplier: res.supplier!.name }));
          return res;
        }}
        createLabel="Tambah supplier baru"
        emptyText="Belum ada supplier tersimpan"
      />
    </>
  );
}

/* ---------- Detail pembelian ---------- */
export function PurchaseDetailDrawer({
  purchaseId,
  onClose,
}: {
  purchaseId: string | null;
  onClose: () => void;
}) {
  const { db, requestPurchaseLunas, toast } = useStore();
  const [editOpen, setEditOpen] = useState(false);
  const p = db.purchases.find((x) => x.id === purchaseId);

  /** Pengajuan yang masih menunggu approval Owner untuk nota ini. */
  const pendingLunas = db.approvals.find(
    (a) => a.kind === "purchase" && a.purchaseId === p?.id && a.status === "Menunggu",
  );
  const pendingRevision = db.approvals.find(
    (a) => a.kind === "notaEdit" && a.purchaseId === p?.id && a.status === "Menunggu",
  );

  if (!p) return null;

  const total = purchaseTotal(p);
  const qty = p.items.reduce((a, i) => a + i.qty, 0);

  const requestLunas = () => {
    const res = requestPurchaseLunas(p.id);
    toast(res.msg);
  };

  return (
    <>
    <Drawer
      open={Boolean(purchaseId)}
      onClose={onClose}
      title="Detail Pembelian Supplier"
      footer={
        <>
          {!pendingRevision && !editOpen && (
            <button type="button" className="btn" onClick={() => setEditOpen(true)}>
              Ubah nota
            </button>
          )}
          {p.payStatus === "Belum Lunas" && !editOpen && (
            <button type="button" className="btn p" onClick={requestLunas}>
              Ajukan pelunasan
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </>
      }
    >
      <div className="sdtop">
        <div>
          <div className="text-xs" style={{ color: "var(--mu)" }}>
            No. Pembelian
          </div>
          <div className="font-extrabold text-lg" style={{ color: "var(--nv)" }}>
            {p.id}
          </div>
        </div>
        <Badge tone={p.payStatus}>{p.payStatus}</Badge>
      </div>

      {p.payStatus === "Menunggu Lunas" && (
        <div className="sim" style={{ background: "var(--wab)", borderColor: "#f6e4a6", color: "var(--wa)" }}>
          Nota ini sudah diajukan <b>lunas</b> dan sedang menunggu persetujuan
          Owner di menu Approval — statusnya jadi <b>Menunggu Lunas</b> supaya
          tidak diajukan dua kali. Setelah disetujui, status berubah menjadi{" "}
          <b>Lunas</b>; kalau ditolak kembali ke <b>Belum Lunas</b>.
          {pendingLunas && (
            <div className="mt-1 text-[12px]">
              Diajukan {pendingLunas.user} · {pendingLunas.time}
            </div>
          )}
        </div>
      )}

      {pendingRevision && (
        <div className="sim" style={{ background: "var(--wab)", borderColor: "#f6e4a6", color: "var(--wa)" }}>
          Ada <b>pengajuan revisi nota</b> dari {pendingRevision.user} ·{" "}
          {pendingRevision.time} yang belum disetujui Owner, jadi nota ini belum
          bisa diubah lagi sampai pengajuan itu diputuskan.
        </div>
      )}

      <div className="sdc">
        <div className="sdh">
          <span className="sdi">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M1 3h15v13H1zM16 8h4l3 3v5h-7" />
              <circle cx="5.5" cy="18.5" r="2.5" />
              <circle cx="18.5" cy="18.5" r="2.5" />
            </svg>
          </span>
          <span>Supplier</span>
        </div>
        <div className="font-bold">{p.supplier}</div>
        <div className="text-[13px] mt-0.5" style={{ color: "var(--mu)" }}>
          Nota supplier {p.nota} · {formatDate(p.date)}
        </div>
      </div>

      <div className="sdc">
        <div className="sdh">
          <span className="sdi">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8" />
            </svg>
          </span>
          <span>Barang Diterima</span>
          <span className="ml-auto font-semibold" style={{ color: "var(--nv)" }}>
            {qty} unit
          </span>
        </div>
        {p.items.map((i) => {
          const name = variantLabel(db, i.vid);
          const v = db.products
            .flatMap((x) => x.variants)
            .find((x) => x.id === i.vid);
          const last = lastPurchaseOf(db, i.vid, p.id);
          const delta = last ? i.cost - last.cost : 0;
          return (
            <div className="sdp" key={i.vid}>
              <div className="sdth">{initials(name)}</div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-[14px]" style={{ color: "var(--nv)" }}>
                  {name}
                </div>
                <div className="text-[12.5px]" style={{ color: "var(--mu)" }}>
                  {i.qty} × {rp(i.cost)}
                  {v?.price ? ` · jual ${rp(v.price)}` : ""}
                  {v ? ` · sisa stok ${v.stock}` : ""}
                </div>
                {last && (
                  <div className="text-[12.5px] mt-1" style={{ color: "var(--mu)" }}>
                    Harga beli lalu {rp(last.cost)}
                    {delta !== 0 && (
                      <span style={{ color: delta > 0 ? "var(--er)" : "var(--ok)" }}>
                        {" "}
                        ({delta > 0 ? "+" : "−"}
                        {rp(Math.abs(delta))})
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="text-right">
                <div className="font-bold num whitespace-nowrap" style={{ color: "var(--nv)" }}>
                  {rp(i.qty * i.cost)}
                </div>
              </div>
            </div>
          );
        })}
        <div
          className="text-[13px] mt-2 pt-2 border-t"
          style={{ borderColor: "var(--ln)" }}
        >
          <div className="flex justify-between py-1.5">
            <span style={{ color: "var(--mu)" }}>Jumlah item</span>
            <span>{p.items.length} barang</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span style={{ color: "var(--mu)" }}>Total unit</span>
            <span className="num">{qty} unit</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span style={{ color: "var(--mu)" }}>Status pembayaran</span>
            <b style={{ color: "var(--nv)" }}>{p.payStatus}</b>
          </div>
        </div>
        <div className="sdtot">
          <span>Total Pembelian</span>
          <span className="num">{rp(total)}</span>
        </div>
      </div>

      <div className="text-[13px] px-1">
        <div className="flex justify-between py-1.5">
          <span style={{ color: "var(--mu)" }}>No. Pembelian</span>
          <b style={{ color: "var(--nv)" }}>{p.id}</b>
        </div>
        <div className="flex justify-between py-1.5">
          <span style={{ color: "var(--mu)" }}>No. Nota supplier</span>
          <b style={{ color: "var(--nv)" }}>{p.nota}</b>
        </div>
        <div className="flex justify-between py-1.5">
          <span style={{ color: "var(--mu)" }}>Tanggal pembelian</span>
          <b style={{ color: "var(--nv)" }}>{formatDate(p.date)}</b>
        </div>
        <div className="flex justify-between py-1.5">
          <span style={{ color: "var(--mu)" }}>Status pembayaran</span>
          <b style={{ color: "var(--nv)" }}>{p.payStatus}</b>
        </div>
      </div>
    </Drawer>

    <PurchaseFormDrawer
      key={`purchase-edit-${editOpen ? "open" : "closed"}-${p.id}`}
      open={editOpen}
      purchase={p}
      onClose={() => setEditOpen(false)}
    />
    </>
  );
}
