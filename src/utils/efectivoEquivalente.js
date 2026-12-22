// Efectivo y efectivo equivalente por empresa, con la estructura del Excel de contabilidad:
// cada fila es una cuenta de Softland con su saldo (debe − haber) acumulado al cierre del mes.
// Las cuentas se eligen por prefijo (app_ui.json > efectivoEquivalente); los montos salen
// siempre de Softland.

// El comprobante de apertura trae el capital: si el año lo tiene, ya incluye el saldo anterior.
const PREFIJO_CAPITAL = "3-1-01";

const cuentaDe = (d) => String(d.CodigoCuenta ?? "").trim();
const saldoDe = (d) => (Number(d.TotalDebe) || 0) - (Number(d.TotalHaber) || 0);

/** Períodos (YYYY-MM) con movimientos en las empresas indicadas, del más reciente al más antiguo. */
export function periodosConDatos(datos, empresas) {
  const set = new Set();
  for (const d of datos) {
    const mes = Number(d.Mes);
    if (empresas.includes(d.Empresa) && mes >= 1 && mes <= 12) set.add(`${Number(d.Anio)}-${String(mes).padStart(2, "0")}`);
  }
  return [...set].sort().reverse();
}

/**
 * Primer año que hay que sumar para tener el saldo al cierre de `anio`: el propio año si ya
 * tiene apertura; si no, se arrastran los anteriores hasta encontrar una.
 */
function anioDesde(filas, anio) {
  const anios = [...new Set(filas.map((d) => Number(d.Anio)))].filter((a) => a <= anio).sort((a, b) => b - a);
  const conApertura = anios.find((a) =>
    filas.some((d) => Number(d.Anio) === a && Number(d.Mes) <= 1 && cuentaDe(d).startsWith(PREFIJO_CAPITAL))
  );
  return conApertura ?? anio;
}

/**
 * @param {Array} datos registros de datos_vue.json
 * @param {{empresas: {codigo: string, etiqueta: string}[], prefijos: string[]}} cfg
 * @param {string} periodo YYYY-MM
 */
export function calcularEfectivoEquivalente(datos, cfg, periodo) {
  const anio = Number(periodo.slice(0, 4));
  const mes = Number(periodo.slice(5, 7));
  const bloques = cfg.empresas.map(({ codigo, etiqueta }) => {
    const filas = datos.filter((d) => d.Empresa === codigo);
    const desde = anioDesde(filas, anio);
    const cuentas = new Map();
    for (const d of filas) {
      const a = Number(d.Anio);
      if (a < desde || a > anio || (a === anio && Number(d.Mes) > mes)) continue;
      const cuenta = cuentaDe(d);
      const grupo = cfg.prefijos.findIndex((p) => cuenta.startsWith(p));
      if (grupo === -1) continue;
      const x = cuentas.get(cuenta) || { cuenta, nombre: String(d.NombreCuenta || "").trim(), grupo, monto: 0 };
      x.monto += saldoDe(d);
      cuentas.set(cuenta, x);
    }
    const lista = [...cuentas.values()]
      .map((x) => ({ ...x, monto: Math.round(x.monto) || 0 }))
      .sort((a, b) => a.grupo - b.grupo || a.cuenta.localeCompare(b.cuenta));
    return {
      codigo,
      etiqueta,
      cuentas: lista,
      total: lista.reduce((s, x) => s + x.monto, 0),
      arrastraDesde: desde < anio ? desde : null,
    };
  });
  return { bloques, total: bloques.reduce((s, b) => s + b.total, 0) };
}
