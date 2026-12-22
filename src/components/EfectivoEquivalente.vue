<template>
  <div class="min-h-screen bg-slate-50 px-4 py-4 font-sans text-slate-800 dark:bg-slate-950 dark:text-slate-200 md:px-6">
    <header class="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 class="text-[17px] font-bold text-slate-900 dark:text-white">Efectivo y efectivo equivalente</h1>
        <span class="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200">
          Saldos al cierre de {{ etiquetaPeriodo(periodo) }}
        </span>
        <span v-if="mesEnCurso" class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          Mes en curso: saldos parciales
        </span>
      </div>
      <div class="flex items-center gap-2">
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
          Excel
        </button>
        <button
          type="button"
          class="h-8 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          @click="descargarPdf"
        >
          Descargar PDF
        </button>
      </div>
    </header>

    <div class="hoja">
      <table>
        <colgroup>
          <col class="col-empresa" />
          <col />
          <col class="col-monto" />
        </colgroup>
        <tbody v-for="b in informe.bloques" :key="b.codigo">
          <tr class="cab">
            <th scope="col">EMPRESA</th>
            <th scope="col">EFECTIVO Y EFECTIVO EQUIVALENTE</th>
            <th scope="col">MONTO CLP</th>
          </tr>
          <tr v-for="c in b.cuentas" :key="c.cuenta">
            <td>{{ b.etiqueta }}</td>
            <td>{{ c.cuenta }}&nbsp; {{ c.nombre }}</td>
            <td><span class="monto"><span>$</span><span>{{ formatMonto(c.monto) }}</span></span></td>
          </tr>
          <tr v-if="!b.cuentas.length">
            <td>{{ b.etiqueta }}</td>
            <td colspan="2">Sin saldos en Softland para este período</td>
          </tr>
          <tr class="total">
            <td></td>
            <td>TOTAL EFECTIVO Y EFECTIVO EQUIVALENTE {{ b.etiqueta }}</td>
            <td><span class="monto"><span>$</span><span>{{ formatMonto(b.total) }}</span></span></td>
          </tr>
          <tr class="espacio" aria-hidden="true"><td colspan="3"></td></tr>
        </tbody>
        <tbody>
          <tr class="total">
            <td></td>
            <td>{{ tituloTotal }}</td>
            <td><span class="monto"><span>$</span><span>{{ formatMonto(informe.total) }}</span></span></td>
          </tr>
        </tbody>
      </table>
      <p class="fuente">
        {{ nota }}
      </p>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import * as XLSX from "xlsx";
import datosRaw from "../assets/datos_vue.json";
import appUi from "../assets/config/app_ui.json";
import { calcularEfectivoEquivalente, periodosConDatos } from "../utils/efectivoEquivalente.js";
import { descargarEfectivoPdf } from "../utils/efectivoPdf.js";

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
/* La hoja reproduce el Excel de contabilidad: cabecera azul, totales grises y cuadrícula fina. */
.hoja { max-width: 1000px; margin: 0 auto; padding: 20px; overflow-x: auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; color: #000; }
table { width: 100%; min-width: 720px; border-collapse: collapse; table-layout: fixed; font-family: Calibri, Carlito, "Segoe UI", sans-serif; font-size: 14.5px; line-height: 1.3; }
.col-empresa { width: 105px; }
.col-monto { width: 220px; }
th, td { padding: 3px 7px; border: 1px solid #d9d9d9; text-align: left; font-weight: 400; }
.cab th { background: #0070c0; color: #fff; font-weight: 700; text-align: center; }
.total td { font-weight: 700; background: #c9c9c9; }
.total td:first-child { background: none; border-color: transparent #d9d9d9 transparent transparent; }
.espacio td { height: 34px; border: 0; }
.monto { display: flex; justify-content: space-between; gap: 8px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fuente { margin-top: 14px; font-size: 11.5px; color: #64748b; }
html.dark .hoja { background: #0f172a; border-color: #1e293b; color: #e2e8f0; }
html.dark th, html.dark td { border-color: #334155; }
html.dark .total td { background: #475569; color: #fff; }
html.dark .total td:first-child { background: none; border-color: transparent #334155 transparent transparent; }
html.dark .fuente { color: #94a3b8; }
</style>
