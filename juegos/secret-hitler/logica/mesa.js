// Secret Hitler, la mesa rectangular de la Practica (spec 116): dónde va cada asiento. Puro: sin DOM.
// Las posiciones van en % de la mesa (x de izquierda a derecha, y de arriba abajo), en el orden de la mesa:
// el 0 eres tú, abajo al centro, y de ahí hacia tu izquierda, por el lado izquierdo, arriba, el lado derecho y vuelta.

// Cuántos asientos van abajo (contigo), en cada lado y arriba, según cuántos juegan (la tabla de la spec 116)
export const REPARTO_MESA = {
  10: { abajo: 4, lado: 1, arriba: 4 },
  11: { abajo: 4, lado: 1, arriba: 5 },
  12: { abajo: 5, lado: 1, arriba: 5 },
  13: { abajo: 5, lado: 2, arriba: 4 },
  14: { abajo: 5, lado: 2, arriba: 5 }
};

const X_FILA = [17, 83];          // de dónde a dónde van las filas de arriba y abajo
const X_LADO = [7, 93];           // los lados

export function puestos(n) {
  const { abajo, lado, arriba } = REPARTO_MESA[n];
  const alta = lado > 1;                                   // con 2 por lado la mesa es un poco más alta
  const aspecto = alta ? 13 / 10 : 8 / 5;
  const [yArriba, yAbajo] = alta ? [12, 88] : [14, 86];
  const yLados = lado > 1 ? [63, 37] : [50];               // de abajo hacia arriba
  const repartir = k => k === 1 ? [50] : Array.from({ length: k }, (_, i) => X_FILA[0] + (X_FILA[1] - X_FILA[0]) * i / (k - 1));

  // Abajo: con número par se deja un hueco a tu izquierda para que quedes al centro con el mismo espacio
  const casillas = repartir(abajo % 2 ? abajo : abajo + 1);
  const centro = (casillas.length - 1) / 2;
  const izq = casillas.slice(0, centro).slice(abajo % 2 ? 0 : 1).reverse();   // de ti hacia la izquierda
  const der = casillas.slice(centro + 1).reverse();                            // del rincón derecho hacia ti
  const fila = (xs, y) => xs.map(x => ({ x, y }));
  const lugares = [
    { x: 50, y: yAbajo },
    ...fila(izq, yAbajo),
    ...yLados.map(y => ({ x: X_LADO[0], y })),
    ...fila(repartir(arriba), yArriba),
    ...[...yLados].reverse().map(y => ({ x: X_LADO[1], y })),
    ...fila(der, yAbajo)
  ];
  // El paño (la mesa dibujada) va por debajo de los asientos: se sientan en su borde
  return { aspecto, lugares, paño: { x: X_LADO[0], y: yArriba } };
}
