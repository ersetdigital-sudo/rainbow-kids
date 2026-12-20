import { TODAY, addDays } from "./date";
import { uid } from "./format";
import type {
  ArStatus,
  CustomerStatus,
  DB,
  Payment,
  PaymentPosition,
  Product,
  Purchase,
  PurchaseItem,
  Sale,
  SaleItem,
  SaleRequest,
  SupplierStatus,
  Variant,
} from "./types";

/** Jumlah qty × harga jual semua barang, sebelum diskon. */
export const itemsSub = (items: Pick<SaleItem, "qty" | "price">[]) =>
  items.reduce((a, i) => a + i.qty * i.price, 0);

/**
 * Diskon rupiah yang berlaku: nominal yang diisi user, dijaga tidak minus dan
 * tidak melebihi subtotal supaya total akhir tidak pernah negatif.
 */
export const discountOf = (
  items: Pick<SaleItem, "qty" | "price">[],
  discount?: number,
) =>
  Math.min(Math.max(+(discount ?? 0) || 0, 0), itemsSub(items));

export const saleSub = (s: Sale) => itemsSub(s.items);
export const saleDiscount = (s: Sale) => discountOf(s.items, s.discount);
export const saleCost = (s: Sale) =>
  s.items.reduce((a, i) => a + i.qty * i.cost, 0);
export const saleOps = (s: Sale) =>
  (+s.ship || 0) + (+s.pack || 0) + (+s.other || 0);
/** Total tagihan = subtotal barang − diskon. */
export const saleTotal = (s: Sale) => saleSub(s) - saleDiscount(s);
export const saleProfit = (s: Sale) => saleTotal(s) - saleCost(s) - saleOps(s);

/** Laba kotor per unit (harga jual − modal), sebelum biaya operasional. */
export const itemProfit = (i: SaleItem) => i.price - i.cost;

/** Pembayaran yang sudah berlaku (bukan pengajuan yang menunggu approval). */
export const salePaid = (s: Sale) =>
  s.payments
    .filter((p) => p.status !== "Diajukan" && p.status !== "Ditolak")
    .reduce((a, p) => a + p.amt, 0);

/** Pengajuan pelunasan/pembayaran yang menunggu approval Owner. */
export const saleProposed = (s: Sale) =>
  s.payments
    .filter((p) => p.status === "Diajukan")
    .reduce((a, p) => a + p.amt, 0);

export function arStatus(s: Sale, today = TODAY): ArStatus {
  const rem = saleTotal(s) - salePaid(s);
  if (rem <= 0) return "Lunas";
  if (saleProposed(s) >= rem) return "Menunggu Pelunasan";
  // COD tidak punya jatuh tempo: sisa tagihan tetap "Belum Lunas" dan
  // tidak pernah dihitung telat / jatuh tempo.
  if (!s.due) return "Belum Lunas";
  if (s.due < today) return "Terlambat";
  if (s.due <= addDays(today, 3)) return "Jatuh tempo";
  return "Belum jatuh tempo";
}

/** Status toko; data lama tanpa status dianggap aktif. */
export const customerStatus = (customer: {
  status?: CustomerStatus;
}): CustomerStatus => customer.status ?? "Aktif";

/** Status supplier; data lama tanpa status dianggap aktif. */
export const supplierStatus = (supplier: {
  status?: SupplierStatus;
}): SupplierStatus => supplier.status ?? "Aktif";

/** Cocokkan sale ke toko lewat ID, atau nama untuk data lama. */
export function saleBelongsToCustomer(
  sale: Sale,
  customer: { id?: string; name: string },
): boolean {
  if (customer.id && sale.customerId)
    return sale.customerId === customer.id;
  return (
    sale.customer.trim().toLowerCase() ===
    customer.name.trim().toLowerCase()
  );
}

/**
 * Invoice milik toko yang masih punya sisa tagihan dan sudah lewat
 * jatuh tempo (due < TODAY). Invoice dengan pengajuan pelunasan tetap masuk.
 */
export function overdueSales(
  db: DB,
  customer: { id?: string; name: string },
): Sale[] {
  return db.sales
    .filter((s) => saleBelongsToCustomer(s, customer))
    .filter(
      (s) =>
        saleTotal(s) - salePaid(s) > 0 && Boolean(s.due) && (s.due as string) < TODAY,
    )
    .sort((a, b) => ((a.due as string) < (b.due as string) ? -1 : 1));
}

/**
 * Posisi tagihan ringkas untuk ditampilkan di approval:
 * Lunas, Belum Lunas, atau Belum Jatuh Tempo.
 */
export function paymentPosition(s: Sale, today = TODAY): PaymentPosition {
  if (saleTotal(s) - salePaid(s) <= 0) return "Lunas";
  if (s.due && s.due > today) return "Belum Jatuh Tempo";
  return "Belum Lunas";
}

/** Posisi tagihan untuk usulan invoice baru yang belum tercatat. */
export function saleRequestPosition(
  req: SaleRequest,
  today = TODAY,
): PaymentPosition {
  const total = itemsSub(req.items) - discountOf(req.items, req.discount);
  // COD tidak lagi otomatis lunas — baru lunas lewat pelunasan yang disetujui.
  const paid = +req.paid || 0;
  if (total - paid <= 0) return "Lunas";
  if (req.due && req.due > today) return "Belum Jatuh Tempo";
  return "Belum Lunas";
}

/** Varian + produk induk, flattened. */
export type FlatVariant = Variant & {
  pid: string;
  pname: string;
  cat: string;
  minPrice: number;
  maxPrice: number;
};

