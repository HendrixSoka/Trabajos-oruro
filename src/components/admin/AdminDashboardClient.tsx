"use client";

import { useEffect, useState } from "react";
import {
  DECISION_LABELS,
  formatResumenResenas,
  MOTIVO_LABELS,
  TIPO_RESENA,
} from "@/lib/business-logic";
import { DECISIONES_RESULTADO, ESTADOS_MODERACION } from "@/lib/validators";

interface OverviewData {
  resenas: Array<{
    id: string;
    negocio_id: string;
    tipo: number;
    motivo: string | null;
    testimonio: string;
    editada: boolean;
    votos_confirmacion: number;
    votos_invalidacion: number;
    total_marcas: number;
    estado_moderacion: string;
    autor_seudonimo: string;
    creado_en: string;
  }>;
  marcas: Array<{
    id: string;
    resena_id: string;
    motivo: string | null;
    autor_seudonimo: string;
    creado_en: string;
  }>;
  apelaciones: Array<{
    id: string;
    resena_id: string;
    testimonio: string;
    estado: string;
    autor_seudonimo: string;
    creado_en: string;
  }>;
  duplicados: Array<{
    id: string;
    negocio_origen_id: string;
    negocio_destino_id: string;
    motivo: string;
    estado: string;
    autor_seudonimo: string;
    creado_en: string;
  }>;
  negocios: Array<{
    id: string;
    nombre: string;
    ciudad: string;
    telefonos_referencia: string[];
    total_recomendaciones: number;
    total_denuncias: number;
  }>;
  ofertas: Array<{
    id: string;
    puesto: string;
    sueldo_bs: string;
    estado: string;
    autor_seudonimo: string;
    expira_en: string;
  }>;
  users: Array<{
    id: string;
    seudonimo: string;
    rol: "usuario" | "admin";
    esta_bloqueado: boolean;
    eliminado: boolean;
  }>;
}

type TabKey =
  | "resenas"
  | "marcas"
  | "apelaciones"
  | "duplicados"
  | "negocios"
  | "ofertas"
  | "users";

