// Visor de reglas (juegos de tipo "reglas"): una ficha con dos pestañas, "Para empezar" y "Reglamento",
// y las que el juego agregue en "pestanas" (spec 046). Con "solo_pestanas" (spec 052) se muestran solo las del juego.
// Los textos viven en juegos/<id>/reglas.json: se piden al abrir el juego y el service worker los guarda para usarlos sin Internet.
Musa.reglas = (() => {
  const guardadas = {};

  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // **así** se ve en negrita
  const texto = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const viñetas = puntos => `<ul>${(puntos || []).map(p => `<li>${texto(p)}</li>`).join('')}</ul>`;

  async function datos(juego) {
    if (!guardadas[juego.id]) {
      const respuesta = await fetch(`juegos/${juego.id}/reglas.json`);
      if (!respuesta.ok) throw new Error(respuesta.status);
      guardadas[juego.id] = await respuesta.json();
    }
    return guardadas[juego.id];
  }

  // Para empezar: todo a la vista, sin plegar
  const paraEmpezar = d => (d.empezar || []).map(s => `
    <section class="regla">
      <h3>${esc(s.t)}</h3>
      ${s.tabla ? tabla(s.tabla) : ''}
      ${viñetas(s.p)}
      ${reparto(s.reparto)}
    </section>`).join('');

  // Reglamento: secciones que se abren y se cierran
  const reglamento = d => `
    <div class="regla-herramientas">
      <button class="boton boton--texto" data-plegar="abrir">Abrir todo</button>
      <button class="boton boton--texto" data-plegar="cerrar">Cerrar todo</button>
    </div>
    ${(d.reglamento || []).map(s => `
      <details class="regla-det">
        <summary>${esc(s.t)}</summary>
        ${s.tabla ? tabla(s.tabla) : ''}
        ${viñetas(s.p)}
        ${reparto(s.reparto)}
      </details>`).join('')}`;

  // Spec 063: cuadro de reparto según cuántos juegan (o cuántos ganan, con "primera"). Tocar una fila la resalta.
  const unCuadro = r => `<table class="regla-reparto${r.columnas.length >= 4 ? ' regla-reparto--ancho' : ''}">
      <thead><tr><th scope="col">${esc(r.primera ?? '👥 Jugadores')}</th>${r.columnas.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${r.filas.map(f => `<tr><th scope="row">${texto(f[0])}</th>${f.slice(1).map(x => `<td>${texto(x)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>${r.nota ? `<p class="reparto-nota">${texto(r.nota)}</p>` : ''}`;
  // Spec 076: si los cuadros traen "etiqueta", son opciones (p. ej. según el tamaño del mazo): botones arriba y se ve uno
  const opciones = cs => `<div class="reparto-opciones">
      <div class="chips reparto-botones" role="group" aria-label="Opciones del cuadro">${cs.map((c, i) =>
        `<button type="button" class="chip${i ? '' : ' chip--activo'}" data-opcion="${i}" aria-pressed="${!i}">${esc(c.etiqueta)}</button>`).join('')}</div>
      ${cs.map((c, i) => `<div data-opcion-cuadro="${i}"${i ? ' hidden' : ''}>${unCuadro(c)}</div>`).join('')}
    </div>`;
  const reparto = r => {
    if (!r) return '';
    const cs = Array.isArray(r) ? r : [r];
    return cs.some(c => c.etiqueta) ? opciones(cs) : cs.map(unCuadro).join('');
  };

  // Pestañas propias del juego: secciones con viñetas, ejemplos con cartas dibujadas, tabla de consulta o imagen
  const carta = c => `<span class="regla-carta" style="background:${esc(c.color)}">${esc(c.n)}${(c.abajo || []).map(a =>
    `<small${a === c.marca ? ' class="regla-carta-marca"' : ''}>${esc(a)}</small>`).join('')}</span>`;
  const ejemplo = e => `<div class="regla-ejemplo">
      <span class="regla-cartas">${e.cartas.map(carta).join('<i>+</i>')}</span>
      <p><strong>${e.ok ? '🏆' : '❌'} ${esc(e.titulo)}</strong>${texto(e.texto)}</p>
    </div>`;
  const tabla = filas => `<dl class="regla-tabla" style="--filas:${Math.ceil(filas.length / 2)}">${filas.map(([a, b]) =>
    `<div><dt>${texto(a)}</dt><dd>${texto(b)}</dd></div>`).join('')}</dl>`;
  // Catálogo de cartas (spec 051): imagen (o emoji si aún no hay foto), nombre, cantidad y para qué sirve
  // Spec 060: con "cartas_reales" se ve como álbum (cuadrícula con nombre corto e insignia ×N) y cada carta abre su ficha
  let reales = false;
  const insignia = cant => { const n = /^\d+/.exec(String(cant ?? '')); return n ? `<span class="carta-cant">×${n[0]}</span>` : ''; };
  const corto = c => c.corto ?? String(c.nombre).replace(/\s*\(.*\)\s*$/, '');
  const cartas = (juego, lista, grupo) => `<ul class="regla-catalogo${reales ? ' regla-catalogo--album' : ''}">${lista.map(c => reales ? `<li class="carta-ficha"${grupo ? ` data-mazo="${esc(grupo)}"` : ''}>
      <button class="carta-img${c.img ? '' : ' carta-img--vacia'}" data-hoja data-nombre="${esc(c.nombre)}" aria-label="Ver ${esc(c.nombre)}">
        ${c.img ? `<img src="juegos/${esc(juego.id)}/${esc(c.img)}" alt="" loading="lazy" decoding="async">` : `<span aria-hidden="true">${esc(c.emoji ?? '🃏')}</span>`}
        ${insignia(c.cant)}
      </button>
      <span class="carta-corto">${esc(corto(c))}</span>
      <div class="carta-texto" hidden><h4>${esc(c.nombre)}</h4>${c.cant ? `<small>${esc(c.cant)}</small>` : ''}<p>${texto(c.texto)}</p></div>
    </li>` : `<li class="carta-ficha">
      ${c.img
        ? `<button class="carta-img" data-ampliar="juegos/${esc(juego.id)}/${esc(c.img)}" data-nombre="${esc(c.nombre)}" aria-label="Ver ${esc(c.nombre)} más grande"><img src="juegos/${esc(juego.id)}/${esc(c.img)}" alt="" loading="lazy" decoding="async"></button>`
        : `<span class="carta-img carta-img--vacia" aria-hidden="true">${esc(c.emoji ?? '🃏')}</span>`}
      <div class="carta-texto">
        <h4>${esc(c.nombre)}${c.cant ? ` <small>${esc(c.cant)}</small>` : ''}</h4>
        <p>${texto(c.texto)}</p>
      </div>
    </li>`).join('')}</ul>`;
  // Spec 052: fila de cartas pequeñas (con ✅/❌ opcional) y dibujo de la mesa en cuadrícula
  // Spec 060: con "cartas_reales", cuadrícula con cinta "Entra" / "Sale" y la cantidad del pie ("4 azules") en la insignia
  // Spec 100: un cuadrito de color sobre la foto que dice qué es ("etiqueta" y "color" en la fila; reemplaza al pie)
  const etiqueta = c => (c.etiqueta ? `<span class="fila-etiqueta" style="--fondo:${esc(c.color ?? '#3c2f86')}">${esc(c.etiqueta)}</span>` : '');
  const miniatura = (juego, c) => {
    const ruta = `juegos/${esc(juego.id)}/${esc(c.img)}`;
    if (reales) {
      const [, n, resto] = /^(\d+)\s+(.+)$/.exec(c.pie ?? '') ?? [null, null, c.pie ?? ''];
      const nombre = n ? resto.charAt(0).toUpperCase() + resto.slice(1) : resto;
      return `<figure class="fila-carta${c.marca ? ` fila-carta--${c.marca === 'si' ? 'si' : 'no'}` : ''}">
        <button class="carta-img" data-hoja data-nombre="${esc(c.pie ?? '')}" aria-label="Ver ${esc(c.pie ?? 'carta')}"><img src="${ruta}" alt="" loading="lazy" decoding="async">${etiqueta(c)}
          ${n ? `<span class="carta-cant">×${n}</span>` : ''}
          ${c.marca ? `<span class="fila-cinta">${c.marca === 'si' ? 'Entra' : 'Sale'}</span>` : ''}
        </button>
        ${nombre && !c.etiqueta ? `<figcaption>${texto(nombre)}</figcaption>` : ''}
      </figure>`;
    }
    return `<figure class="fila-carta${c.marca ? ` fila-carta--${c.marca === 'si' ? 'si' : 'no'}` : ''}">
      <button class="carta-img" data-ampliar="${ruta}" data-nombre="${esc(c.pie ?? '')}" aria-label="Ver ${esc(c.pie ?? 'carta')} más grande"><img src="${ruta}" alt="" loading="lazy" decoding="async">${etiqueta(c)}</button>
      ${c.marca ? `<span class="fila-marca" aria-hidden="true">${c.marca === 'si' ? '✅' : '❌'}</span>` : ''}
      ${c.pie && !c.etiqueta ? `<figcaption>${texto(c.pie)}</figcaption>` : ''}
    </figure>`;
  };
  const fila = (juego, lista) => `<div class="regla-fila${reales ? ' regla-fila--rejilla' : ''}">${lista.map(c => miniatura(juego, c)).join('')}</div>`;
  const mesa = (juego, m) => `<div class="regla-mesa" style="--columnas:${m.columnas};--filas:${m.filas}">${m.piezas.map(x => {
      const lugar = `grid-column:${x.c}${x.ancho ? ` / span ${x.ancho}` : ''};grid-row:${x.f}${x.ancho ? ';aspect-ratio:auto' : ''}`;
      if (x.vacio) return `<span class="mesa-hueco" style="${lugar}" aria-hidden="true"></span>`;
      const dentro = x.img
        ? `<button class="mesa-carta" style="${lugar}" data-ampliar="juegos/${esc(juego.id)}/${esc(x.img)}" data-nombre="${esc(x.pie ?? '')}"><img src="juegos/${esc(juego.id)}/${esc(x.img)}" alt="${esc(x.pie ?? '')}" loading="lazy"></button>`
        : `<span class="mesa-carta mesa-carta--tapada" style="${lugar}" aria-label="${esc(x.pie ?? '')}">${esc(x.emoji ?? '?')}</span>`;
      return dentro;
    }).join('')}</div>${m.pie ? `<p class="mesa-pie">${texto(m.pie)}</p>` : ''}`;

  // Spec 054: partes de una explicación (título pequeño + texto, cartas, mesa) y tarjetas plegables por juego adicional
  const cuerpo = (juego, s) => `
      ${s.mesa ? mesa(juego, s.mesa) : ''}
      ${s.fila ? fila(juego, s.fila) : ''}
      ${s.tabla ? tabla(s.tabla) : ''}
      ${s.p ? viñetas(s.p) : ''}
      ${reparto(s.reparto)}
      ${s.cartas ? cartas(juego, s.cartas, s.grupo) : ''}`;
  const partes = (juego, lista) => lista.map(x => `<div class="regla-parte"><h4>${esc(x.t)}</h4>${cuerpo(juego, x)}</div>`).join('');
  // Spec 056: marcas de una pieza: si es oficial o regla de la casa, y con qué se combina
  const MARCA = { oficial: '📘 Oficial', casa: '🏠 Regla de la casa' };
  const marcas = s => s.marca || s.combina ? `<span class="plegable-marcas">${s.marca ? `<span class="plegable-marca plegable-marca--${esc(s.marca)}">${MARCA[s.marca] ?? esc(s.marca)}</span>` : ''}${s.combina ? `<span class="plegable-marca">🔗 ${esc(s.combina)}</span>` : ''}</span>` : '';
  const plegable = (juego, s) => `
    <details class="regla-det regla-plegable"${s.grupo ? ` data-grupo="${esc(s.grupo)}"` : ''}>
      <summary><span class="plegable-titulo">${esc(s.t)}</span>${s.frase || s.nivel ? `<small>${s.nivel ? `<b>${esc(s.nivel)}</b> · ` : ''}${texto(s.frase ?? '')}</small>` : ''}${marcas(s)}</summary>
      <div class="plegable-cuerpo">${cuerpo(juego, s)}${partes(juego, s.partes ?? [])}</div>
    </details>`;
  // Spec 056 (ampliación): una pestaña con "submenu" muestra una lista de modos; cada modo (sección con partes)
  // se abre en su propia pantalla con "← Volver". Las secciones sin partes son los títulos de grupo de la lista.
  const parteModo = (juego, x) => `<div class="regla-parte${x.tipo ? ` regla-parte--${esc(x.tipo)}` : ''}"><h4>${esc(x.t)}</h4>${cuerpo(juego, x)}</div>`;
  const submenu = (juego, pestana) => {
    const modos = pestana.secciones.filter(s => s.partes);
    const lista = pestana.secciones.map(s => s.partes ? `
      <button class="submenu-item" data-abrir="${modos.indexOf(s)}">
        <span class="submenu-nombre">${esc(s.t)}</span>
        ${s.corta ? `<small>${texto(s.corta)}</small>` : ''}
        <span class="submenu-flecha" aria-hidden="true">›</span>
      </button>` : `<h3 class="submenu-grupo">${esc(s.t)}</h3>${s.p ? viñetas(s.p) : ''}`).join('');
    const pantallas = modos.map((s, i) => `
      <article class="regla submenu-modo" data-modo="${i}" hidden>
        <button class="boton boton--texto submenu-volver" data-volver>← Volver</button>
        <h3>${esc(s.t)}</h3>
        ${s.frase || s.nivel ? `<p class="submenu-frase">${s.nivel ? `<b>${esc(s.nivel)}</b> · ` : ''}${texto(s.frase ?? '')}</p>` : ''}
        ${marcas(s)}
        ${cuerpo(juego, s)}
        ${s.partes.map(x => parteModo(juego, x)).join('')}
        <button class="boton boton--texto submenu-volver" data-volver>← Volver a la lista</button>
      </article>`).join('');
    return `<div class="regla submenu" data-submenu>${lista}</div>${pantallas}`;
  };

  // Filtros de una pestaña: chips que muestran solo las secciones de ese grupo (y de esa clase)
  const chipsFiltro = (lista, nombre) => lista ? `<div class="chips regla-filtros" data-filtro="${nombre}">${lista.map((f, i) =>
      `<button class="chip${i ? '' : ' chip--activo'}" data-valor="${esc(f.id)}">${esc(f.nombre)}</button>`).join('')}</div>` : '';

  // Spec 053: una pestaña puede ser un módulo del juego (un minijuego), que se carga al abrirla
  const extra = (juego, pestana) => pestana.modulo ? `<div class="regla-modulo" data-modulo="${esc(pestana.modulo)}"><p class="ficha-estado">Cargando…</p></div>` : pestana.submenu ? submenu(juego, pestana) : chipsFiltro(pestana.filtros, 'grupo') + chipsFiltro(pestana.filtros2, 'clase') + pestana.secciones.map(s => s.plegable ? plegable(juego, s) : `
    <section class="regla${s.n ? ' regla--paso' : ''}"${s.grupo ? ` data-grupo="${esc(s.grupo)}"` : ''}${s.clase ? ` data-clase="${esc(s.clase)}"` : ''}>
      <h3>${s.n ? `<span class="paso-n">${esc(s.n)}</span>` : ''}${esc(s.t)}${s.ampliable ? '<button class="boton boton--texto regla-ampliar" data-pantalla>⛶ Pantalla completa</button>' : ''}</h3>
      ${s.mesa ? mesa(juego, s.mesa) : ''}
      ${s.fila ? fila(juego, s.fila) : ''}
      ${s.tabla ? tabla(s.tabla) : ''}
      ${s.p ? viñetas(s.p) : ''}
      ${s.partes ? s.partes.map(x => parteModo(juego, x)).join('') : ''}
      ${reparto(s.reparto)}
      ${s.cartas ? cartas(juego, s.cartas, s.grupo) : ''}
      ${s.ejemplos ? s.ejemplos.map(ejemplo).join('') : ''}
      ${s.imagen ? `<img class="regla-imagen" src="juegos/${esc(juego.id)}/${esc(s.imagen)}" alt="${esc(s.imagen_texto ?? '')}">` : ''}
      ${s.modulo ? `<div class="regla-modulo regla-modulo--seccion" data-modulo="${esc(s.modulo)}"></div>` : ''}
    </section>`).join('');

  async function montarModulo(caja, juego, reglas) {
    if (!caja || caja.dataset.montado) return;
    caja.dataset.montado = '1';
    const base = `juegos/${juego.id}/`;
    try {
      const modulo = await import(new URL(base + caja.dataset.modulo, document.baseURI).href);
      modulo.montar(caja, { base, reglas });   // spec 072: el módulo recibe las reglas del juego (sus cuadros)
    } catch (e) {
      caja.innerHTML = '<p class="ficha-estado">No pude abrir esta parte. Prueba de nuevo.</p>';
      delete caja.dataset.montado;
    }
  }

  async function abrir(juego, contenedor) {
    contenedor.innerHTML = '<p class="ficha-estado">Cargando reglas…</p>';
    let d;
    try {
      d = await datos(juego);
      reales = !!d.cartas_reales;
    } catch (e) {
      if (location.hash.slice(1) === juego.id) {
        contenedor.innerHTML = '<p class="ficha-estado">No pude abrir las reglas. Prueba de nuevo.</p>';
      }
      return;
    }
    // Si mientras cargaba se cambió de juego, no se pinta esta ficha encima de la otra
    if (location.hash.slice(1) !== juego.id) return;

    // Carátula como en la portada: la imagen del juego o su color con la inicial
    const inicial = juego.nombre.replace(/^[¿¡]/, '').charAt(0);
    const caratula = juego.imagen
      ? `<img src="${esc(juego.imagen)}" alt="" decoding="async">`
      : `<span class="ficha-inicial">${esc(inicial)}</span>`;
    const fondo = juego.imagen ? `background-image:url('${esc(juego.imagen)}')` : `background-color:${esc(juego.color)}`;

    contenedor.innerHTML = `
      <div class="ficha${d.cartas_reales ? ' ficha--cartas-reales' : ''}">
        <header class="ficha-cabeza">
          <div class="ficha-franja" style="${fondo}" aria-hidden="true"></div>
          <span class="ficha-caratula" style="background-color:${esc(juego.color)}" aria-hidden="true">${caratula}</span>
          <div class="ficha-titulo">
            <h1>${esc(juego.nombre)}</h1>
            <div class="ficha-meta">
              ${d.jugadores ? `<span>👥 ${esc(d.jugadores)} jugadores</span>` : ''}
              ${d.duracion ? `<span>⏱ ${esc(d.duracion)}</span>` : ''}
            </div>
            ${juego.etiquetas ?? ''}
          </div>
        </header>
        ${Musa.video.html(juego)}
        ${d.necesitas ? `<p class="ficha-necesitas"><span aria-hidden="true">🧰</span><span><b>Necesitas</b>${texto(d.necesitas)}</span></p>` : ''}
        ${d.nota ? `<p class="ficha-nota"><span aria-hidden="true">⚠️</span><span>${texto(d.nota)}</span></p>` : ''}
        ${d.solo_pestanas ? `
        <div class="chips ficha-pestanas ficha-pestanas--varias" role="tablist">
          ${d.pestanas.map((p, i) => `<button class="chip${i ? '' : ' chip--activo'}" role="tab" aria-selected="${i ? 'false' : 'true'}" data-pestana="${esc(p.id)}">${esc(p.nombre)}</button>`).join('')}
        </div>
        ${d.pestanas.map((p, i) => `<div class="ficha-vista" data-vista="${esc(p.id)}"${i ? ' hidden' : ''}>${extra(juego, p)}</div>`).join('')}` : `
        <div class="chips ficha-pestanas${d.pestanas ? ' ficha-pestanas--varias' : ''}${(d.pestanas || []).length > 2 ? ' ficha-pestanas--muchas' : ''}" role="tablist">
          <button class="chip chip--activo" role="tab" aria-selected="true" data-pestana="empezar">Para empezar</button>
          <button class="chip" role="tab" aria-selected="false" data-pestana="reglamento">Reglamento</button>
          ${(d.pestanas || []).map(p => `<button class="chip" role="tab" aria-selected="false" data-pestana="${esc(p.id)}">${esc(p.nombre)}</button>`).join('')}
        </div>
        <div class="ficha-vista" data-vista="empezar">${paraEmpezar(d)}</div>
        <div class="ficha-vista" data-vista="reglamento" hidden>${reglamento(d)}</div>
        ${(d.pestanas || []).map(p => `<div class="ficha-vista" data-vista="${esc(p.id)}" hidden>${extra(juego, p)}</div>`).join('')}`}
        <p class="ficha-pie">${esc(d.pie ?? 'Resumen no oficial, hecho en casa. Ante una duda, manda el manual de la caja.')}</p>
      </div>`;

    Musa.video.activar(contenedor);
    // Spec 082: una sección también puede traer un módulo del juego; se montan los de la vista que se ve
    const montarVista = vista => vista?.querySelectorAll('[data-modulo]').forEach(caja => montarModulo(caja, juego, d));
    montarVista(contenedor.querySelector('[data-vista]:not([hidden])'));
    const pestanas = contenedor.querySelectorAll('[data-pestana]');
    const vistas = contenedor.querySelectorAll('[data-vista]');
    pestanas.forEach(boton => {
      boton.onclick = () => {
        pestanas.forEach(b => {
          const activa = b === boton;
          b.classList.toggle('chip--activo', activa);
          b.setAttribute('aria-selected', activa ? 'true' : 'false');
        });
        vistas.forEach(v => { v.hidden = v.dataset.vista !== boton.dataset.pestana; });
        montarVista(contenedor.querySelector(`[data-vista="${boton.dataset.pestana}"]`));
        window.scrollTo(0, 0);
      };
    });

    // Filtros (spec 054): al elegir un chip se ocultan las secciones de otros grupos o clases; "todas"/"todos" muestran todo
    contenedor.querySelectorAll('[data-vista]').forEach(vista => {
      const filtrar = () => {
        const elegido = n => vista.querySelector(`[data-filtro="${n}"] .chip--activo`)?.dataset.valor;
        const g = elegido('grupo'), c = elegido('clase');
        vista.querySelectorAll('[data-grupo], [data-clase]').forEach(sec => {
          const okG = !g || g === 'todas' || !sec.dataset.grupo || sec.dataset.grupo === g;
          const okC = !c || c === 'todos' || !sec.dataset.clase || sec.dataset.clase === c;
          sec.hidden = !(okG && okC);
        });
      };
      vista.querySelectorAll('[data-filtro]').forEach(fila => {
        fila.onclick = ev => {
          const chip = ev.target.closest('[data-valor]');
          if (!chip) return;
          fila.querySelectorAll('.chip').forEach(b => b.classList.toggle('chip--activo', b === chip));
          filtrar();
        };
      });
      if (vista.querySelector('[data-filtro]')) filtrar();
    });

    // Submenú (spec 056): abrir un modo oculta la lista; "Volver" la muestra de nuevo
    contenedor.querySelectorAll('[data-submenu]').forEach(lista => {
      const vista = lista.closest('[data-vista]');
      const mostrar = i => {
        lista.hidden = i !== null;
        vista.querySelectorAll('[data-modo]').forEach(m => { m.hidden = m.dataset.modo !== String(i); });
        (i === null ? lista : vista.querySelector(`[data-modo="${i}"]`)).scrollIntoView({ block: 'start' });
      };
      lista.onclick = ev => { const b = ev.target.closest('[data-abrir]'); if (b) mostrar(b.dataset.abrir); };
      vista.querySelectorAll('[data-volver]').forEach(b => { b.onclick = () => mostrar(null); });
    });

    // Spec 076: los botones de opciones cambian el cuadro que se ve (no se guarda)
    contenedor.querySelectorAll('.reparto-opciones').forEach(caja => {
      caja.querySelector('.reparto-botones').onclick = ev => {
        const b = ev.target.closest('[data-opcion]');
        if (!b) return;
        caja.querySelectorAll('[data-opcion]').forEach(x => {
          const si = x === b;
          x.classList.toggle('chip--activo', si);
          x.setAttribute('aria-pressed', String(si));
        });
        caja.querySelectorAll('[data-opcion-cuadro]').forEach(c => { c.hidden = c.dataset.opcionCuadro !== b.dataset.opcion; });
      };
    });

    // Spec 063: tocar una fila del cuadro de reparto la resalta (no se guarda)
    contenedor.querySelectorAll('.regla-reparto tbody').forEach(cuerpo => {
      cuerpo.onclick = ev => {
        const fila = ev.target.closest('tr');
        if (!fila) return;
        const ya = fila.classList.contains('reparto-elegida');
        cuerpo.querySelectorAll('tr').forEach(f => f.classList.remove('reparto-elegida'));
        if (!ya) fila.classList.add('reparto-elegida');
      };
    });

    // Tocar una carta la agranda; tocar de nuevo (o Esc) la cierra
    const grande = document.createElement('dialog');
    grande.className = `carta-grande${d.cartas_reales ? ' carta-grande--real' : ''}`;
    grande.innerHTML = '<img alt=""><p></p>';
    grande.onclick = () => grande.close();
    contenedor.appendChild(grande);
    contenedor.querySelectorAll('[data-ampliar]').forEach(boton => {
      boton.onclick = () => {
        grande.querySelector('img').src = boton.dataset.ampliar;
        grande.querySelector('p').textContent = boton.dataset.nombre;
        grande.showModal();
      };
    });

    // Spec 060: ficha de la carta en una hoja que sube desde abajo (carta grande, cantidad, mazo y qué hace).
    // Se cierra con ✕, tocando fuera o deslizando hacia abajo.
    if (d.cartas_reales) {
      const hoja = document.createElement('dialog');
      hoja.className = 'carta-hoja';
      hoja.innerHTML = `<div class="carta-hoja-caja">
        <span class="carta-hoja-asa" aria-hidden="true"></span>
        <button class="carta-hoja-cerrar" aria-label="Cerrar">✕</button>
        <div class="carta-hoja-imagen"></div>
        <h3></h3><p class="carta-hoja-meta"></p><div class="carta-hoja-texto"></div>
      </div>`;
      contenedor.appendChild(hoja);
      const caja = hoja.querySelector('.carta-hoja-caja');
      hoja.onclick = ev => { if (ev.target === hoja || ev.target.closest('.carta-hoja-cerrar')) hoja.close(); };
      let inicio = null;
      caja.addEventListener('touchstart', ev => { inicio = ev.touches[0].clientY; }, { passive: true });
      caja.addEventListener('touchmove', ev => {
        const dy = ev.touches[0].clientY - (inicio ?? 0);
        if (inicio !== null && dy > 0 && caja.scrollTop <= 0) caja.style.transform = `translateY(${dy}px)`;
      }, { passive: true });
      caja.addEventListener('touchend', ev => {
        const dy = ev.changedTouches[0].clientY - (inicio ?? 0);
        caja.style.transform = '';
        inicio = null;
        if (dy > 90 && caja.scrollTop <= 0) hoja.close();
      });
      contenedor.querySelectorAll('[data-hoja]').forEach(boton => {
        boton.onclick = () => {
          const ficha = boton.closest('.carta-ficha');
          const fuente = boton.querySelector('img');
          const mazo = ficha?.dataset.mazo
            ? boton.closest('[data-vista]')?.querySelector(`[data-filtro] [data-valor="${ficha.dataset.mazo}"]`)?.textContent : '';
          const cant = ficha?.querySelector('.carta-texto small')?.textContent ?? '';
          hoja.querySelector('.carta-hoja-imagen').innerHTML = fuente
            ? `<img src="${fuente.getAttribute('src')}" alt="">`
            : `<span class="carta-img carta-img--vacia">${esc(boton.textContent.trim().split(/\s/)[0])}</span>`;
          hoja.querySelector('h3').textContent = boton.dataset.nombre;
          hoja.querySelector('.carta-hoja-meta').textContent = [cant && `Cantidad: ${cant}`, mazo].filter(Boolean).join(' · ');
          hoja.querySelector('.carta-hoja-texto').innerHTML = ficha?.querySelector('.carta-texto p')?.innerHTML ?? '';
          caja.scrollTop = 0;
          hoja.showModal();
        };
      });
    }

    // Spec 077: una sección "ampliable" se ve a pantalla completa (para mostrársela a la mesa). Si el navegador no deja
    // pantalla completa (iPhone), igual cubre toda la vista.
    contenedor.querySelectorAll('[data-pantalla]').forEach(boton => {
      const seccion = boton.closest('.regla');
      const salir = () => {
        seccion.classList.remove('regla--pantalla');
        boton.textContent = '⛶ Pantalla completa';
        if (document.fullscreenElement === seccion) document.exitFullscreen?.().catch(() => {});
      };
      seccion.onfullscreenchange = () => { if (document.fullscreenElement !== seccion) salir(); };
      boton.onclick = () => {
        if (seccion.classList.contains('regla--pantalla')) return salir();
        seccion.classList.add('regla--pantalla');
        boton.textContent = '✕ Cerrar';
        seccion.requestFullscreen?.().catch(() => {});
      };
    });

    contenedor.querySelectorAll('[data-plegar]').forEach(boton => {
      boton.onclick = () => {
        const abrir = boton.dataset.plegar === 'abrir';
        contenedor.querySelectorAll('.regla-det').forEach(det => { det.open = abrir; });
      };
    });
  }

  return { abrir };
})();
