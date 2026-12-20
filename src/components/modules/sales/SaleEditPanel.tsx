"use client";

import { useState } from "react";
import { rp } from "@/lib/format";
import {
  saleCost,
  saleDiscount,
  saleOps,
  saleProfit,
  saleSub,
  variantLabel,
} from "@/lib/calc";
import { useStore } from "@/lib/store";
import { MoneyInput } from "@/components/ui/NumericInput";
import type { Sale } from "@/lib/types";

/**
 * Ubah harga jual per unit dan biaya operasional sebuah invoice.
 * Perubahan tidak langsung berlaku — diajukan ke Owner untuk approval.
 */
export function SaleEditPanel({
  sale,
  onClose,
}: {
  sale: Sale;
  onClose: () => void;
}) {
  const { db, requestSaleRevision, toast } = useStore();
  const [items, setItems] = useState(() => sale.items.map((i) => ({ ...i })));
  const [ship, setShip] = useState(sale.ship);
  const [pack, setPack] = useState(sale.pack);
  const [other, setOther] = useState(sale.other);
  const [discount, setDiscount] = useState(sale.discount ?? 0);
  const [discountNote, setDiscountNote] = useState(sale.discountNote ?? "");

  const next: Sale = {
    ...sale,
    items,
    ship: +ship,
    pack: +pack,
    other: +other,
    discount: +discount,
    discountNote,
  };
  const nextProfit = saleProfit(next);
  const curProfit = saleProfit(sale);

  const setPrice = (index: number, price: number) =>
    setItems((list) => list.map((it, i) => (i === index ? { ...it, price } : it)));

  const submit = () => {
    const res = requestSaleRevision(sale.id, {
      items,
      ship: +ship,
      pack: +pack,
      other: +other,
      discount: +discount,
      discountNote: discountNote.trim(),
    });
    toast(res.msg);
    if (res.ok) onClose();
  };

  return (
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
            <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z" />
          </svg>
        </span>
        <span>Ubah harga &amp; biaya</span>
      </div>

      <div className="space-y-3">
        {items.map((it, i) => (
          <div key={i}>
            <label className="f">
              {variantLabel(db, it.vid)}
              {it.note ? ` — ${it.note}` : ""}
            </label>
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-4 text-[12.5px]" style={{ color: "var(--mu)" }}>
                {it.qty} unit · modal {rp(it.cost)}
              </div>
              <div className="col-span-8">
                <MoneyInput
                  aria-label={`Harga jual ${variantLabel(db, it.vid)}`}
                  value={it.price}
                  onChange={(price) => setPrice(i, price)}
                />
              </div>
            </div>
            <div className="text-[11.5px] mt-1" style={{ color: "var(--mu)" }}>
              Laba/unit {rp(it.price - it.cost)} · sebelumnya {rp(sale.items[i].price)}
            </div>
          </div>
        ))}
      </div>

      <div className="dsec">Diskon</div>
      <div className="grid grid-cols-12 gap-2">
        <div className="col-span-12 sm:col-span-7">
          <label className="f" htmlFor="edit-discount-note">
            Keterangan diskon
          </label>
          <input
            id="edit-discount-note"
            value={discountNote}
            maxLength={120}
            placeholder="Mis. Diskon 5 persen / khusus produk tertentu"
            onChange={(e) => setDiscountNote(e.target.value)}
          />
        </div>
        <div className="col-span-12 sm:col-span-5">
          <label className="f">Nominal diskon (Rp)</label>
          <MoneyInput value={discount} onChange={setDiscount} />
        </div>
      </div>

      <div className="dsec">Biaya operasional order</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <div>
          <label className="f">Ekspedisi / ongkir</label>
          <MoneyInput value={ship} onChange={setShip} />
        </div>
        <div>
          <label className="f">Packing</label>
          <MoneyInput value={pack} onChange={setPack} />
        </div>
        <div>
          <label className="f">Biaya lain</label>
          <MoneyInput value={other} onChange={setOther} />
        </div>
      </div>

      <div className="calcbox">
        {saleDiscount(next) > 0 && (
          <>
            <div className="flex justify-between py-1 text-[13px]">
              <span>Subtotal barang</span>
              <span className="num">{rp(saleSub(next))}</span>
            </div>
            <div className="flex justify-between py-1 text-[13px]">
              <span>
                − Diskon{discountNote.trim() && ` (${discountNote.trim()})`}
              </span>
              <span className="num">{rp(saleDiscount(next))}</span>
            </div>
          </>
        )}
        <div className="flex justify-between py-1 text-[13px]">
          <span>Total penjualan</span>
          <span className="num">{rp(saleSub(next) - saleDiscount(next))}</span>
        </div>
        <div className="flex justify-between py-1 text-[13px]">
          <span>− Modal barang</span>
          <span className="num">{rp(saleCost(next))}</span>
        </div>
        <div className="flex justify-between py-1 text-[13px]">
          <span>− Biaya operasional</span>
          <span className="num">{rp(saleOps(next))}</span>
        </div>
        <hr className="my-2" />
        <div className="flex justify-between font-bold text-base">
          <span>Laba setelah perubahan</span>
          <span className="num gold">{rp(nextProfit)}</span>
        </div>
        <div className="text-xs mt-2 muted">
          Sebelumnya {rp(curProfit)} · selisih {rp(nextProfit - curProfit)}
        </div>
      </div>

      <div className="text-[11.5px] mt-2" style={{ color: "var(--wa)" }}>
        Perubahan dikirim ke Owner untuk approval — harga, biaya, dan laba baru
        berlaku setelah disetujui.
      </div>

      <div className="flex gap-2 mt-3">
        <button type="button" className="btn s" onClick={onClose}>
          Batal
        </button>
        <button type="button" className="btn s p" onClick={submit}>
          Ajukan perubahan
        </button>
      </div>
    </div>
  );
}
