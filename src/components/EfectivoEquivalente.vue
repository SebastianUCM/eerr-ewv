<template>
  <div class="min-h-screen bg-slate-50 px-4 py-4 font-sans text-slate-800 dark:bg-slate-950 dark:text-slate-200 md:px-6">
    <header class="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 class="text-[17px] font-bold text-slate-900 dark:text-white">Efectivo y equivalente</h1>
        <span class="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200">
          {{ etiquetaPeriodo(periodo) }}
        </span>
        <span v-if="mesEnCurso" class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          Mes en curso: saldos parciales
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <label for="efectivo-periodo" class="sr-only">Período</label>
        <select
          id="efectivo-periodo"
          v-model="periodo"
          class="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
        >
          <option v-for="p in periodos" :key="p" :value="p">{{ etiquetaPeriodo(p) }}</option>
        </select>
        <button
          type="button"
          class="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-slate-600 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-slate-700"
          @click="descargarExcel"
        >
          Excel saldos
        </button>
        <button
          type="button"
          class="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          title="Saldos al cierre por cuenta y empresa"
          @click="descargarPdf"
        >
          PDF saldos
        </button>
        <button
          type="button"
          class="h-8 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          title="Informe de gestión en PDF, con lo elegido en pantalla"
          :disabled="descargando"
          @click="descargarInforme"
        >
          Descargar informe
        </button>
      </div>
    </header>
    <p v-if="errorInforme" role="alert" class="mb-4 text-xs font-semibold text-red-700 dark:text-red-400">{{ errorInforme }}</p>

    <article v-for="h in hojas" :key="h.n" class="hoja" :aria-label="h.subtitulo">
      <header class="doc-cab">
        <img :src="logo" alt="Inversiones W Corp" :class="{ chico: h.n === 2 }" />
        <div class="doc-tit">
          <h2>{{ gestion.titulo }}</h2>
          <p>{{ gestion.sociedades }} | {{ h.subtitulo }}</p>
        </div>
        <div class="doc-per">
          <strong>INFORME PRELIMINAR</strong>
          <span>{{ gestion.periodoTexto }}{{ mesEnCurso ? " (mes en curso)" : "" }} | CLP</span>
        </div>
      </header>

      <section v-if="h.n === 1" class="kpis" aria-label="Cifras principales">
        <div v-for="k in gestion.kpis" :key="k.label">
          <p class="kpi-label">{{ k.label }}</p>
          <p class="kpi-valor" :class="{ neg: k.valor < 0 }">{{ formatPesos(k.valor) }}</p>
          <p class="kpi-nota">{{ k.nota }}</p>
          <p v-if="k.variacion" class="kpi-var">{{ k.variacion }}</p>
        </div>
      </section>

      <div class="bloques">
        <section v-for="b in bloques" :key="b.id">
          <div class="bloque-cab">
            <h3>{{ gestion[b.id].titulo }}</h3>
            <div v-if="h.n === 1" class="segmento" role="group" :aria-label="b.nombre">
              <button
                v-for="o in OPCIONES"
                :key="o.id"
                type="button"
                :class="{ activo: modos[b.id] === o.id }"
                :aria-pressed="modos[b.id] === o.id"
                :title="b.ayuda[o.id]"
                @click="modos[b.id] = o.id"
              >
                {{ o.label }}
              </button>
            </div>
          </div>
          <div class="tabla-wrap">
            <table v-if="h.n === 1" class="resumen" :class="{ comparado: gestion[b.id].comparacion }">
              <thead>
                <tr>
                  <th scope="col">Concepto</th>
                  <th scope="col">Total CLP</th>
                  <template v-if="gestion[b.id].comparacion">
                    <th scope="col" class="cap">{{ gestion[b.id].comparacion }}</th>
                    <th scope="col">Variación</th>
                    <th scope="col">%</th>
                  </template>
                </tr>
              </thead>
              <tbody>
                <tr v-for="f in gestion[b.id].resumen" :key="f.label" :class="'f-' + f.tipo">
                  <td>{{ f.label }}</td>
                  <td class="principal" :class="{ neg: f.total < 0 }">{{ formatPesos(f.total) }}</td>
                  <template v-if="gestion[b.id].comparacion">
                    <td :class="{ neg: f.anterior < 0 }">{{ formatPesos(f.anterior) }}</td>
                    <td :class="{ neg: f.total < f.anterior }">{{ formatPesos(f.total - f.anterior) }}</td>
                    <td>{{ formatPct(variacionPct(f.total, f.anterior)) }}</td>
                  </template>
                </tr>
              </tbody>
            </table>
            <table v-else class="detalle">
              <thead>
                <tr>
                  <th scope="col">Concepto / cuenta</th>
                  <th v-for="c in gestion.columnas" :key="c.key" scope="col">{{ c.label }}</th>
                  <th scope="col">Total CLP</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="(f, i) in gestion[b.id].detalle" :key="i">
                  <tr :class="'f-' + f.tipo">
                    <td>
                      <button v-if="seAbre(f)" type="button" class="abrir" :aria-expanded="abierta === clave(b, f)" @click="abierta = abierta === clave(b, f) ? '' : clave(b, f)">
                        <span class="flecha" aria-hidden="true">{{ abierta === clave(b, f) ? "▾" : "▸" }}</span>
                        <span><span v-if="f.codigo" class="codigo">{{ f.codigo }}</span>{{ f.label }}</span>
                      </button>
                      <template v-else><span v-if="f.codigo" class="codigo">{{ f.codigo }}</span>{{ f.label }}</template>
                    </td>
                    <td v-for="c in gestion.columnas" :key="c.key" :class="{ neg: f.valores[c.key] < 0 }">{{ formatPesos(f.valores[c.key]) }}</td>
                    <td :class="{ neg: f.total < 0 }">{{ formatPesos(f.total) }}</td>
                  </tr>
                  <tr v-if="seAbre(f) && abierta === clave(b, f)">
                    <td :colspan="gestion.columnas.length + 2" class="celda-desglose"><InformeDesglose v-bind="desglose(f)" /></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
          <div v-if="h.n === 1 && b.id === 'er' && gestion.explicacion" class="extra">
            <h4>{{ gestion.explicacion.titulo }}</h4>
            <ul>
              <li v-for="x in gestion.explicacion.items" :key="x.label">
                <span>{{ x.label }} <small>{{ x.detalle }}</small></span>
                <strong :class="{ neg: x.impacto < 0 }">{{ conSigno(x.impacto) }}</strong>
              </li>
              <li class="suma"><span>Efecto total en el resultado</span><strong :class="{ neg: gestion.explicacion.variacion < 0 }">{{ conSigno(gestion.explicacion.variacion) }}</strong></li>
            </ul>
          </div>
          <div v-if="h.n === 1 && b.id === 'pos' && gestion.financiero" class="extra">
            <h4>{{ gestion.financiero.titulo }}</h4>
            <ul>
              <li v-for="f in gestion.financiero.filas" :key="f.label" :class="{ suma: f.tipo === 'grupo' }">
                <span>{{ f.label }}</span><strong :class="{ neg: f.total < 0 }">{{ formatPesos(f.total) }}</strong>
              </li>
            </ul>
            <p class="fuente">{{ gestion.financiero.nota }}</p>
          </div>
          <p v-if="h.n === 2" class="fuente">{{ gestion[b.id].pie }}</p>
        </section>
      </div>
      <p v-for="n in h.n === 1 ? gestion.notas : []" :key="n" class="fuente">{{ n }}</p>
    </article>

    <article v-if="gestion.evolucion" class="hoja" aria-label="Hoja 3: Evolución mensual">
      <header class="doc-cab">
        <img :src="logo" alt="Inversiones W Corp" class="chico" />
        <div class="doc-tit">
          <h2>{{ gestion.titulo }}</h2>
          <p>{{ gestion.sociedades }} | Hoja 3: Evolución mensual</p>
        </div>
        <div class="doc-per">
          <strong>INFORME PRELIMINAR</strong>
          <span>{{ gestion.periodoTexto }}{{ mesEnCurso ? " (mes en curso)" : "" }} | CLP</span>
        </div>
      </header>
      <InformeEvolucion :datos="gestion.evolucion" />
      <p class="fuente">s/d: Softland no tiene movimientos de resultado en ese mes. Fuente: Softland.</p>
    </article>
  </div>
