// Articulado Premium: suscripción con Stripe (Link es el vendedor registrado y gestiona el IVA).
// Sin claves de licencia: para pagar hay que entrar con Google; el enlace lleva la cuenta (client_reference_id)
// y la compra se activa sola en la cuenta. Lo gratis sigue siendo útil: repaso diario y un simulacro al día.
const PRODUCTO = 'articulado-premium';
const URL_COMPRA = 'https://buy.stripe.com/9B6eVf1NQcZ7fjOd6WafS0K'; // 4,99 €/mes
const GRATIS = {nuevas: 30, simulacros: 1, test: 20}, PREMIUM = {nuevas: 100, test: 100};
const ORIGENES_PRO = ['falladas', 'blanco', 'favoritas'];
const Premium = (() => {
  const K = 'articulado-premium-v1';
  let p; try { p = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) { p = {}; }
  const guardarP = () => { try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {} };
  const conectado = () => window.Cuentas ? Cuentas.conectado() : (() => { try { return !!localStorage.getItem('cuentas-token'); } catch (e) { return false; } })();
  const correo = () => { try { return ((window.Cuentas ? Cuentas.cuenta() : JSON.parse(localStorage.getItem('cuentas-cuenta'))) || {}).email || ''; } catch (e) { return ''; } };
  // Activo solo con la cuenta iniciada; sin conexión se mantiene 14 días desde la última comprobación.
  const activo = () => conectado() && p.valida === true && Date.now() - (p.comprobada || 0) < 14 * 86400000;
  async function consultar(fresco) {
    const ok = await Cuentas.premium(PRODUCTO, fresco);
    p = {valida: ok, comprobada: Date.now()}; guardarP();
    return ok;
  }
  const enlaceCompra = () => window.Cuentas && Cuentas.enlaceCompra ? Cuentas.enlaceCompra(URL_COMPRA) : URL_COMPRA;
  const vueltaCompra = () => { try { return new URLSearchParams(location.search).get('compra') === 'ok'; } catch (e) { return false; } };
  const QUE = `Gratis tienes el repaso diario (${GRATIS.nuevas} preguntas nuevas al día), un simulacro al día y tests de hasta ${GRATIS.test} preguntas. Con Premium, por 4,99 € al mes: simulacros sin límite, tests de hasta ${PREMIUM.test} preguntas con solo las que fallaste, dejaste en blanco o guardaste, y ${PREMIUM.nuevas} nuevas al día. Cancelas cuando quieras.`;
  return {
    activo,
    nuevasDia: () => activo() ? PREMIUM.nuevas : GRATIS.nuevas,
    maxTest: () => activo() ? PREMIUM.test : GRATIS.test,
    origenLibre: o => activo() || !ORIGENES_PRO.includes(o),
    puedeSimulacro: () => activo() || (estado.simHoy?.dia !== hoy() || estado.simHoy.n < GRATIS.simulacros),
    contarSimulacro() { if (estado.simHoy?.dia !== hoy()) estado.simHoy = {dia: hoy(), n: 0}; estado.simHoy.n++; guardar(); },
    async comprobar(forzar) {
      if (!window.Cuentas || !conectado()) return;
      if (vueltaCompra()) {
        try { const u = new URL(location.href); u.searchParams.delete('compra'); history.replaceState(null, '', u); } catch (e) {}
        for (let i = 0; i < 10; i++) { try { if (await consultar(true)) return; } catch (e) {} await new Promise(r => setTimeout(r, 3000)); }
        return;
      }
      if (!forzar && p.valida !== undefined && Date.now() - (p.comprobada || 0) < 86400000) return;
      try { await consultar(); } catch (e) {}
    },
    bloque() {
      if (activo()) return `<section class="bloque" id="premium"><h2>Articulado Premium</h2><p class="nota">Activo en tu cuenta (${esc(correo())}). Simulacros y tests sin límite. Para cancelar: link.com con el correo de la compra o el enlace del recibo.</p></section>`;
      const cab = `<section class="bloque" id="premium"><h2>Articulado Premium</h2><p>${QUE}</p>`;
      if (!conectado()) return `${cab}<p class="nota">Para pagar entra antes con tu cuenta de Google: la suscripción queda en tu cuenta y funciona en todos tus dispositivos.</p>
        <button class="secundario" data-cuentas-entrar="google" id="p-entrar">Entrar con Google</button></section>`;
      return `${cab}<a class="secundario" id="comprar" href="${esc(enlaceCompra())}">Hacerme Premium · 4,99 €/mes</a>
        <p class="nota">Se activará en la cuenta ${esc(correo())}. Paga con el mismo correo si puedes.</p>
        <button class="secundario" id="yapague" style="width:auto">Ya he pagado: comprobar</button>
        <p class="nota" id="pmsg" aria-live="polite"></p></section>`;
    },
    enlazar() {
      const e = $('#p-entrar'); if (e && window.Cuentas) e.onclick = () => Cuentas.entrar('google');
      const b = $('#yapague'); if (b) b.onclick = async () => {
        $('#pmsg').textContent = 'Comprobando tu compra…';
        try { if (await consultar(true)) inicio(); else $('#pmsg').textContent = 'Todavía no vemos la compra en tu cuenta. Si acabas de pagar, espera un minuto y vuelve a probar.'; }
        catch (x) { $('#pmsg').textContent = 'Sin conexión con el servicio de cuentas. Prueba de nuevo en un momento.'; }
      };
    },
    // Aviso en lugar de la acción bloqueada, con el botón para hacerse Premium.
    aviso(que) { return `${que} es de Premium. <a href="#premium">Ver Premium</a>`; }
  };
})();
