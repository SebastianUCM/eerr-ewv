<template>
  <div>
    <div class="paneles">
      <figure v-for="s in series" :key="s.key">
        <figcaption>{{ s.titulo }} <span>millones CLP</span></figcaption>
        <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`${s.titulo} por mes; los valores están en la tabla siguiente`" @mouseleave="activo = null">
          <g v-for="b in s.barras" :key="b.i">
            <path v-if="b.d" :d="b.d" :class="['barra', { neg: b.v < 0, sel: b.i === datos.length - 1 }]" />
            <text v-if="b.d && (b.i === datos.length - 1 || b.i === activo)" :x="Math.min(b.cx, W - 22)" :y="b.v < 0 ? b.y2 + 14 : b.y1 - 6" class="valor">{{ millones(b.v) }}</text>
            <text v-if="!b.d" :x="b.cx" :y="s.y0 - 6" class="eje">s/d</text>
            <text :x="b.cx" :y="H - 4" class="eje">{{ datos[b.i].mes.slice(0, 3) }}</text>
            <rect :x="b.cx - paso / 2" y="0" :width="paso" :height="H" class="zona" @mouseenter="activo = b.i">
              <title>{{ datos[b.i].mes }}: {{ b.v === null ? "sin datos en Softland" : formatPesos(b.v) }}</title>
            </rect>
          </g>
          <line x1="0" :x2="W" :y1="s.y0" :y2="s.y0" class="base" />
        </svg>
      </figure>
    </div>
    <div class="tabla-wrap">
      <table>
        <thead>
          <tr><th scope="col">Mes</th><th v-for="s in series" :key="s.key" scope="col">{{ s.titulo }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="(d, i) in datos" :key="d.mes" :class="{ resalta: i === activo }">
            <td>{{ d.mes }}</td>
            <td v-for="s in series" :key="s.key" :class="{ neg: d[s.key] < 0 }">{{ d[s.key] === null ? "s/d" : formatPesos(d[s.key]) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import { formatPesos } from "../utils/informeGestion.js";
import { SERIES_EVOLUCION, escalaBarras, millones } from "../utils/informeGestionMejoras.js";

const props = defineProps({ datos: { type: Array, required: true } });
const W = 380, H = 190;
const activo = ref(null);
const paso = computed(() => W / props.datos.length);

/** Barra con la punta redondeada y la base recta sobre el cero. */
function barra(x, w, y0, y) {
  const r = Math.min(4, w / 2, Math.abs(y - y0));
  const s = y < y0 ? 1 : -1;
  return `M${x},${y0} V${y + s * r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + s * r} V${y0} Z`;
}
const series = computed(() =>
  SERIES_EVOLUCION.map((s) => {
    const { y0, y } = escalaBarras(props.datos.map((d) => d[s.key]), 24, H - 36);
    const w = Math.min(24, paso.value - 4);
    return {
      ...s,
      y0,
      barras: props.datos.map((d, i) => {
        const v = d[s.key];
        const cx = paso.value * (i + 0.5);
        return { i, v, cx, y1: Math.min(y0, y(v)), y2: Math.max(y0, y(v)), d: v === null || v === 0 ? "" : barra(cx - w / 2, w, y0, y(v)) };
      }),
    };
  })
);
</script>

<style scoped>
.paneles { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 24px 34px; margin-bottom: 20px; }
figcaption { font-size: 14px; font-weight: 700; margin-bottom: 4px; }
figcaption span { font-weight: 400; font-size: 12px; color: var(--suave); }
svg { display: block; width: 100%; height: auto; }
.barra { fill: var(--barra); }
.barra.sel { fill: var(--tinta); }
.barra.neg { fill: var(--neg); }
.base { stroke: var(--suave); stroke-width: 1; }
.eje { font-size: 11px; fill: var(--suave); text-anchor: middle; }
.valor { font-size: 12px; font-weight: 700; fill: var(--tinta); text-anchor: middle; }
.zona { fill: transparent; }
.tabla-wrap { overflow-x: auto; }
table { width: 100%; min-width: 520px; border-collapse: collapse; font-size: 12.5px; }
th { background: var(--cab); color: var(--cab-texto); }
th, td { padding: 4px 8px; text-align: right; font-variant-numeric: tabular-nums; }
th:first-child, td:first-child { text-align: left; text-transform: capitalize; }
tbody tr { border-bottom: 1px solid var(--linea); }
tr.resalta td { background: var(--panel); }
td.neg { color: var(--neg); }
</style>