</template>

<script setup>
import { ref, reactive, computed } from "vue";
import * as XLSX from "xlsx";
import datosRaw from "../assets/datos_vue.json";
import detalleRaw from "../assets/detalle_movimientos.json";
import mapeoCuentas from "../assets/config/mapeo_cuentas.json";
import comparativo from "../assets/config/comparativo_gerencial.json";
import logo from "../assets/logo-inversiones-wcorp.png";
import appUi from "../assets/config/app_ui.json";
import { calcularEfectivoEquivalente, periodosConDatos } from "../utils/efectivoEquivalente.js";
import { descargarEfectivoPdf } from "../utils/efectivoPdf.js";
import { armarInforme, formatPesos, historiaCuenta, prepararDatos } from "../utils/informeGestion.js";
import { documentosDeFila, formatPct, variacionPct } from "../utils/informeGestionMejoras.js";
import InformeDesglose from "./InformeDesglose.vue";
import InformeEvolucion from "./InformeEvolucion.vue";
import { descargarInformeGestionPdf } from "../utils/informeGestionPdf.js";

const cfg = appUi.efectivoEquivalente;
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const etiquetaPeriodo = (p) => (p ? `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}` : "");

const hoy = new Date();
const periodoHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
const periodos = periodosConDatos(datosRaw, cfg.empresas.map((e) => e.codigo));
// Abre en el último mes terminado: el mes en curso todavía recibe movimientos.
const periodo = ref(periodos.find((p) => p < periodoHoy) || periodos[0] || periodoHoy);
const filtroAnio = computed(() => periodo.value.slice(0, 4));
const mesEnCurso = computed(() => periodo.value >= periodoHoy);