export function AdminDashboardClient() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [tab, setTab] = useState<TabKey>("resenas");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [appealForm, setAppealForm] = useState<{
    id: string;
    decision: string;
    motivo_decision: string;
  } | null>(null);

  const [editNegocio, setEditNegocio] = useState<{
    id: string;
    nombre: string;
    ciudad: string;
  } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview");
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview")
      .then(async (res) => ({ ok: res.ok, json: await res.json() }))
      .then(({ ok, json }) => {
        if (active && ok) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateEntity = async (
    entidad: string,
    id: string,
    payload: Record<string, unknown>
  ) => {
    const res = await fetch(`/api/admin/${entidad}/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setFeedback("Cambios guardados.");
      await load();
    } else {
      const err = await res.json();
      setFeedback(err.error ?? "Error guardando cambios.");
    }
  };

  const deleteEntity = async (entidad: string, id: string) => {
    if (!confirm("¿Seguro que deseas eliminar este registro permanentemente?")) {
      return;
    }
    const res = await fetch(`/api/admin/${entidad}/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setFeedback("Registro eliminado.");
      await load();
    } else {
      const err = await res.json();
      setFeedback(err.error ?? "No se pudo eliminar.");
    }
  };

  const resolveDuplicado = async (id: string, accion: "aprobar" | "rechazar") => {
    const res = await fetch(`/api/admin/duplicados/${id}/resolver`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion }),
    });
    const json = await res.json();
    setFeedback(
      res.ok
        ? `Sugerencia ${accion === "aprobar" ? "aprobada y fusionada" : "rechazada"}.`
        : json.error ?? "Error al resolver duplicado."
    );
    await load();
  };

  const submitAppealResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealForm) return;
    const res = await fetch(
      `/api/admin/apelaciones/${appealForm.id}/resolver`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: appealForm.decision,
          motivo_decision: appealForm.motivo_decision,
          urls_evidencias_admin: [],
          visible_publicamente: true,
        }),
      }
    );
    const json = await res.json();
    setFeedback(
      res.ok
        ? "Resultado oficial emitido."
        : json.error ?? "Error resolviendo apelación."
    );
    setAppealForm(null);
    await load();
  };

  if (loading && !data) {
    return <p className="text-sm text-slate-500">Cargando panel administrativo...</p>;
  }

  if (!data) {
    return (
      <p className="text-sm text-red-600">
        No se pudieron cargar los datos de administración.
      </p>
    );
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "resenas", label: `Reseñas (${data.resenas.length})` },
    { key: "marcas", label: `Marcadas (${data.marcas.length})` },
    { key: "apelaciones", label: `Apelaciones (${data.apelaciones.length})` },
    { key: "duplicados", label: `Duplicados (${data.duplicados.length})` },
    { key: "negocios", label: `Trabajos (${data.negocios.length})` },
    { key: "ofertas", label: `Ofertas (${data.ofertas.length})` },
    { key: "users", label: `Usuarios (${data.users.length})` },
  ];

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-800">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === t.key
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "resenas" && (
        <div className="space-y-3">
          {data.resenas.map((r) => {
            const isDenuncia = r.tipo === TIPO_RESENA.DENUNCIA;
            return (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        isDenuncia
                          ? "bg-red-50 text-red-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {isDenuncia ? "Denuncia" : "Recomendación"}
                    </span>
                    {r.motivo && (
                      <span className="text-xs font-semibold text-slate-700">
                        {MOTIVO_LABELS[r.motivo] ?? r.motivo}
                      </span>
                    )}
                    {r.editada && (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        editada
                      </span>
                    )}
                    <span className="font-mono text-xs text-slate-500">
                      {r.autor_seudonimo}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>Confirmaciones: {r.votos_confirmacion}</span>
                    <span>Invalidaciones: {r.votos_invalidacion}</span>
                    <span>Marcas: {r.total_marcas}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                      {r.estado_moderacion}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-sm text-slate-700">{r.testimonio}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select
                    value={r.estado_moderacion}
                    onChange={(e) =>
                      updateEntity("resenas", r.id, {
                        estado_moderacion: e.target.value,
                      })
                    }
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    {ESTADOS_MODERACION.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => deleteEntity("resenas", r.id)}
                    className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "marcas" && (
        <div className="space-y-3">
          {data.marcas.length === 0 ? (
            <p className="text-sm text-slate-500">
              No hay reseñas marcadas actualmente.
            </p>
          ) : (
            data.marcas.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-amber-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Reseña: <code>{m.resena_id}</code> · Marcada por{" "}
                    <span className="font-mono font-semibold text-slate-700">
                      {m.autor_seudonimo}
                    </span>
                  </span>
                  <span>
                    {new Date(m.creado_en).toLocaleDateString("es-BO")}
                  </span>
                </div>
                {m.motivo && (
                  <p className="mt-2 text-sm text-slate-800">{m.motivo}</p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "apelaciones" && (
        <div className="space-y-3">
          {data.apelaciones.map((ap) => (
            <div
              key={ap.id}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  Denuncia: <code>{ap.resena_id}</code> · Por{" "}
                  <span className="font-mono font-semibold text-slate-700">
                    {ap.autor_seudonimo}
                  </span>
                </span>
                <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                  {ap.estado}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-800">{ap.testimonio}</p>
              {ap.estado !== "resuelta" && (
                <button
                  type="button"
                  onClick={() =>
                    setAppealForm({
                      id: ap.id,
                      decision: DECISIONES_RESULTADO[0],
                      motivo_decision: "",
                    })
                  }
                  className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Emitir Resultado Oficial
                </button>
              )}
            </div>
          ))}

          {appealForm && (
            <form
              onSubmit={submitAppealResolution}
              className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
            >
              <h3 className="text-sm font-bold text-slate-900">
                Resolver Apelación ({appealForm.id})
              </h3>
              <select
                value={appealForm.decision}
                onChange={(e) =>
                  setAppealForm({ ...appealForm, decision: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {DECISIONES_RESULTADO.map((d) => (
                  <option key={d} value={d}>
                    {DECISION_LABELS[d]}
                  </option>
                ))}
              </select>
              <textarea
                required
                minLength={10}
                rows={3}
                value={appealForm.motivo_decision}
                onChange={(e) =>
                  setAppealForm({
                    ...appealForm,
                    motivo_decision: e.target.value,
                  })
                }
                placeholder="Explica el motivo oficial de la resolución..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Guardar Resultado
                </button>
                <button
                  type="button"
                  onClick={() => setAppealForm(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === "duplicados" && (
        <div className="space-y-3">
          {data.duplicados.map((dup) => (
            <div
              key={dup.id}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Origen: <code>{dup.negocio_origen_id}</code> → Destino:{" "}
                  <code>{dup.negocio_destino_id}</code> · Por{" "}
                  <span className="font-mono">{dup.autor_seudonimo}</span>
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold">
                  {dup.estado}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-800">{dup.motivo}</p>
              {dup.estado === "pendiente" && (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => resolveDuplicado(dup.id, "aprobar")}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Aprobar y fusionar
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveDuplicado(dup.id, "rechazar")}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    Rechazar
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "negocios" && (
        <div className="space-y-3">
          {editNegocio && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await updateEntity("negocios", editNegocio.id, {
                  nombre: editNegocio.nombre,
                  ciudad: editNegocio.ciudad,
                });
                setEditNegocio(null);
              }}
              className="flex flex-wrap gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3"
            >
              <input
                value={editNegocio.nombre}
                onChange={(e) =>
                  setEditNegocio({ ...editNegocio, nombre: e.target.value })
                }
                className="flex-1 rounded border bg-white px-3 py-1.5 text-sm"
              />
              <input
                value={editNegocio.ciudad}
                onChange={(e) =>
                  setEditNegocio({ ...editNegocio, ciudad: e.target.value })
                }
                className="w-36 rounded border bg-white px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEditNegocio(null)}
                className="rounded border bg-white px-3 py-1.5 text-xs"
              >
                Cancelar
              </button>
            </form>
          )}
          {data.negocios.map((n) => (
            <div
              key={n.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <p className="font-semibold text-slate-900">{n.nombre}</p>
                <p className="text-xs text-slate-500">
                  {n.ciudad} • Teléfonos: {n.telefonos_referencia.join(", ") || "N/A"} •{" "}
                  {formatResumenResenas(
                    n.total_recomendaciones,
                    n.total_denuncias
                  )}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditNegocio({
                      id: n.id,
                      nombre: n.nombre,
                      ciudad: n.ciudad,
                    })
                  }
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => deleteEntity("negocios", n.id)}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs text-white"
                >
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "ofertas" && (
        <div className="space-y-3">
          {data.ofertas.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  {o.puesto} — {o.sueldo_bs} Bs
                </p>
                <p className="text-xs text-slate-500">
                  Por <span className="font-mono">{o.autor_seudonimo}</span> •
                  Estado: {o.estado} • Expira:{" "}
                  {new Date(o.expira_en).toLocaleDateString("es-BO")}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateEntity("ofertas", o.id, {
                      estado: o.estado === "activa" ? "cerrada" : "activa",
                    })
                  }
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs"
                >
                  {o.estado === "activa" ? "Cerrar" : "Reactivar"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteEntity("ofertas", o.id)}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs text-white"
                >
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "users" && (
        <div className="space-y-3">
          {data.users.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <p className="font-mono text-sm font-medium text-slate-900">
                  {u.seudonimo}
                </p>
                <p className="text-xs text-slate-500">
                  Rol: {u.rol} • Estado:{" "}
                  {u.eliminado
                    ? "Eliminado"
                    : u.esta_bloqueado
                      ? "Bloqueado"
                      : "Activo"}
                </p>
              </div>
              {!u.eliminado && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateEntity("users", u.id, {
                        esta_bloqueado: !u.esta_bloqueado,
                      })
                    }
                    className={`rounded px-3 py-1 text-xs font-medium text-white ${
                      u.esta_bloqueado ? "bg-emerald-600" : "bg-red-600"
                    }`}
                  >
                    {u.esta_bloqueado ? "Desbloquear" : "Bloquear"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateEntity("users", u.id, {
                        rol: u.rol === "admin" ? "usuario" : "admin",
                      })
                    }
                    className="rounded border border-slate-300 px-3 py-1 text-xs"
                  >
                    Cambiar rol
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
