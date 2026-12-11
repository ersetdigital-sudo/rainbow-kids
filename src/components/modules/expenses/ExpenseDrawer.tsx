"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { MoneyInput } from "@/components/ui/NumericInput";
import { Drawer } from "@/components/ui/Drawer";
import { TODAY } from "@/lib/date";

const COMMON = [
  { name: "Listrik", icon: "M13 2 4 14h7l-1 8 9-12h-7z" },
  { name: "Gaji", icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" },
  { name: "Sewa", icon: "M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6" },
  { name: "Operasional", icon: "M3 8h18v12H3zM8 8V5h8v3M3 13h18" },
];
const TAG_ICON = "M3 12V3h9l9 9-9 9zM8 8h.01";
const TIP_ICON = "M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2";

function Glyph({ d }: { d: string }) {
  return (
    <svg
      width="15"
      height="15"
      className="flex-none"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/**
 * Form catat / ubah biaya operasional toko (listrik, gaji, sewa, …).
 * `index` null = biaya baru.
 */
export function ExpenseDrawer({
  index,
  onClose,
}: {
  index: number | "new" | null;
  onClose: () => void;
}) {
  const { db, addExpense, updateExpense, removeExpense, toast } = useStore();
  const existing = typeof index === "number" ? db.expenses[index] : null;
  const isNew = index === "new";

  const [date, setDate] = useState(existing?.date || TODAY);
  const [cat, setCat] = useState(existing?.cat ?? "");
  const [amt, setAmt] = useState(existing?.amt ?? 0);

  // Pilihan cepat: kategori umum ditambah yang pernah dicatat.
  const suggestions = [
    ...new Set([...COMMON.map((x) => x.name), ...db.expenses.map((e) => e.cat)]),
  ].slice(0, 8);

  const submit = () => {
    const res = isNew
      ? addExpense({ date, cat, amt })
      : updateExpense(index as number, { date, cat, amt });
    toast(res.msg);
    if (res.ok) onClose();
  };

  const remove = () => {
    const res = removeExpense(index as number);
    toast(res.msg);
    if (res.ok) onClose();
  };

  return (
    <Drawer
      open={index !== null}
      onClose={onClose}
      title={isNew ? "Catat biaya" : "Ubah biaya"}
      footer={
        <>
          {existing && (
            <button type="button" className="btn d mr-auto" onClick={remove}>
              Hapus
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button type="button" className="btn p" onClick={submit}>
            Simpan
          </button>
        </>
      }
    >
      <div
        className="rounded-3xl p-5"
        style={{ background: "linear-gradient(135deg, #04123f, #0e2160)" }}
      >
        <label className="block text-[12px] font-bold mb-2 text-white/70" htmlFor="expense-amount">
          Jumlah pengeluaran
        </label>
        <MoneyInput
          id="expense-amount"
          aria-label="Jumlah biaya"
          className="!h-16 !rounded-2xl !text-[28px] !font-extrabold num"
          value={amt}
          onChange={setAmt}
        />
        <div className="mt-3 h-1 w-14 rounded-full" style={{ background: "#fec40b" }} />
      </div>

      <div className="mt-5">
        <label className="f" htmlFor="expense-cat">Kategori biaya</label>
        <div className="flex flex-wrap gap-2 mb-2.5">
          {suggestions.map((name) => {
            const on = cat === name;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                onClick={() => setCat(name)}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-bold transition hover:-translate-y-px"
                style={{
                  background: on ? "#04123f" : "#fff",
                  color: on ? "#fec40b" : "var(--nv)",
                  border: `1px solid ${on ? "#04123f" : "var(--ln)"}`,
                }}
              >
                <Glyph d={COMMON.find((x) => x.name === name)?.icon ?? TAG_ICON} />
                {name}
              </button>
            );
          })}
        </div>
        <input
          id="expense-cat"
          aria-label="Kategori biaya"
          className="!h-12 !rounded-xl"
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          placeholder="Atau ketik sendiri, mis. Listrik toko"
        />
      </div>

      <div className="mt-4">
        <label className="f" htmlFor="expense-date">Tanggal</label>
        <input
          id="expense-date"
          type="date"
          aria-label="Tanggal biaya"
          className="!h-12 !rounded-xl"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      <div
        className="flex gap-2.5 text-[12px] mt-5 rounded-2xl p-3"
        style={{ background: "var(--acs)", color: "#7a5800" }}
      >
        <Glyph d={TIP_ICON} />
        <p>
          Catat pengeluaran di luar order (sewa, gaji, listrik, operasional).
          Ongkir dan packing sudah otomatis dihitung dari transaksi.
        </p>
      </div>
    </Drawer>
  );
}