// Informe de gestión: cada bloque elige mes o acumulado. Parte como el informe propuesto:
// resultado del mes y saldos acumulados.
const OPCIONES = [{ id: "mensual", label: "Mensual" }, { id: "acumulado", label: "Acumulado" }];
const modos = reactive({ er: "mensual", pos: "acumulado" });
const hojas = [{ n: 1, subtitulo: "Hoja 1: Resumen" }, { n: 2, subtitulo: "Hoja 2: Detalle aperturado de la hoja 1" }];
const bloques = [
  { id: "er", nombre: "Estado de resultados: mensual o acumulado", ayuda: { mensual: "Solo el movimiento del mes", acumulado: "Desde enero hasta el mes elegido" } },
  { id: "pos", nombre: "Posición financiera: mensual o acumulado", ayuda: { mensual: "Cuánto varió cada saldo en el mes", acumulado: "Saldo al cierre del mes" } },
];
const porEmpresa = prepararDatos(datosRaw, detalleRaw, cfg.empresas.map((e) => e.codigo));
const gestion = computed(() =>
  armarInforme({
    datos: datosRaw, porEmpresa, periodo: periodo.value, modoEr: modos.er, modoPos: modos.pos,
    cfgSaldos: cfg, cfg: appUi.informeGestion, tasa: appUi.informeEerr.tasaImpuesto, mapeoCuentas, comparativo,
  })
);
// Desglose de una fila de la hoja 2: documentos (resultado) o mes a mes (posición).
const conDesglose = Boolean(appUi.informeGestion.mejoras?.desglose);
const abierta = ref("");
const clave = (b, f) => `${b.id}|${f.codigo || ""}|${f.label}`;
const seAbre = (f) => conDesglose && f.tipo === "detalle";
const desglose = (f) =>
  f.partidas
    ? { partidas: documentosDeFila({ fila: f, detalle: detalleRaw, ...gestion.value.rango }) }
    : { historia: historiaCuenta({ datos: datosRaw, cfgSaldos: cfg, cfg: appUi.informeGestion, periodo: periodo.value, fila: f }) };
const conSigno = (v) => `${v > 0 ? "+" : ""}${formatPesos(v)}`;

const descargando = ref(false);
const errorInforme = ref("");
async function descargarInforme() {
  descargando.value = true;
  errorInforme.value = "";
  try {
    await descargarInformeGestionPdf(
      { ...gestion.value, parcial: mesEnCurso.value },
      logo,
      `informe_gestion_ewv_${periodo.value}_resultado-${modos.er}_saldos-${modos.pos}.pdf`
    );
  } catch (e) {
    console.error(e);
    errorInforme.value = "No se pudo generar el informe. Recarga la página e inténtalo de nuevo.";
  } finally {
    descargando.value = false;
  }
}

