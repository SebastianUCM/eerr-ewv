// Informe de gestión EWV: estado de resultados y posición financiera por sociedad.
// El estado de resultados usa el mismo motor y la misma configuración que el Informe EERR,
// y la posición los mismos saldos de "Efectivo y equivalente": no hay montos propios aquí.
import { calcularMatrizResumenGerencial } from "./eerrResumenGerencial.js";
import { mapearDatosAnioEerr } from "./kpiEerr.js";
import { separarSobretasaEnFilas, sobretasaPorClave } from "./sobretasa.js";
import { calcularEfectivoEquivalente } from "./efectivoEquivalente.js";
import { explicarResultado, partidasDeNodo, resultadoFinanciero } from "./informeGestionMejoras.js";

const TIPO_EERR = "financiero";
const r0 = (v) => Math.round(Number(v) || 0) || 0;
const centroDe = (d) => String(d.CodigoCentroCosto ?? "").trim() || "000";

/** Filas de datos_vue.json por empresa, con la sobretasa separada de las contribuciones. */
export function prepararDatos(datos, detalle, empresas) {
  const mapa = sobretasaPorClave(detalle);
  return Object.fromEntries(
    empresas.map((e) => [e, separarSobretasaEnFilas(datos.filter((d) => String(d.Empresa).trim() === e), mapa)])
  );
}

/** Fila { label, valores: { empresa: monto }, total } con montos enteros. */
function fila(label, valores, empresas, extra = {}) {
  const v = Object.fromEntries(empresas.map((e) => [e, r0(valores[e])]));
  return { label, valores: v, total: empresas.reduce((s, e) => s + v[e], 0), ...extra };
}
const combinar = (label, a, b, signo, empresas) =>
  fila(label, Object.fromEntries(empresas.map((e) => [e, a.valores[e] + signo * b.valores[e]])), empresas);
const conMonto = (f) => Object.values(f.valores).some((v) => v !== 0);

/**
 * Estado de resultados de un año entre dos meses. Costos y gastos van en positivo.
 * El impuesto se calcula mes a mes por sociedad (sin impuesto si el mes tiene pérdida),
 * como en el Informe EERR: así el acumulado es la suma de los meses.
 */
