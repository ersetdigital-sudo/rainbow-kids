-- MIGRASI 007 — catatan per barang pada invoice penjualan (ukuran, warna, dll.)
-- Jalankan sekali di Supabase Dashboard -> SQL Editor. Aman diulang.
-- Database baru tidak perlu file ini — supabase/schema.sql sudah memuatnya.
alter table public.sale_items
  add column if not exists note text not null default '';