/** Produk beserta varian yang belum dihapus — untuk daftar & pilihan barang. */
export const activeProducts = (products: Product[]) =>
  products
    .map((p) => ({ ...p, variants: p.variants.filter((v) => !v.archived) }))
    .filter((p) => p.variants.length);

export function allV(db: DB): FlatVariant[] {
  return activeProducts(db.products).flatMap((p) =>
    p.variants.map((v) => ({
      ...v,
      pid: p.id,
      pname: p.name,
      cat: p.cat,
      minPrice: p.minPrice,
      maxPrice: p.maxPrice,
    })),
  );
}

export function findVariant(
  db: DB,
  vid: string,
): (Variant & { product: Product }) | null {
  for (const p of db.products) {
    const v = p.variants.find((x) => x.id === vid);
    if (v) return { ...v, product: p };
  }
  return null;
}

/** Nama tampil barang; varian "Default" (dari nota supplier) tidak ditulis. */
export const itemName = (product: string, variant: string) =>
  !variant.trim() || variant === "Default" ? product : `${product} · ${variant}`;

/** Perubahan qty yang tertulis di keterangan riwayat ("+10", "−2"); null bila tidak ada. */
export function qtyDelta(desc: string): number | null {
  const m = desc.match(/(?:^|\s)([+−-])(\d+)(?=\s|$)/);
  return m ? (m[1] === "+" ? 1 : -1) * Number(m[2]) : null;
}

/** Role Owner terkunci untuk akun sendiri dan Owner aktif terakhir (server juga menjaga). */
export function ownerLocked(db: Pick<DB, "users" | "user">, u: DB["users"][number]) {
  if (u.role !== "Owner") return false;
  if (db.user.trim() === `${u.name} (${u.role})`) return true;
  return u.active && db.users.filter((x) => x.role === "Owner" && x.active).length <= 1;
}

export function variantLabel(db: DB, vid: string): string {
  const v = findVariant(db, vid);
  return v ? itemName(v.product.name, v.name) : vid;
}

/** Cari barang yang sudah ada dari nama yang diketik bebas. */
export function matchVariant(products: Product[], name: string) {
  const q = name.trim().toLowerCase();
  for (const p of products)
    for (const v of p.variants)
      if (itemName(p.name, v.name).toLowerCase() === q) return v;
}

/**
 * Saat nota disetujui: barang yang belum ada didaftarkan ke produk (stok 0,
 * qty ditambahkan oleh pemanggil), yang sudah ada dipakai ulang.
 */
export function registerNewItems(products: Product[], items: PurchaseItem[]) {
  let list = products;
  const resolved: PurchaseItem[] = items.map(({ name, ...item }) => {
    if (!name) return item;
    const found = matchVariant(list, name);
    if (found) {
      list = list.map((p) => ({
        ...p,
        variants: p.variants.map((v) =>
          v.id === found.id ? { ...v, cost: item.cost, archived: false } : v,
        ),
      }));
      return { ...item, vid: found.id };
    }
    // Pengajuan lama bisa menyimpan ID kembar; ID yang sudah terpakai diganti.
    const taken = list.some((p) => p.variants.some((v) => v.id === item.vid));
    const vid = taken ? uid("v") : item.vid;
    list = [
      ...list,
      {
        id: `p-${vid}`,
        cat: "Umum",
        name: name.trim(),
        minPrice: 0,
        maxPrice: 0,
        variants: [
          { id: vid, name: "Default", stock: 0, cost: item.cost, price: 0 },
        ],
      },
    ];
    return { ...item, vid };
  });
  return { products: list, items: resolved };
}

export function purchaseTotal(p: { items: { qty: number; cost: number }[] }) {
  return p.items.reduce((a, i) => a + i.qty * i.cost, 0);
}

export function opnameDiff(line: { sys: number; phys: number | "" }) {
  if (line.phys === "") return 0;
  return line.phys - line.sys;
}

/* ---------------- Stok ---------------- */

/** Stok minus: penjualan melebihi stok sistem. */
export const isMinus = (v: { stock: number }) => v.stock < 0;

/** Perlu restock: stok minus atau menipis (di bawah ambang 15). */
export const needsRestock = (v: { stock: number }) => v.stock <= 0;

export const LOW_STOCK = 15;

/* ---------------- Harga jual ---------------- */

/**
 * Riwayat harga jual sebuah varian dari transaksi sebelumnya.
 * Dipakai sebagai acuan saat mengisi harga jual — bukan pembatas.
 */
export function salePriceHistory(db: DB, vid: string) {
  const rows = db.sales
    .flatMap((s) =>
      s.items
        .filter((i) => i.vid === vid)
        .map((i) => ({ price: i.price, date: s.date })),
    )
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!rows.length) return null;
  const values = rows.map((r) => r.price);
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    last: rows[0].price,
    count: values.length,
  };
}

/* ---------- Harga pembelian terakhir (untuk perbandingan) ---------- */
export function lastPurchaseOf(db: DB, vid: string, excludeId?: string) {
  const rows = db.purchases
    .filter((p) => p.id !== excludeId && p.items.some((i) => i.vid === vid))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const p = rows[0];
  if (!p) return null;
  const item = p.items.find((i) => i.vid === vid)!;
  return { cost: item.cost, date: p.date, nota: p.nota, id: p.id };
}

/* ---------------- Pembayaran ---------------- */

export const isApprovedPayment = (p: Payment) =>
  p.status === "Disetujui" || p.status === undefined;

export function purchaseOutstanding(p: Purchase) {
  return p.payStatus === "Lunas" ? 0 : purchaseTotal(p);
}