// Saldos por cuenta y empresa: alimentan las descargas "Excel saldos" y "PDF saldos".
const informe = computed(() => calcularEfectivoEquivalente(datosRaw, cfg, periodo.value));
const arrastres = computed(() => informe.value.bloques.filter((b) => b.arrastraDesde).map((b) => b.etiqueta));
const nota = computed(() => {
  const base = "Fuente: Softland, saldo de cada cuenta (debe - haber) acumulado al cierre del mes.";
  if (!arrastres.value.length) return base;
  return `${base} ${filtroAnio.value} aún no tiene comprobante de apertura en ${arrastres.value.join(" y ")}: se arrastra el saldo del año anterior.`;
});
const tituloTotal = `TOTAL EFECTIVO Y EFECTIVO EQUIVALENTE ${cfg.empresas.map((e) => e.etiqueta).join(" Y ")}`;

const fmt = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0, useGrouping: "always" });
/** Formato contable del Excel: cero se muestra como guion. */
const formatMonto = (v) => (v === 0 ? "-" : fmt.format(v));

function descargarPdf() {
  descargarEfectivoPdf({
    titulo: "Efectivo y efectivo equivalente",
    subtitulo: `Saldos al cierre de ${etiquetaPeriodo(periodo.value)}${mesEnCurso.value ? " (mes en curso: saldos parciales)" : ""}`,
    nota: nota.value,
    bloques: informe.value.bloques.map((b) => ({
      filas: b.cuentas.length
        ? b.cuentas.map((c) => [b.etiqueta, `${c.cuenta}  ${c.nombre}`, formatMonto(c.monto)])
        : [[b.etiqueta, "Sin saldos en Softland para este período", ""]],
      total: [`TOTAL EFECTIVO Y EFECTIVO EQUIVALENTE ${b.etiqueta}`, formatMonto(b.total)],
    })),
    total: [tituloTotal, formatMonto(informe.value.total)],
    fileName: `efectivo_equivalente_${periodo.value}.pdf`,
  });
}

