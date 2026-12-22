// Mejoras opcionales del Informe de gestión. Cada una se prende o apaga en
// app_ui.json > informeGestion.mejoras; apagadas, el informe queda como la propuesta original.
import { esGlosaSobretasa, CUENTA_CONTRIBUCIONES } from "./sobretasa.js";

const r0 = (v) => Math.round(Number(v) || 0) || 0;
const texto = (v) => String(v ?? "").trim();
const centroDe = (v) => texto(v) || "000";

/** Variación %, solo si tiene lectura: con base cero o negativa, o cambio de signo, no la tiene. */
export function variacionPct(actual, anterior) {
  if (!(anterior > 0) || actual < 0) return null;
  return ((actual - anterior) / anterior) * 100;
}
export const formatPct = (v) =>
  v === null ? "-" : `${v > 0 ? "+" : ""}${v.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/** Partidas que más movieron el resultado antes de impuestos entre dos meses. */
export function explicarResultado(actual, anterior, mesAnterior, max = 5) {
  const partidas = new Map();
  const sumar = (er, lado) => {
    for (const [seccion, signo] of [["ingresos", 1], ["costos", -1], ["gastos", -1]])
      for (const f of er[seccion].detalle) {
        const k = `${seccion}|${f.label}`;
        if (!partidas.has(k)) partidas.set(k, { label: f.label, signo, actual: 0, anterior: 0 });
        partidas.get(k)[lado] += f.total;
      }
  };
  sumar(actual, "actual");
  sumar(anterior, "anterior");
  const items = [...partidas.values()]
    .map((p) => {
      const dif = p.actual - p.anterior;
      return { label: p.label, detalle: `${dif > 0 ? "más" : "menos"} ${p.signo > 0 ? "ingresos" : "gasto"}`, impacto: p.signo * dif };
    })
    .filter((p) => p.impacto !== 0)
    .sort((a, b) => Math.abs(b.impacto) - Math.abs(a.impacto));
  const variacion = actual.antes.total - anterior.antes.total;
  const principales = items.slice(0, max);
  const resto = items.slice(max);
  return {
    variacion,
    titulo: variacion === 0 ? `El resultado no cambió respecto de ${mesAnterior}` : `Por qué ${variacion > 0 ? "subió" : "bajó"} el resultado respecto de ${mesAnterior}`,
    items: resto.length
      ? [...principales, { label: `Otras ${resto.length} partidas`, detalle: "neto", impacto: resto.reduce((s, x) => s + x.impacto, 0) }]
      : principales,
  };
}

/** Resultado financiero (cuentas que el estado de resultados del informe no incluye). */
export function resultadoFinanciero({ porEmpresa, empresas, anio, mesDesde, mesHasta, lineas }) {
  const filas = lineas.map((l) => {
    const valores = Object.fromEntries(
      empresas.map((e) => [
        e,
        r0(porEmpresa[e].reduce((s, d) => {
          const m = Number(d.Mes);
          if (Number(d.Anio) !== anio || m < mesDesde || m > mesHasta) return s;
          return l.prefijos.some((p) => texto(d.CodigoCuenta).startsWith(p)) ? s + (Number(d.SaldoNeto) || 0) : s;
        }, 0)),
      ])
    );
    return { label: l.label, valores, total: empresas.reduce((s, e) => s + valores[e], 0), tipo: "detalle" };
  });
  const valores = Object.fromEntries(empresas.map((e) => [e, filas.reduce((s, f) => s + f.valores[e], 0)]));
  return [...filas, { label: "Resultado financiero neto", valores, total: empresas.reduce((s, e) => s + valores[e], 0), tipo: "grupo" }];
}

/** Cuentas + centros de costo que forman un concepto del motor gerencial. */
export function partidasDeNodo(nodo) {
  if (nodo.subfilas?.length) return nodo.subfilas.flatMap(partidasDeNodo);
  return (nodo.cuentas || []).flatMap((c) =>
    (c.centros || []).map((cc) => ({
      cuenta: texto(c.codigo), nombre: texto(c.nombre), centro: centroDe(cc.codigo), centroNombre: texto(cc.nombre), total: r0(cc.acumulado),
    }))
  );
}

/**
 * Documentos de Softland detrás de una fila del estado de resultados, por cuenta y centro.
 * Los montos llevan el signo de la fila (gastos en positivo).
 */
export function documentosDeFila({ fila, detalle, empresas, anio, mesDesde, mesHasta, maxDocs = 40 }) {
  return fila.partidas
    .map((p) => {
      const docs = detalle
        .filter((r) => {
          const m = Number(r.Mes);
          if (!empresas.includes(r.Empresa) || Number(r.Anio) !== anio || m < mesDesde || m > mesHasta) return false;
          if (texto(r.CodigoCuenta) !== p.cuenta || centroDe(r.CodigoCentroCosto) !== p.centro) return false;
          return p.cuenta !== CUENTA_CONTRIBUCIONES || esGlosaSobretasa(r.Glosa) === (fila.key === "sobretasa");
        })
        .map((r) => ({
          fecha: r.Fecha, doc: r.Doc, empresa: r.Empresa, entidad: texto(r.Entidad) || texto(r.Glosa), monto: fila.signo * r0(r.SaldoNeto),
        }))
        .sort((a, b) => Math.abs(b.monto) - Math.abs(a.monto));
      return { ...p, total: fila.signo * p.total, docs: docs.slice(0, maxDocs), ocultos: Math.max(0, docs.length - maxDocs), sumaDocs: docs.reduce((s, d) => s + d.monto, 0) };
    })
    .filter((p) => p.total !== 0 || p.docs.length)
    .sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
}

// ── Evolución mensual: la pantalla y el PDF usan las mismas series y escala ──
export const SERIES_EVOLUCION = [
  { key: "ingresos", titulo: "Ingresos operacionales" },
  { key: "resultado", titulo: "Resultado antes de impuestos" },
  { key: "saldos", titulo: "Saldos financieros al cierre" },
];
export const millones = (v) => `${v < 0 ? "-" : ""}$${Math.abs(v / 1e6).toLocaleString("es-CL", { maximumFractionDigits: Math.abs(v) < 1e8 ? 1 : 0, useGrouping: "always" })}`;

/** Escala vertical que siempre incluye el cero: devuelve la línea base y la función valor → y. */
export function escalaBarras(valores, arriba, abajo) {
  const v = valores.filter((x) => x !== null);
  const max = Math.max(0, ...v), min = Math.min(0, ...v);
  const k = (abajo - arriba) / (max - min || 1);
  const y = (x) => arriba + (max - (x || 0)) * k;
  return { y0: y(0), y };
}
