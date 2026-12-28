// Video de TikTok dentro de una ficha (spec 044, decisión 0008): un recorte con ▶ que, al tocarlo, se cambia por el
// reproductor. No se pide nada a TikTok antes de tocar; sin Internet o si falla, queda el recorte y el enlace.
Musa.video = (() => {
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ORIGEN = 'https://www.tiktok.com';
  let caja = null;   // la caja del video que está andando

  const enlace = (url, texto) => `<a class="video-abrir" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${texto}</a>`;

  // juego.video { id, url, imagen } o juego.buscar (texto); sin ninguno no se pinta nada
  function html(juego) {
    if (juego.video) {
      return `<section class="video-caja" data-video="${esc(juego.video.id)}" aria-label="Video de cómo se juega">
        <button class="video-tocar" style="background-image:url('juegos/${esc(juego.id)}/${esc(juego.video.imagen)}')">
          <span class="video-play" aria-hidden="true">▶</span>
          <span class="video-texto" aria-live="polite">Ver cómo se juega</span>
        </button>
        ${enlace(juego.video.url, 'Abrir en TikTok ↗')}
      </section>`;
    }
    if (!juego.buscar) return '';
    return `<section class="video-caja">${enlace(`${ORIGEN}/search?q=${encodeURIComponent(juego.buscar)}`, '🔎 Buscar ideas en TikTok ↗')}</section>`;
  }

  // Quita el reproductor y vuelve al recorte (al salir de la ficha o si TikTok avisa que no puede mostrarlo)
  function detener(aviso = '') {
    if (!caja) return;
    caja.querySelector('iframe')?.remove();
    const boton = caja.querySelector('.video-tocar');
    boton.hidden = false;
    if (aviso) boton.querySelector('.video-texto').textContent = aviso;
    caja = null;
  }

  function reproducir(nueva) {
    const boton = nueva.querySelector('.video-tocar');
    if (!navigator.onLine) {
      boton.querySelector('.video-texto').textContent = 'El video necesita Internet';
      return;
    }
    detener();
    const marco = document.createElement('iframe');
    marco.title = 'Video de TikTok';
    marco.allow = 'autoplay; fullscreen; encrypted-media';
    marco.src = `${ORIGEN}/player/v1/${nueva.dataset.video}?autoplay=1&muted=1&loop=1&rel=0&music_info=0&description=0`;
    boton.hidden = true;
    boton.after(marco);
    caja = nueva;
  }

  function activar(contenedor) {
    const nueva = contenedor.querySelector('[data-video]');
    if (nueva) nueva.querySelector('.video-tocar').onclick = () => reproducir(nueva);
  }

  // El reproductor avisa por mensaje si el video no existe o no se puede mostrar
  window.addEventListener('message', e => {
    const marco = caja?.querySelector('iframe');
    if (e.origin !== ORIGEN || !marco || e.source !== marco.contentWindow) return;
    if (/error/i.test(e.data?.type ?? '')) detener('No se pudo mostrar: ábrelo en TikTok');
  });

  return { html, activar, detener };
})();