function descargarExcel() {
  const FORMATO = '_ "$"* #,##0_ ;_ "$"* \\-#,##0_ ;_ "$"* "-"_ ;_ @_ ';
  const monto = (v, f) => ({ t: "n", v, z: FORMATO, ...(f ? { f } : {}) });
  const filas = [[`Saldos al cierre de ${etiquetaPeriodo(periodo.value)} (Softland)`]];
  const celdasTotal = [];
  for (const b of informe.value.bloques) {
    filas.push(["EMPRESA", "EFECTIVO Y EFECTIVO EQUIVALENTE", "MONTO CLP"]);
    const desde = filas.length + 1;
    b.cuentas.forEach((c) => filas.push([b.etiqueta, `${c.cuenta}  ${c.nombre}`, monto(c.monto)]));
    const hasta = filas.length;
    filas.push([null, `TOTAL EFECTIVO Y EFECTIVO EQUIVALENTE ${b.etiqueta}`, monto(b.total, hasta >= desde ? `SUM(C${desde}:C${hasta})` : "")]);
    celdasTotal.push(`C${filas.length}`);
    filas.push([], []);
  }
  filas.push([null, tituloTotal, monto(informe.value.total, celdasTotal.join("+"))]);
  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws["!cols"] = [{ wch: 13 }, { wch: 77 }, { wch: 33 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Efectivo y equivalente");
  XLSX.writeFile(wb, `efectivo_equivalente_${periodo.value}.xlsx`);
}
</script>

<style scoped>
/* Hojas del informe: mismo diseño que el PDF (negro, gris y rojo para negativos). */
.hoja { --tinta: #111; --suave: #555; --panel: #f1f1f1; --linea: #d6d6d6; --neg: #a03030; --barra: #a3a3a3; --cab: #111; --cab-texto: #fff; max-width: 1320px; margin: 0 auto 20px; padding: 24px 28px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; color: var(--tinta); font-family: Arial, Helvetica, sans-serif; }
html.dark .hoja { --tinta: #e2e8f0; --suave: #94a3b8; --panel: #1e293b; --linea: #334155; --neg: #f87171; --barra: #64748b; --cab: #020617; background: #0f172a; border-color: #1e293b; }
.doc-cab { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px 20px; padding-bottom: 14px; margin-bottom: 22px; border-bottom: 1.5px solid var(--tinta); }
.doc-cab img { height: 104px; border-radius: 6px; }
.doc-cab img.chico { height: 80px; }
.doc-tit { flex: 1 1 260px; }
.doc-tit h2 { font-size: 32px; font-weight: 700; line-height: 1.15; }
.doc-tit p { margin-top: 4px; font-size: 15px; color: var(--suave); }
.doc-per { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--suave); text-align: right; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 16px; margin-bottom: 24px; }
.kpis > div { padding: 14px 18px; background: var(--panel); }
.kpi-label { font-size: 12px; font-weight: 700; text-transform: uppercase; color: var(--suave); }
.kpi-valor { font-size: 29px; font-weight: 700; line-height: 1.35; white-space: nowrap; font-variant-numeric: tabular-nums; }
.kpi-nota { font-size: 12px; color: var(--suave); }
.bloques { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px 34px; align-items: start; }
@media (min-width: 1100px) { .bloques { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.bloque-cab { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; min-height: 34px; margin-bottom: 10px; }
.bloque-cab h3 { font-size: 19px; font-weight: 700; }
.segmento { display: inline-flex; gap: 2px; padding: 2px; background: var(--panel); border: 1px solid var(--linea); border-radius: 8px; }
.segmento button { height: 28px; padding: 0 12px; border-radius: 6px; font-size: 12px; font-weight: 600; color: var(--suave); }
.segmento button.activo { background: var(--cab); color: var(--cab-texto); }
.segmento button:focus-visible { outline: 2px solid #6366f1; outline-offset: 1px; }
.tabla-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th { background: var(--cab); color: var(--cab-texto); font-weight: 700; }
th, td { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
th:first-child, td:first-child { text-align: left; white-space: normal; }
tbody tr { border-bottom: 1px solid var(--linea); }
.resumen { font-size: 16px; }
.resumen th { font-size: 14px; }
.resumen th, .resumen td { padding: 10px 16px; }
.resumen td.principal { font-weight: 700; }
.resumen.comparado { min-width: 560px; font-size: 13.5px; }
.resumen.comparado th { font-size: 12.5px; }
.resumen.comparado th, .resumen.comparado td { padding: 9px 8px; }
.cap { text-transform: capitalize; }
.kpi-var { margin-top: 2px; font-size: 12.5px; font-weight: 700; }
.extra { margin-top: 22px; }
.extra h4 { margin-bottom: 6px; font-size: 15px; font-weight: 700; }
.extra li { display: flex; justify-content: space-between; gap: 12px; padding: 5px 8px; border-bottom: 1px solid var(--linea); font-size: 13.5px; }
.extra li strong { white-space: nowrap; font-variant-numeric: tabular-nums; }
.extra small { font-size: 12px; color: var(--suave); }
.extra .suma { background: var(--panel); font-weight: 700; }
.extra strong.neg { color: var(--neg); }
.abrir { display: flex; align-items: center; gap: 6px; text-align: left; }
.abrir:hover { text-decoration: underline; }
.abrir:focus-visible { outline: 2px solid #6366f1; outline-offset: 1px; }
.flecha { width: 10px; color: var(--suave); }
.detalle td.celda-desglose { padding: 0; white-space: normal; }
.detalle { min-width: 520px; font-size: 12.5px; }
.detalle th, .detalle td { padding: 3px 8px; }
.detalle th { padding: 6px 8px; }
.f-grupo td { background: var(--panel); font-weight: 700; }
.detalle .f-grupo td, .detalle .f-suelta td, .detalle .f-total td { padding-top: 6px; padding-bottom: 6px; }
.codigo { display: block; font-size: 11px; font-weight: 700; color: var(--suave); }
td.neg, .kpi-valor.neg { color: var(--neg); }
.f-total td, .f-total td.neg { background: var(--cab); color: var(--cab-texto); font-weight: 700; }
.fuente { margin-top: 10px; font-size: 12.5px; color: var(--suave); }
</style>
