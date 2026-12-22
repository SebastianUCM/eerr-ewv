<template>
  <div class="desglose">
    <!-- Posición financiera: mes a mes -->
    <table v-if="historia">
      <thead><tr><th scope="col">Mes</th><th scope="col">Movimiento</th><th scope="col">Saldo al cierre</th></tr></thead>
      <tbody>
        <tr v-for="h in historia" :key="h.mes">
          <td class="mes">{{ h.mes }}</td>
          <td :class="{ neg: h.movimiento < 0 }">{{ formatPesos(h.movimiento) }}</td>
          <td :class="{ neg: h.saldo < 0 }">{{ formatPesos(h.saldo) }}</td>
        </tr>
      </tbody>
    </table>
    <!-- Estado de resultados: cuenta y centro de costo → documentos -->
    <table v-else>
      <tbody v-for="p in partidas" :key="p.cuenta + p.centro">
        <tr class="cuenta">
          <td colspan="3">{{ p.cuenta }} {{ p.nombre }} <span>· {{ p.centro }} {{ p.centroNombre }}</span></td>
          <td :class="{ neg: p.total < 0 }">{{ formatPesos(p.total) }}</td>
        </tr>
        <tr v-for="(d, i) in p.docs" :key="i">
          <td>{{ d.fecha }}</td>
          <td>{{ d.doc || "-" }}</td>
          <td class="entidad">{{ d.entidad }}</td>
          <td :class="{ neg: d.monto < 0 }">{{ formatPesos(d.monto) }}</td>
        </tr>
        <tr v-if="p.ocultos"><td colspan="4" class="mas">Se muestran los 40 documentos de mayor monto; hay {{ p.ocultos }} más incluidos en el total.</td></tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import { formatPesos } from "../utils/informeGestion.js";
defineProps({ partidas: { type: Array, default: () => [] }, historia: { type: Array, default: null } });
</script>

<style scoped>
.desglose { max-height: 340px; overflow: auto; padding: 6px 8px 10px 20px; background: var(--panel); }
table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
th, td { padding: 3px 6px; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 400; }
th { color: var(--suave); font-weight: 700; }
th:first-child, td:first-child, td:nth-child(2):not(:last-child):not(.neg) { text-align: left; }
.mes { text-transform: capitalize; }
tr { border-bottom: 1px solid var(--linea); }
.cuenta td { padding-top: 8px; font-weight: 700; white-space: normal; }
.cuenta span { font-weight: 400; color: var(--suave); }
.entidad { text-align: left; white-space: normal; }
.mas { text-align: left; color: var(--suave); white-space: normal; }
td.neg { color: var(--neg); }
</style>