export function calcularEstadoResultados({ porEmpresa, empresas, anio, mesDesde, mesHasta, tasa, mapeoCuentas, comparativo, cfg }) {
  const matriz = (desde, hasta) =>
    calcularMatrizResumenGerencial(empresas, {
      anio, mesDesde: desde, mesHasta: hasta, tipoEerr: TIPO_EERR, datosPorEmpresa: porEmpresa, mapeoCuentas, config: comparativo,
    }).filas;
  const mapeadas = Object.fromEntries(
    empresas.map((e) => [e, mapearDatosAnioEerr(e, anio, TIPO_EERR, porEmpresa[e], mapeoCuentas)])
  );

  // Ingresos operacionales por propiedad (centro de costo)
  const props = new Map();
  for (const e of empresas) {
    for (const d of mapeadas[e]) {
      if (d.Categoria !== "ingreso_explotacion" || d.Mes < mesDesde || d.Mes > mesHasta) continue;
      const cc = centroDe(d);
      const nombre = cfg.propiedades[cc] || String(d.CentroCosto || cc).trim();
      if (!props.has(nombre)) props.set(nombre, { valores: {}, partidas: new Map() });
      const { valores: v, partidas } = props.get(nombre);
      v[e] = (v[e] || 0) + d.SaldoNeto;
      const cuenta = String(d.CodigoCuenta).trim();
      const x = partidas.get(`${cuenta}|${cc}`) || { cuenta, nombre: String(d.NombreCuenta || "").trim(), centro: cc, centroNombre: String(d.CentroCosto || "").trim(), total: 0 };
      x.total += d.SaldoNeto;
      partidas.set(`${cuenta}|${cc}`, x);
    }
  }
  const detalleIngresos = [...props.entries()]
    .map(([nombre, p]) => fila(nombre, p.valores, empresas, { signo: 1, partidas: [...p.partidas.values()].map((x) => ({ ...x, total: r0(x.total) })) }))
    .filter(conMonto)
    .sort((a, b) => b.total - a.total);

  const filas = matriz(mesDesde, mesHasta);
  const seccion = (key) => filas.find((f) => f.key === key);
  const negar = (v) => Object.fromEntries(empresas.map((e) => [e, -(Number(v?.[e]) || 0)]));
  const aperturaGasto = (key) =>
    (seccion(key)?.subfilas || [])
      .map((s) => fila(cfg.conceptos[s.key] || s.label, negar(s.valoresPorEmpresa), empresas, { key: s.key, signo: -1, partidas: partidasDeNodo(s) }))
      .filter(conMonto);
  const sumarDetalle = (label, detalle) =>
    fila(label, Object.fromEntries(empresas.map((e) => [e, detalle.reduce((s, f) => s + f.valores[e], 0)])), empresas, { detalle });

  const ingresos = sumarDetalle("Ingresos operacionales", detalleIngresos);
  const noOp = fila("Ingresos no operacionales", seccion("ingresos_no_operacionales")?.valoresPorEmpresa || {}, empresas);
  const costos = sumarDetalle("Costos operacionales", aperturaGasto("gastos_comunes_servicios"));
  const gastos = sumarDetalle("Gastos administrativos y ventas", aperturaGasto("gastos_adm_ventas"));
  const margen = combinar("Margen antes de administración", combinar("", ingresos, noOp, 1, empresas), costos, -1, empresas);
  const antes = combinar("Resultado antes de impuestos", margen, gastos, -1, empresas);

  // Impuesto mes a mes
  const impuestoMes = Object.fromEntries(empresas.map((e) => [e, 0]));
  const mesesSinResultado = [];
  for (let m = mesDesde; m <= mesHasta; m++) {
    const fm = mesDesde === mesHasta ? filas : matriz(m, m);
    if (!empresas.some((e) => mapeadas[e].some((d) => d.Mes === m))) mesesSinResultado.push(m);
    for (const e of empresas) {
      let res = mapeadas[e].reduce((s, d) => s + (d.Mes === m && d.Categoria === "ingreso_explotacion" ? d.SaldoNeto : 0), 0);
      for (const k of ["ingresos_no_operacionales", "gastos_comunes_servicios", "gastos_adm_ventas"])
        res += Number(fm.find((f) => f.key === k)?.valoresPorEmpresa?.[e]) || 0;
      if (res > 0) impuestoMes[e] += r0(res * tasa);
    }
  }
  const impuesto = fila("Impuesto a la renta", impuestoMes, empresas);
  const despues = combinar("Resultado después de impuestos", antes, impuesto, -1, empresas);
  return { ingresos, noOp: conMonto(noOp) ? noOp : null, costos, margen, gastos, antes, impuesto, despues, mesesSinResultado };
}

const periodoAnterior = (p) => {
  const [a, m] = p.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
};

/**
 * Posición financiera por grupo de cuentas. `modo` "acumulado": saldo al cierre;
 * "mensual": movimiento del mes (saldo al cierre menos saldo al cierre anterior).
 */
