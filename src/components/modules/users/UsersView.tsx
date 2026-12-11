"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHead } from "@/components/ui/PageHead";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EditUserDrawer } from "./EditUserDrawer";
import { InviteUserDrawer } from "./InviteUserDrawer";
import type { AppUser, ModuleKey, Role } from "@/lib/types";
import { ownerLocked } from "@/lib/calc";

const MODULES: [ModuleKey, string][] = [
  ["dash", "Dashboard"],
  ["sales", "Penjualan"],
  ["stock", "Produk & Stok"],
  ["purch", "Pembelian"],
  ["opname", "Stok Opname"],
  ["ar", "Piutang"],
  ["report", "Laporan"],
  ["expense", "Biaya Operasional"],
  ["approval", "Approval"],
  ["users", "Pengguna"],
];

const ROLE_NOTES: [Role, string][] = [
  ["Owner", "Semua akses + menyetujui pengajuan"],
  ["Admin", "Mengelola data operasional"],
  ["Approver", "Bisa menyetujui pengajuan"],
  ["User", "Input data & mengajukan perubahan"],
];

const TONE: Record<string, string> = {
  Tidak: "b-er",
  Lihat: "b-in",
  Input: "b-in",
  Ajukan: "b-wa",
  Penuh: "b-ok",
  Setujui: "b-ac",
};

export function UsersView() {
  const { db, setUserRole, toggleUser, deleteUser, cyclePerm, toast } =
    useStore();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);
  const pending = deleteIndex === null ? null : (db.users[deleteIndex] ?? null);

  const columns: Column<AppUser>[] = [
    {
      key: "name",
      label: "Nama",
      render: (u) => (
        <span className="font-semibold inline-flex items-center">
          <span
            className="inline-grid place-items-center w-8 h-8 rounded-full mr-2 text-xs font-bold"
            style={{ background: "var(--acs)", color: "var(--ac2)" }}
          >
            {u.name
              .split(" ")
              .map((x) => x[0])
              .join("")
              .slice(0, 2)}
          </span>
          {u.name}
        </span>
      ),
    },
    { key: "email", label: "Email", render: (u) => u.email },
    {
      key: "role",
      label: "Role",
      render: (u, i) => (
        <select
          className="w-28"
          value={u.role}
          disabled={ownerLocked(db, u)}
          onChange={(e) => {
            const next = e.target.value as Role;
            setUserRole(i, next).then((res) => toast(res.msg));
          }}
        >
          {/* Owner tidak bisa diberikan dari sini; Owner toko cukup satu. */}
          {(["Owner", "Admin", "Approver", "User"] as Role[])
            .filter((r) => r !== "Owner" || u.role === "Owner")
            .map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (u, i) => (
        <button
          type="button"
          onClick={() => {
            toggleUser(i).then((res) => toast(res.msg));
          }}
          className={`bd ${u.active ? "b-ok" : "b-in"}`}
        >
          {u.active ? "Aktif" : "Nonaktif"}
        </button>
      ),
    },
    {
      key: "edit",
      label: "",
      noLabel: true,
      align: "right",
      render: (u, i) => (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="btn s"
            onClick={() => setEditIndex(i)}
          >
            Edit
          </button>
          <button
            type="button"
            className="btn s soft-danger"
            onClick={() => setDeleteIndex(i)}
          >
            Hapus
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHead
        title="Pengguna & Hak Akses"
        subtitle="Atur siapa boleh melihat, mencatat, atau menyetujui."
        actions={
          <button
            type="button"
            className="btn p"
            onClick={() => setInviteOpen(true)}
          >
            + Tambah pengguna
          </button>
        }
      />

      <div className="card p-3 mb-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
        {ROLE_NOTES.map(([role, note]) => (
          <div
            key={role}
            className="rounded-xl px-3 py-2"
            style={{ background: "#f7f9fc" }}
          >
            <div className="text-xs font-bold" style={{ color: "var(--nv)" }}>
              {role}
            </div>
            <div className="text-[11.5px]" style={{ color: "var(--mu)" }}>
              {note}
            </div>
          </div>
        ))}
      </div>

      <div className="card mb-4">
        <DataTable
          columns={columns}
          rows={db.users}
          rowKey={(u) => u.email}
          emptyText="Belum ada pengguna — tambahkan Owner dulu"
        />
      </div>

      <div className="card">
        <div className="px-5 pt-5 pb-1 font-bold">
          Matriks hak akses per role
        </div>
        <div className="px-5 pb-3 text-xs" style={{ color: "var(--mu)" }}>
          Klik label untuk mengganti level akses — langsung tersimpan untuk semua pengguna dengan role itu.
        </div>
        <div className="tw">
          <table className="t pm">
            <thead>
              <tr>
                <th>Modul</th>
                <th>Owner</th>
                <th>Admin</th>
                <th>Approver</th>
                <th>User</th>
              </tr>
            </thead>
            <tbody>
              {MODULES.map(([key, label]) => (
                <tr key={key}>
                  <td data-label="Modul" className="font-semibold">
                    {label}
                  </td>
                  {(["Owner", "Admin", "Approver", "User"] as Role[]).map((role) => {
                    const v = db.perms[role][key];
                    return (
                      <td key={role} data-label={role}>
                        <button
                          type="button"
                          className={`bd ${TONE[v] ?? "b-in"}`}
                          disabled={role === "Owner"}
                          onClick={() => {
                            cyclePerm(role, key);
                            toast(`Hak akses ${label} · ${role} diperbarui`);
                          }}
                        >
                          {v}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div
          className="px-5 py-4 text-xs flex flex-wrap gap-3 border-t"
          style={{ borderColor: "var(--ln)", color: "var(--mu)" }}
        >
          <span>
            <b>Lihat</b>: hanya membaca
          </span>
          <span>
            <b>Input</b>: mencatat data baru
          </span>
          <span>
            <b>Ajukan</b>: perubahan perlu approval
          </span>
          <span>
            <b>Penuh</b>: tambah, ubah, hapus
          </span>
          <span>
            <b>Setujui</b>: menyetujui perubahan
          </span>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setDeleteIndex(null)}
        title={`Hapus akun ${pending?.name ?? ""}?`}
        description={
          <>
            Akun login <b>{pending?.email}</b> dihapus permanen dan tidak bisa
            masuk lagi. Data toko yang sudah tercatat tidak ikut terhapus. Bila
            ini akun terakhir, aplikasi kembali menampilkan{" "}
            <b>Buat akun Owner</b> supaya pemilik baru bisa mendaftar sendiri.
          </>
        }
        confirmLabel="Hapus akun"
        danger
        onConfirm={() => {
          if (deleteIndex === null) return;
          deleteUser(deleteIndex).then((res) => toast(res.msg));
        }}
      />

      <InviteUserDrawer open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <EditUserDrawer
        key={`edit-user-${editIndex ?? "none"}`}
        user={editIndex === null ? null : (db.users[editIndex] ?? null)}
        index={editIndex ?? 0}
        onClose={() => setEditIndex(null)}
      />
    </>
  );
}
