"use client";

import { formatDate } from "@/lib/date";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import type { HistoryEntry } from "@/lib/types";

/* ---------- Riwayat varian ---------- */
export function VariantHistoryDrawer({
  vid,
  onClose,
}: {
  vid: string | null;
  onClose: () => void;
}) {
  const { db } = useStore();
  const entries = db.history.filter((h) => h.vid === vid).slice().reverse();
  const label = (() => {
    for (const p of db.products) {
      const v = p.variants.find((x) => x.id === vid);
      if (v) return `${p.name} · ${v.name}`;
    }
    return vid ?? "";
  })();

  return (
    <Drawer open={Boolean(vid)} onClose={onClose} title={`Riwayat · ${label}`}>
      <div className="tw">
        <table className="t">
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Jenis</th>
              <th>Keterangan</th>
              <th>Oleh</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-6 text-center nolabel"
                  style={{ color: "var(--mu)" }}
                >
                  Belum ada riwayat
                </td>
              </tr>
            ) : (
              entries.map((h: HistoryEntry, i: number) => (
                <tr key={i}>
                  <td data-label="Tanggal">{formatDate(h.date)}</td>
                  <td data-label="Jenis">
                    <Badge tone={h.type === "Harga" ? "b-ac" : "b-ok"}>
                      {h.type}
                    </Badge>
                  </td>
                  <td data-label="Keterangan">{h.desc}</td>
                  <td data-label="Oleh" style={{ color: "var(--mu)" }}>
                    {h.user}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Drawer>
  );
}