export function calcularPosicion({ datos, cfgSaldos, cfg, periodo, modo }) {
  const empresas = cfgSaldos.empresas.map((e) => e.codigo);
  const filas = new Map();
  const sumar = (p, signo) => {
    for (const b of calcularEfectivoEquivalente(datos, cfgSaldos, p).bloques) {
      for (const c of b.cuentas) {
        // El mismo código puede ser otra cuenta en la otra empresa: se separa por nombre.
        const label = cfg.cuentas[c.nombre.replace(/\s+/g, " ")] || c.nombre;
        const k = `${c.cuenta}|${label}`;
        if (!filas.has(k)) filas.set(k, { codigo: c.cuenta, label, valores: {} });
        const f = filas.get(k);
        f.valores[b.codigo] = (f.valores[b.codigo] || 0) + signo * c.monto;
      }
    }
  };
  sumar(periodo, 1);
  if (modo === "mensual") sumar(periodoAnterior(periodo), -1);

  const grupos = cfg.gruposPosicion.map((g) => {
    const detalle = [...filas.values()]
      .filter((f) => g.prefijos.some((p) => f.codigo.startsWith(p)))
      .sort((a, b) => a.codigo.localeCompare(b.codigo))
      .map((f) => fila(f.label, f.valores, empresas, { codigo: f.codigo }));
    return fila(g.label, Object.fromEntries(empresas.map((e) => [e, detalle.reduce((s, x) => s + x.valores[e], 0)])), empresas, { detalle, disponible: Boolean(g.disponible) });
  });
  const total = fila(
    "Total saldos financieros seleccionados",
    Object.fromEntries(empresas.map((e) => [e, grupos.reduce((s, g) => s + g.valores[e], 0)])),
    empresas
  );
  return { grupos, total };
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const listar = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}` : l[0]);
const plana = (f, tipo) => ({ codigo: f.codigo, label: f.label, valores: f.valores, total: f.total, tipo });
const periodoDe = (d) => `${Number(d.Anio)}-${String(Number(d.Mes)).padStart(2, "0")}`;

// El mismo tramo de meses se pide varias veces (comparación, evolución): se calcula una vez.
const memoEr = new WeakMap();
function estadoResultados(args) {
  if (!memoEr.has(args.porEmpresa)) memoEr.set(args.porEmpresa, new Map());
  const memo = memoEr.get(args.porEmpresa);
  const k = `${args.anio}|${args.mesDesde}|${args.mesHasta}|${args.tasa}`;
  if (!memo.has(k)) memo.set(k, calcularEstadoResultados(args));
  return memo.get(k);
}

/**
 * Informe completo, listo para mostrar: la pantalla y el PDF usan este mismo objeto.
 * `modoEr` y `modoPos` son "mensual" o "acumulado".
 */
export function armarInforme({ datos, porEmpresa, periodo, modoEr, modoPos, cfgSaldos, cfg, tasa, mapeoCuentas, comparativo }) {
  const empresas = cfgSaldos.empresas.map((e) => e.codigo);
  const anio = Number(periodo.slice(0, 4));
  const mes = Number(periodo.slice(5, 7));
  const nombreMes = MESES[mes - 1];
  const ultimoDia = new Date(anio, mes, 0).getDate();
  const cierre = `${ultimoDia}.${String(mes).padStart(2, "0")}.${anio}`;

  const mejoras = cfg.mejoras || {};
  const mesDesde = modoEr === "acumulado" ? 1 : mes;
  const erEntre = (a, desde, hasta) =>
    estadoResultados({ porEmpresa, empresas, anio: a, mesDesde: desde, mesHasta: hasta, tasa, mapeoCuentas, comparativo, cfg });
  const er = erEntre(anio, mesDesde, mes);
  const posicion = (p, modo) => calcularPosicion({ datos, cfgSaldos, cfg, periodo: p, modo });
  const pos = posicion(periodo, modoPos);

  // Mes anterior: solo si Softland lo tiene. El resultado acumulado no se compara (haría
  // falta el mismo tramo del año pasado).
  const previo = periodoAnterior(periodo);
  const [anioPrevio, mesPrevio] = previo.split("-").map(Number);
  const nombrePrevio = MESES[mesPrevio - 1];
  let erPrevio = null;
  if (modoEr === "mensual" && (mejoras.comparacion || mejoras.explicacion) && !er.mesesSinResultado.length) {
    const x = erEntre(anioPrevio, mesPrevio, mesPrevio);
    if (!x.mesesSinResultado.length) erPrevio = x;
  }
  const haySaldoPrevio = datos.some((d) => empresas.includes(d.Empresa) && periodoDe(d) <= previo);
  const posPrevia = mejoras.comparacion && haySaldoPrevio ? posicion(previo, modoPos) : null;

  const abrir = (f) => [
    plana(f, "grupo"),
    ...f.detalle.map((d) => ({ ...plana(d, "detalle"), ...(mejoras.desglose && d.partidas ? { key: d.key, signo: d.signo, partidas: d.partidas } : {}) })),
  ];

  // Subtotal de lo disponible (bancos e inversiones), separado de lo que deben las relacionadas
  const conSubtotal = (p, armar) => {
    const disponibles = p.grupos.filter((g) => g.disponible);
    const ultimo = p.grupos.lastIndexOf(disponibles[disponibles.length - 1]);
    return p.grupos.flatMap((g, i) => {
      const filas = armar(g);
      if (!mejoras.subtotalDisponible || i !== ultimo) return filas;
      const sub = Object.fromEntries(empresas.map((e) => [e, disponibles.reduce((s, x) => s + x.valores[e], 0)]));
      return [...filas, plana(fila("Subtotal bancos e inversiones", sub, empresas), "grupo")];
    });
  };
  const resumenPos = (p) => [...conSubtotal(p, (g) => [plana(g, "detalle")]), plana(p.total, "grupo")];
  const resumenEr = (x) => [
    plana(x.ingresos, "detalle"), ...(x.noOp ? [plana(x.noOp, "detalle")] : []), plana(x.costos, "detalle"), plana(x.margen, "grupo"),
    plana(x.gastos, "detalle"), plana(x.antes, "grupo"), plana(x.impuesto, "detalle"), plana(x.despues, "grupo"),
  ];
  const comparar = (filas, previas) =>
    mejoras.comparacion && previas
      ? { resumen: filas.map((f) => ({ ...f, anterior: previas.find((x) => x.label === f.label)?.total ?? 0 })), comparacion: nombrePrevio }
      : { resumen: filas };
  const contra = (actual, anterior) => {
    if (!mejoras.comparacion || anterior === undefined) return {};
    const dif = actual - anterior;
    return { variacion: `${dif > 0 ? "+" : ""}${dif === 0 ? "sin cambio" : formatPesos(dif)} vs. ${nombrePrevio}` };
  };
  const noOp = (tipo) => (er.noOp ? [plana(er.noOp, tipo)] : []);
  const textoEr = modoEr === "acumulado" ? `Acumulado enero a ${nombreMes}` : `Movimiento de ${nombreMes}`;
  const textoPos = modoPos === "acumulado" ? `Saldo acumulado al ${cierre}` : `Movimiento de ${nombreMes}`;

  const notas = [
    `Estado de resultados: movimientos del 1 ${modoEr === "acumulado" && mes > 1 ? "de enero " : ""}al ${ultimoDia} de ${nombreMes} de ${anio}. ` +
      (modoPos === "acumulado"
        ? `Posición financiera: saldos acumulados al ${ultimoDia} de ${nombreMes} de ${anio}.`
        : `Posición financiera: variación de los saldos durante ${nombreMes} de ${anio}.`),
  ];
  if (er.mesesSinResultado.length)
    notas.push(`Softland no tiene movimientos de resultado en ${listar(er.mesesSinResultado.map((m) => MESES[m - 1]))} de ${anio}: el estado de resultados no los incluye.`);
  if (modoPos === "mensual" && !datos.some((d) => empresas.includes(d.Empresa) && periodoDe(d) < periodo))
    notas.push("La variación de este mes incluye los saldos de apertura: Softland no tiene meses anteriores.");

  return {
    periodo,
    titulo: "Informe de gestión EWV",
    sociedades: cfg.sociedades,
    periodoTexto: `${nombreMes[0].toUpperCase()}${nombreMes.slice(1)} ${anio}`,
    columnas: empresas.map((e) => ({ key: e, label: cfg.etiquetas[e] || e })),
    kpis: [
      { label: "Ingresos operacionales", valor: er.ingresos.total, nota: `${textoEr} (CLP)`, ...contra(er.ingresos.total, erPrevio?.ingresos.total) },
      { label: "Resultado antes de impuestos", valor: er.antes.total, nota: `${textoEr} (CLP)`, ...contra(er.antes.total, erPrevio?.antes.total) },
      { label: "Saldos financieros seleccionados", valor: pos.total.total, nota: `${textoPos} (CLP)`, ...contra(pos.total.total, posPrevia?.total.total) },
    ],
    er: {
      titulo: `Estado de resultados | ${modoEr === "acumulado" ? "Acumulado del año" : "Movimiento del mes"}`,
      ...comparar(resumenEr(er), erPrevio && resumenEr(erPrevio)),
      detalle: [
        ...abrir(er.ingresos), ...noOp("grupo"), ...abrir(er.costos), plana(er.margen, "grupo"), ...abrir(er.gastos),
        plana(er.antes, "grupo"), plana(er.impuesto, "suelta"), plana(er.despues, "total"),
      ],
      pie: "Detalle por propiedad y concepto. Fuente: Softland.",
    },
    pos: {
      titulo: `Posición financiera | ${modoPos === "acumulado" ? "Saldo acumulado" : "Movimiento del mes"}`,
      ...comparar(resumenPos(pos), posPrevia && resumenPos(posPrevia)),
      detalle: [...conSubtotal(pos, abrir), plana(pos.total, "total")],
      pie: modoPos === "acumulado" ? `Fuente: Softland, saldos acumulados al ${cierre}.` : `Fuente: Softland, variación de saldos de ${nombreMes} de ${anio}.`,
    },
    notas,
    rango: { anio, mesDesde, mesHasta: mes, empresas },
    ...(mejoras.explicacion && erPrevio ? { explicacion: explicarResultado(er, erPrevio, nombrePrevio) } : {}),
    ...(mejoras.resultadoFinanciero
      ? {
          financiero: {
            titulo: `Resultado financiero | ${modoEr === "acumulado" ? "Acumulado del año" : "Movimiento del mes"}`,
            filas: resultadoFinanciero({ porEmpresa, empresas, anio, mesDesde, mesHasta: mes, lineas: cfg.resultadoFinanciero }),
            nota: "Informativo: no está sumado en el estado de resultados ni en el Informe EERR.",
          },
        }
      : {}),
    ...(mejoras.evolucion
      ? {
          evolucion: Array.from({ length: mes }, (_, i) => {
            const x = erEntre(anio, i + 1, i + 1);
            const sin = x.mesesSinResultado.length > 0;
            return {
              mes: MESES[i],
              ingresos: sin ? null : x.ingresos.total,
              resultado: sin ? null : x.antes.total,
              saldos: posicion(`${anio}-${String(i + 1).padStart(2, "0")}`, "acumulado").total.total,
            };
          }),
        }
      : {}),
  };
}

/** Movimiento y saldo mes a mes de una cuenta de la posición financiera. */
export function historiaCuenta({ datos, cfgSaldos, cfg, periodo, fila: f }) {
  const [anio, mes] = periodo.split("-").map(Number);
  let anterior = 0;
  const saldoAl = (p) =>
    calcularPosicion({ datos, cfgSaldos, cfg, periodo: p, modo: "acumulado" })
      .grupos.flatMap((g) => g.detalle).find((x) => x.codigo === f.codigo && x.label === f.label)?.total || 0;
  if (datos.some((d) => Number(d.Anio) < anio)) anterior = saldoAl(`${anio - 1}-12`);
  return Array.from({ length: mes }, (_, i) => {
    const saldo = saldoAl(`${anio}-${String(i + 1).padStart(2, "0")}`);
    const fila = { mes: MESES[i], movimiento: saldo - anterior, saldo };
    anterior = saldo;
    return fila;
  });
}

const nf = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0, useGrouping: "always" });
/** $1.234 / -$1.234 / guion si es cero. */
export const formatPesos = (v) => (v === 0 ? "-" : `${v < 0 ? "-" : ""}$${nf.format(Math.abs(v))}`);
