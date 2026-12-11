// Cek logika barang baru dari nota supplier: node scripts/check-nota.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const out = fs.mkdtempSync(path.join(os.tmpdir(), "rk-check-"));
for (const name of ["calc", "date"]) {
  const js = ts.transpileModule(fs.readFileSync(`src/lib/${name}.ts`, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  fs.writeFileSync(path.join(out, `${name}.mjs`), js.replaceAll('"./date"', '"./date.mjs"'));
}
const { registerNewItems, matchVariant, itemName, qtyDelta, ownerLocked } = await import(
  pathToFileURL(path.join(out, "calc.mjs"))
);

// Barang baru: terdaftar dengan stok 0 (qty ditambahkan saat approval).
const first = registerNewItems([], [{ vid: "v1", name: "Gamis A", qty: 10, cost: 50 }]);
assert.deepEqual(first.items, [{ vid: "v1", qty: 10, cost: 50 }]);
assert.equal(first.products[0].variants[0].stock, 0);
assert.equal(matchVariant(first.products, " gamis a ").id, "v1");

// Nota kedua dengan nama sama: tidak dobel, harga kulak diperbarui.
const again = registerNewItems(first.products, [{ vid: "v2", name: "GAMIS A", qty: 5, cost: 60 }]);
assert.equal(again.products.length, 1);
assert.deepEqual(again.items, [{ vid: "v1", qty: 5, cost: 60 }]);
assert.equal(again.products[0].variants[0].cost, 60);

// Barang yang dihapus muncul lagi saat dibeli ulang.
again.products[0].variants[0].archived = true;
const back = registerNewItems(again.products, [{ vid: "v3", name: "Gamis A", qty: 1, cost: 60 }]);
assert.equal(back.products[0].variants[0].archived, false);

// Varian tanpa nama (data lama) tidak menyisakan titik.
assert.equal(itemName("NIKE", ""), "NIKE");

// Angka masuk/keluar di riwayat; nomor invoice/nota tidak ikut terbaca.
assert.equal(qtyDelta("Hapus INV-2612-0003 +1 (dibatalkan)"), 1);
assert.equal(qtyDelta("Penjualan INV-2612-0001 −2"), -2);
assert.equal(qtyDelta("Harga modal (nota ZZ-1): Rp 1 → Rp 2"), null);

// Owner: akun sendiri & Owner terakhir terkunci, Owner lain boleh diubah.
const a = { name: "A", role: "Owner", active: true };
const bb = { name: "B", role: "Owner", active: true };
assert.equal(ownerLocked({ users: [a, bb], user: "A (Owner)" }, a), true);
assert.equal(ownerLocked({ users: [a, bb], user: "A (Owner)" }, bb), false);
assert.equal(ownerLocked({ users: [a], user: "" }, a), true);

fs.rmSync(out, { recursive: true, force: true });
console.log("check-nota: OK");
