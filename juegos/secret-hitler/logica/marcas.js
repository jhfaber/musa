// Marcas de la Practica (spec 114): lo que tú crees de cada jugador y cuántas veces ha gobernado.
// Lógica pura: sale del historial público de la partida, sin DOM ni azar.

export const MARCAS = ['liberal', 'dudo', 'fascista'];

// Por jugador: veces de presidente y de canciller (en comisiones votadas), en comisiones aprobadas
// y, de esas, cuántas sacaron ley fascista en el sobre. La ley del 3.er rechazo no cuenta: no hubo comisión.
export function participacion(historial, n) {
  const cuenta = Array.from({ length: n }, () => ({ presidente: 0, canciller: 0, comisiones: 0, fascistas: 0 }));
  for (const h of historial) {
    cuenta[h.presidente].presidente++;
    cuenta[h.canciller].canciller++;
    if (!h.aprobada) continue;
    for (const j of h.comision) {
      cuenta[j].comisiones++;
      if (h.ley === 'fascista') cuenta[j].fascistas++;
    }
  }
  return cuenta;
}

// Pone la marca; si era la misma, la quita
export function marcar(marcas, j, marca) {
  if (!MARCAS.includes(marca)) throw new Error(`Marca desconocida: ${marca}`);
  const nuevas = { ...marcas };
  if (nuevas[j] === marca) delete nuevas[j]; else nuevas[j] = marca;
  return nuevas;
}

// Al terminar: Hitler cuenta como fascista; "Dudo" no es acierto ni error (va con los sin decidir)
export function aciertos(marcas, roles, tu) {
  const r = { bien: 0, mal: 0, sinMarca: 0, total: 0 };
  roles.forEach((rol, j) => {
    if (j === tu) return;
    r.total++;
    const m = marcas[j];
    if (m !== 'liberal' && m !== 'fascista') { r.sinMarca++; return; }
    if ((m === 'liberal') === (rol === 'liberal')) r.bien++; else r.mal++;
  });
  return r;
}
