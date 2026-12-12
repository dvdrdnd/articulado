/* Anuncios discretos (común a todas las webs).
   Reglas: un solo hueco por página y solo en páginas gratis de contenido; nunca en la app ni para quien paga;
   nada de anuncios automáticos, anclados ni a pantalla completa. El script de Google se carga solo cuando el
   hueco se acerca a la pantalla, así no frena la carga ni mueve el texto que se está leyendo.
   El consentimiento lo pide el mensaje RGPD certificado de Google (con botón «No consentir» en la primera capa).
   Mientras no hay anuncio (sin aprobar, sin consentimiento o sin puja) se ve el aviso propio que trae el HTML.
   Configuración en el <script>: data-cliente="ca-pub-…" data-slot="…" data-pago="clave-localStorage". */
(function () {
  var yo = document.currentScript || document.querySelector('script[data-cliente]');
  var cfg = yo ? yo.dataset : {};
  var huecos = [].slice.call(document.querySelectorAll('.anuncio'));
  function paga() {
    try {
      var claves = (cfg.pago || '').split(',');
      for (var i = 0; i < claves.length; i++) {
        if (!claves[i]) continue;
        var p = JSON.parse(localStorage.getItem(claves[i]) || '{}');
        if (p.valida && Date.now() - (p.comprobada || 0) < 14 * 86400000) return true;
      }
    } catch (e) {}
    return false;
  }
  var cargado = false;
  // Enlace «Privacidad y cookies» del pie: reabre el mensaje de Google para cambiar la elección.
  [].forEach.call(document.querySelectorAll('[data-cookies]'), function (a) {
    if (!cfg.cliente || !cfg.slot) { a.remove(); return; }
    a.addEventListener('click', function (ev) {
      ev.preventDefault(); cargar();
      window.googlefc = window.googlefc || {}; window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];
      window.googlefc.callbackQueue.push(function () { window.googlefc.showRevocationMessage(); });
    });
  });
  if (paga()) { huecos.forEach(function (h) { h.remove(); }); return; }
  if (!huecos.length || !cfg.cliente || !cfg.slot || !('IntersectionObserver' in window)) return;
  function cargar() {
    if (cargado) return; cargado = true;
    var s = document.createElement('script');
    s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + cfg.cliente;
    document.head.appendChild(s);
  }
  function montar(h) {
    cargar();
    var ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.setAttribute('data-ad-client', cfg.cliente);
    ins.setAttribute('data-ad-slot', cfg.slot);
    ins.setAttribute('data-ad-format', 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    h.querySelector('.anuncio-red').appendChild(ins);
    // Solo se considera lleno si Google dice «filled» Y el anuncio ocupa sitio de verdad
    // (con bloqueadores o antes de la aprobación llega «filled» con un marco vacío de 0 px).
    function revisar() { h.classList.toggle('lleno', ins.getAttribute('data-ad-status') === 'filled' && ins.offsetHeight >= 50); }
    new MutationObserver(revisar).observe(ins, {attributes: true, attributeFilter: ['data-ad-status', 'style']});
    if ('ResizeObserver' in window) new ResizeObserver(revisar).observe(ins);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
  }
  var io = new IntersectionObserver(function (ents) {
    ents.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); montar(en.target); } });
  }, {rootMargin: '500px 0px'});
  huecos.forEach(function (h) { io.observe(h); });
})();
