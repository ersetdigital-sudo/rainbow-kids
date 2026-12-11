-- MIGRASI 006 — hapus barang dari stok (riwayat transaksi tetap utuh).
-- Jalankan sekali di Supabase SQL Editor; aman diulang.
alter table public.product_variants
  add column if not exists archived boolean not null default false;
