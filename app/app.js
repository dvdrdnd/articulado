// Articulado: tests de oposiciones por ley, con repetición espaciada (FSRS) y simulacros con penalización.
const params = new URLSearchParams(location.search);
const OPOSICION = params.get('o') || 'auxiliar-administrativo-estado';
const CLAVE = 'articulado-v1';
const VACIO = '{"tarjetas":{},"examen":null,"nuevasHoy":{"dia":"","n":0},"historial":[]}';
let estado; try { estado = JSON.parse(localStorage.getItem(CLAVE) || VACIO); } catch (e) { estado = JSON.parse(VACIO); }
const normalizar = () => { estado.favoritas = estado.favoritas || {}; estado.tarjetas = estado.tarjetas || {}; estado.historial = estado.historial || []; };
normalizar();
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) {} if (window.Cuentas) Cuentas.guardado(); };
const $ = s => document.querySelector(s);
const vista = $('#vista');
let banco, opo, sesion = null;
const NUEVAS_DIA = 30, TAM_SESION = 20, LETRAS = 'abcd';
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const diasHastaExamen = () => estado.examen ? Math.ceil((new Date(estado.examen+'T00:00') - new Date(hoy()+'T00:00'))/86400000) : null;
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const barajar = a => { a = a.slice(); for (let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
const coma = (x, d=1) => x.toLocaleString('es-ES', {minimumFractionDigits:d, maximumFractionDigits:d});
const tema = p => `${p.ley}:${p.tema}`;
// Resultado de la última vez que se contestó (va dentro de la tarjeta para que la fusión entre dispositivos lo respete).
const anotar = (p, res) => { if (estado.tarjetas[p.id]) estado.tarjetas[p.id].res = res; };
const esFav = p => !!estado.favoritas[p.id];
const CORREO = 'hola@rampahq.com';
const herramientas = p => `<div class="herr"><button class="enlace" data-fav="${p.id}" aria-pressed="${esFav(p)}">${esFav(p)?'★ En favoritas':'☆ Guardar en favoritas'}</button>
  <a class="enlace" href="mailto:${CORREO}?subject=${encodeURIComponent('Articulado: revisar la pregunta '+p.id)}&body=${encodeURIComponent('Pregunta: '+p.enunciado+'\n\nQué está mal o qué duda tienes:\n')}">Avisar de un error o duda</a></div>`;
const enlazarHerr = () => document.querySelectorAll('[data-fav]').forEach(b => b.onclick = () => {
  const id = b.dataset.fav; if (estado.favoritas[id]) delete estado.favoritas[id]; else estado.favoritas[id] = Date.now(); guardar();
  const on = !!estado.favoritas[id]; b.setAttribute('aria-pressed', on); b.textContent = on ? '★ En favoritas' : '☆ Guardar en favoritas'; });
const baseLegal = p => p.fuente.articulo ? `<p class="fuente">Base legal: <a href="${p.fuente.url}" target="_blank" rel="noopener">artículo ${esc(p.fuente.articulo)} de la ${esc(p.fuente.norma)}</a></p>` : '<p class="fuente">Respuesta calculada y comprobada por código.</p>';

// Probabilidad de acertar el día del examen (o mañana si no hay fecha). Mezcla la curva de olvido de FSRS con tu historial
// en esa pregunta: justo después de repasar FSRS da 100 % incluso a lo que acabas de fallar, y eso inflaría la nota.
function pTarjeta(c) {
  if (!c || !c.s) return null;
  const dias = Math.max(1, diasHastaExamen() || 1);
  const R = FSRS.retenibilidad(c, Date.now() + dias*86400000);
  const hist = (c.repasos - c.fallos + 1) / (c.repasos + 2);
  return Math.min(R, hist);
}
function pAcierto(p) {
  const v = pTarjeta(estado.tarjetas[p.id]);
  if (v != null) return v;
  const vistas = banco.preguntas.filter(q => tema(q) === tema(p) && estado.tarjetas[q.id]);
  if (!vistas.length) return 0.3;   // sin datos: algo por encima del azar (25 % con 4 opciones)
  const m = vistas.reduce((a,q)=>a+pTarjeta(estado.tarjetas[q.id]),0)/vistas.length, w = vistas.length/(vistas.length+10);
  return 0.3*(1-w) + (0.6*m+0.15)*w;
}
// Simula ejercicios con el formato de la oposición. Quien estudia con método deja en blanco lo que no sabe (p < 0,4).
function simularNota(n = 2000) {
  const E = opo.examen, ps = banco.preguntas.map(pAcierto), N = ps.length, k = Math.min(E.preguntas, N);
  let suma = 0, aprob = 0;
  for (let t=0;t<n;t++){ const usadas = new Set(); while (usadas.size<k) usadas.add(Math.floor(Math.random()*N));
    let neto = 0; for (const i of usadas){ if (ps[i] < 0.4) continue; neto += Math.random() < ps[i] ? 1 : -E.penalizacion; }
    const nota = Math.max(0, neto)/k*10; suma += nota; if (nota >= E.aprobado) aprob++; }
  return { nota: suma/n, prob: aprob/n };
}
function pendientes() {
  const ahora = Date.now();
  return banco.preguntas.filter(p => estado.tarjetas[p.id] && estado.tarjetas[p.id].vence <= ahora)
    .sort((a,b)=>estado.tarjetas[a.id].vence-estado.tarjetas[b.id].vence);
}
function nuevasDisponibles() {
  if (estado.nuevasHoy.dia !== hoy()) estado.nuevasHoy = {dia: hoy(), n: 0};
  return Math.max(0, Premium.nuevasDia() - estado.nuevasHoy.n);
}

function inicio() {
  sesion = null; document.body.classList.remove('modo-examen');
  const E = opo.examen, vistas = banco.preguntas.filter(p=>estado.tarjetas[p.id]).length, pend = pendientes().length;
  const nuevas = Math.min(nuevasDisponibles(), banco.preguntas.filter(p=>!estado.tarjetas[p.id]).length);
  const sim = simularNota(), dias = diasHastaExamen();
  const porTema = Object.entries(banco.temas).map(([k,n]) => {
    const qs = banco.preguntas.filter(p=>tema(p)===k); const m = qs.reduce((a,p)=>a+(pTarjeta(estado.tarjetas[p.id])||0),0)/qs.length;
    return `<li><span>${esc(n)}</span><span class="barra" role="img" aria-label="${Math.round(m*100)} % dominado"><i style="width:${Math.round(m*100)}%"></i></span><span class="num">${Math.round(m*100)} %</span></li>`; }).join('');
  vista.innerHTML = `
  <section class="listo">
    <p class="etq">Nota que sacarías hoy en un ejercicio de ${E.preguntas} preguntas</p>
    <p class="cifra">${vistas >= 20 ? `${coma(sim.nota, 2)} <span class="de">sobre 10</span>` : '—'}</p>
    <p class="nota">${vistas >= 20 ? `Con tus respuestas a ${vistas} de ${banco.preguntas.length} preguntas. Cada fallo resta ${E.penalizacion===1/3?'un tercio':coma(E.penalizacion,2)} de acierto, y dejas en blanco lo que no sabes. Probabilidad de llegar a ${coma(E.aprobado,0)}: ${Math.round(sim.prob*100)} %.` : `Responde ${20-vistas} preguntas más y te damos una nota fiable. Antes sería adivinar.`}</p>
  </section>
  <button class="principal" id="repasar">${pend+nuevas ? `Repasar ${Math.min(TAM_SESION, pend+nuevas)} preguntas` : 'Hoy no te toca nada más'}</button>
  <p class="sub">${pend} pendientes de repaso · ${nuevas} nuevas disponibles hoy</p>
  <button class="secundario" id="simulacro">Hacer un simulacro: ${E.preguntas} preguntas, ${E.minutos} minutos, con penalización</button>
  ${Premium.puedeSimulacro() ? '' : `<p class="sub">${Premium.aviso('Hoy ya has hecho tu simulacro gratis. Hacer más')}</p>`}
  ${bloqueTest()}
  ${bloqueSimulacros()}
  <section class="bloque">
    <h2>Fecha de tu examen</h2>
    <label for="fecha">Si la sabes, repartimos los repasos para que llegues con todo fresco.</label>
    <input type="date" id="fecha" value="${estado.examen||''}" min="${hoy()}">
    ${dias!=null ? `<p class="nota">${dias>0 ? `Faltan ${dias} días.` : 'Tu examen es hoy o ya pasó.'}</p>` : ''}
  </section>
  <section class="bloque"><h2>Lo que dominas por tema</h2><ul class="temas">${porTema}</ul></section>${Premium.bloque()}${bloqueInstalar()}${window.Cuentas ? Cuentas.html() : ''}`;
  if (window.Cuentas) Cuentas.enlazar();
  Premium.enlazar();
  $('#repasar').onclick = () => pend+nuevas && empezarRepaso();
  $('#simulacro').onclick = () => { if (!Premium.puedeSimulacro()) { location.hash = 'premium'; $('#premium')?.scrollIntoView(); return; } Premium.contarSimulacro(); empezarSimulacro(); };
  enlazarTest();
  const bi = $('#instalar'); if (bi) bi.onclick = async () => { if (!avisoInstalar) return; avisoInstalar.prompt(); await avisoInstalar.userChoice; avisoInstalar = null; bi.hidden = true; };
  $('#fecha').onchange = e => { estado.examen = e.target.value || null; guardar(); inicio(); };
}

// Configurador de test, como en las plataformas de pago: de dónde salen las preguntas, de qué tema, cuántas y si hay reloj.
const ORIGENES = [['todas','Todas'],['nuevas','Las que no has visto'],['falladas','Las que fallaste la última vez'],['blanco','Las que dejaste en blanco'],['favoritas','Tus favoritas']];
function filtrarOrigen(o) {
  const T = estado.tarjetas;
  return banco.preguntas.filter(p => o === 'todas' ? true : o === 'nuevas' ? !T[p.id] : o === 'falladas' ? T[p.id]?.res === 'mal' : o === 'blanco' ? T[p.id]?.res === 'blanco' : esFav(p));
}
function bloqueTest() {
  const cuenta = Object.fromEntries(ORIGENES.map(([k]) => [k, filtrarOrigen(k).length]));
  return `<section class="bloque" id="test"><h2>Haz tu test</h2>
  <div class="form">
    <label for="t-origen">Preguntas</label><select id="t-origen">${ORIGENES.map(([k,n]) => `<option value="${k}" ${cuenta[k]?'':'disabled'}>${n} (${cuenta[k]})${Premium.origenLibre(k)?'':' · Premium'}</option>`).join('')}</select>
    <label for="t-tema">Tema</label><select id="t-tema"><option value="">Todos los temas</option>${Object.entries(banco.temas).map(([k,n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select>
    <label for="t-n">Número de preguntas</label><select id="t-n">${[10,20,30,50,100].map(n => `<option value="${n}" ${n===20?'selected':''}>${n}${n>Premium.maxTest()?' · Premium':''}</option>`).join('')}</select>
    <label class="check"><input type="checkbox" id="t-reloj" checked> Con tiempo: un minuto por pregunta</label>
  </div>
  <button class="secundario" id="t-ir">Empezar el test</button><p class="sub" id="t-aviso" aria-live="polite"></p></section>`;
}
function enlazarTest() {
  $('#t-ir').onclick = () => {
    const o = $('#t-origen').value;
    if (!Premium.origenLibre(o) || +$('#t-n').value > Premium.maxTest()) { $('#t-aviso').innerHTML = Premium.aviso('Ese test'); return; }
    const t = $('#t-tema').value, qs = filtrarOrigen(o).filter(p => !t || tema(p) === t);
    if (!qs.length) { $('#t-aviso').textContent = 'No hay preguntas con esa combinación. Prueba con otro tema u origen.'; return; }
    const n = Math.min(+$('#t-n').value, qs.length);
    empezarSimulacro({ cola: barajar(qs).slice(0, n), minutos: $('#t-reloj').checked ? n : 0, titulo: 'Test personalizado' });
  };
}
function bloqueSimulacros() {
  const h = estado.historial.filter(e => e[1] === 'simulacro').slice(-8);
  if (!h.length) return '';
  const media = h.reduce((a,e)=>a+e[2],0)/h.length;
  return `<section class="bloque"><h2>Tus últimos simulacros</h2><ul class="temas">${h.map(e => `<li><span>${new Date(e[0]).toLocaleDateString('es-ES',{day:'numeric',month:'short'})}</span><span class="barra" role="img" aria-label="nota ${coma(e[2],2)}"><i style="width:${e[2]*10}%"></i></span><span class="num">${coma(e[2],2)}</span></li>`).join('')}</ul><p class="nota">Media: ${coma(media,2)} sobre 10.</p></section>`;
}
function empezarRepaso() {
  const pend = pendientes().slice(0, TAM_SESION);
  const nuevas = barajar(banco.preguntas.filter(p=>!estado.tarjetas[p.id])).slice(0, Math.min(nuevasDisponibles(), TAM_SESION - pend.length));
  sesion = { modo:'repaso', cola: barajar([...pend, ...nuevas]), i:0, aciertos:0 };
  mostrar();
}
// Simulacro como el ejercicio real: hoja de respuestas navegable, se puede dejar en blanco o cambiar hasta entregar.
function empezarSimulacro(o = {}) {
  const E = opo.examen, cola = o.cola || barajar(banco.preguntas).slice(0, Math.min(E.preguntas, banco.preguntas.length)), n = cola.length;
  const min = o.minutos != null ? o.minutos : E.minutos;
  sesion = { modo:'examen', cola, i:0, marcadas: Array(n).fill(null), corregido:false, titulo: o.titulo || 'Simulacro', fin: min ? Date.now()+min*60000 : null, oficial: !o.cola };
  if (sesion.fin) sesion.reloj = setInterval(() => { if (!sesion || sesion.corregido) return; const r = sesion.fin - Date.now(); if (r <= 0) return corregir(); const el = $('#reloj'); if (el) el.textContent = `${Math.ceil(r/60000)}`; }, 1000);
  pantallaExamen();
}
function pantallaExamen() {
  const s = sesion, p = s.cola[s.i], m = s.marcadas[s.i], fin = s.corregido;
  const estadoNum = k => fin ? (s.marcadas[k] == null ? 'n-blanco' : s.marcadas[k] === s.cola[k].correcta ? 'n-ok' : 'n-mal') : (s.marcadas[k] != null ? 'n-si' : '');
  document.body.classList.add('modo-examen');
  vista.innerHTML = `
  <div class="ex-cab"><span>${esc(s.titulo)} · ${esc(opo.nombre)}</span>${fin ? `<span class="${s.apto?'txt-ok':'txt-mal'}">Nota ${coma(s.nota,2)} · ${s.aciertos} aciertos, ${s.fallos} fallos, ${s.blancos} en blanco</span>` : `<span>${s.fin ? `Quedan <b id="reloj">${Math.ceil((s.fin-Date.now())/60000)}</b> min · ` : ''}${s.marcadas.filter(x=>x!=null).length} de ${s.cola.length} contestadas <button class="volver" id="abandonar">Salir</button></span>`}</div>
  <div class="ex-cuerpo"><div class="ex-preg">
    <h2 class="ex-enun"><span class="ex-n">${s.i+1}.</span> ${esc(p.enunciado)}</h2>
    <div class="ex-ops" role="radiogroup">${p.opciones.map((o,k)=>{
      const cls = fin ? (k===p.correcta?'ok':(k===m?'mal':'')) : (k===m?'sel':'');
      return `<button class="ex-op ${cls}" role="radio" aria-checked="${k===m}" data-k="${k}" ${fin?'disabled':''}><span class="ex-letra">${LETRAS[k]}</span><span>${esc(o)}</span></button>`;}).join('')}</div>
    ${!fin ? '<p class="nota">Pulsa otra vez tu respuesta para dejarla en blanco. En blanco no resta.</p>' : `<div class="ex-expl"><p>${m==null?'<b>En blanco.</b> ':''}${esc(p.explicacion)}</p>${baseLegal(p)}${herramientas(p)}</div>`}
    <div class="ex-nav"><button class="secundario" id="ant" aria-label="Anterior" ${s.i===0?'disabled':''}>←</button><button class="secundario" id="sig">Siguiente →</button>${fin ? '<button class="principal" id="salir">Volver al inicio</button>' : '<button class="principal" id="finalizar">Entregar</button>'}</div>
  </div></div>
  <nav class="ex-rejilla" aria-label="Preguntas">${s.cola.map((_,k)=>`<button class="ex-num ${estadoNum(k)} ${k===s.i?'actual':''}" data-i="${k}">${String(k+1).padStart(2,'0')}</button>`).join('')}</nav>
  <p class="ex-leyenda">${fin ? '<i class="n-ok"></i> acertada <i class="n-mal"></i> fallada <i class="n-blanco"></i> en blanco' : '<i class="n-si"></i> contestada <i></i> sin contestar'}</p>`;
  document.querySelectorAll('.ex-op').forEach(b => b.onclick = () => { const k = +b.dataset.k; s.marcadas[s.i] = s.marcadas[s.i] === k ? null : k; pantallaExamen(); });
  document.querySelectorAll('.ex-num').forEach(b => b.onclick = () => { s.i = +b.dataset.i; pantallaExamen(); });
  $('#ant').onclick = () => { if (s.i>0) { s.i--; pantallaExamen(); } };
  $('#sig').onclick = () => { s.i = (s.i+1) % s.cola.length; pantallaExamen(); };
  if (fin) { $('#salir').onclick = inicio; enlazarHerr(); }
  else { $('#abandonar').onclick = () => { clearInterval(s.reloj); inicio(); }; $('#finalizar').onclick = corregir; }
}
function corregir() {
  const s = sesion, E = opo.examen; clearInterval(s.reloj); s.corregido = true;
  s.aciertos = s.cola.filter((p,k) => s.marcadas[k] === p.correcta).length;
  s.blancos = s.marcadas.filter(x => x == null).length; s.fallos = s.cola.length - s.aciertos - s.blancos;
  s.nota = Math.max(0, s.aciertos - s.fallos*E.penalizacion)/s.cola.length*10; s.apto = s.nota >= E.aprobado;
  // Lo contestado alimenta la memoria: fallo = 1, acierto = 3. Lo que dejaste en blanco cuenta como no sabido.
  s.cola.forEach((p,k) => { const bien = s.marcadas[k] === p.correcta; estado.tarjetas[p.id] = FSRS.repasar(estado.tarjetas[p.id], bien?3:1, Date.now(), 0.9, diasHastaExamen());
    anotar(p, s.marcadas[k] == null ? 'blanco' : bien ? 'ok' : 'mal'); });
  // Solo los simulacros con el formato oficial cuentan en la evolución de la nota.
  estado.historial.push([Date.now(), s.oficial ? 'simulacro' : 'test', +s.nota.toFixed(2)]); guardar();
  s.i = Math.max(0, s.cola.findIndex((p,k) => s.marcadas[k] !== p.correcta)); pantallaExamen();
}
function mostrar() {
  const p = sesion.cola[sesion.i]; if (!p) return finRepaso();
  sesion.orden = barajar([0,1,2,3]); sesion.t0 = Date.now();
  vista.innerHTML = `
  <div class="cab"><button class="volver" id="salir">Salir</button><span>${sesion.i+1} de ${sesion.cola.length}</span><span>${esc(banco.temas[tema(p)])}</span></div>
  <h2 class="enunciado">${esc(p.enunciado)}</h2>
  <div class="opciones">${sesion.orden.map((o,k)=>`<button class="opcion" data-o="${o}"><b>${LETRAS[k]})</b> ${esc(p.opciones[o])}</button>`).join('')}</div>
  <div id="resultado" aria-live="polite"></div>`;
  $('#salir').onclick = inicio;
  document.querySelectorAll('.opcion').forEach(b => b.onclick = () => responder(p, +b.dataset.o, b));
}
function responder(p, o, boton) {
  const bien = o === p.correcta, seg = (Date.now()-sesion.t0)/1000;
  const nota = !bien ? 1 : seg < 6 ? 4 : seg < 15 ? 3 : 2;
  if (!estado.tarjetas[p.id]) estado.nuevasHoy.n++;
  estado.tarjetas[p.id] = FSRS.repasar(estado.tarjetas[p.id], nota, Date.now(), 0.9, diasHastaExamen()); anotar(p, bien ? 'ok' : 'mal');
  estado.historial.push([Date.now(), p.id, bien?1:0]); guardar();
  if (bien) sesion.aciertos++; else sesion.cola.push(p);
  document.querySelectorAll('.opcion').forEach(b => { b.disabled = true; if (+b.dataset.o === p.correcta) b.classList.add('ok'); });
  if (!bien) boton.classList.add('mal');
  $('#resultado').innerHTML = `<p class="${bien?'txt-ok':'txt-mal'}">${bien?'Correcto':'Incorrecto'}</p><p>${esc(p.explicacion)}</p>
    ${baseLegal(p)}${herramientas(p)}
    <button class="principal" id="sig">Siguiente</button>`;
  enlazarHerr(); $('#sig').focus(); $('#sig').onclick = () => { sesion.i++; mostrar(); };
}
function finRepaso() {
  vista.innerHTML = `<section class="listo"><p class="etq">Sesión terminada</p><p class="cifra">${sesion.aciertos} aciertos</p>
  <p class="nota">Las que fallaste volverán pronto; las que sabes, cada vez más espaciadas.</p></section><button class="principal" id="v">Volver al inicio</button>`;
  $('#v').onclick = inicio;
}
let avisoInstalar = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); avisoInstalar = e; const b = $('#instalar'); if (b) b.hidden = false; });
function bloqueInstalar() {
  if (matchMedia('(display-mode: standalone)').matches) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return `<section class="bloque"><h2>Tenla en el móvil</h2>${ios ? '<p class="nota">En Safari, pulsa Compartir y luego «Añadir a pantalla de inicio». Funciona sin conexión.</p>' : `<p class="nota">Se instala desde aquí, sin tiendas, y funciona sin conexión.</p><button class="secundario" id="instalar" ${avisoInstalar?'':'hidden'}>Instalar Articulado</button>`}</section>`;
}
// Cuenta opcional (Google o Microsoft) para llevar el progreso entre dispositivos. Sin ella todo funciona igual.
if (window.Cuentas) Cuentas.configurar({ app: 'articulado', claves: [CLAVE], fusionar: {[CLAVE]: Cuentas.fusionarRepaso},
  alCambiar: () => { try { estado = JSON.parse(localStorage.getItem(CLAVE) || VACIO); } catch (e) {} normalizar(); Premium.comprobar(true).finally(() => { if (banco && !sesion) inicio(); }); } });
fetch('banco.json').then(r=>r.json()).then(b => {
  opo = b.oposiciones[OPOSICION] || Object.values(b.oposiciones)[0];
  b.preguntas = b.preguntas.filter(p => opo.leyes.includes(p.ley));
  b.temas = {}; for (const l of opo.leyes) for (const [k,n] of Object.entries(b.leyes[l].temas)) if (b.preguntas.some(p=>p.ley===l&&p.tema===k)) b.temas[`${l}:${k}`] = n;
  banco = b; $('#oposicion').textContent = opo.nombre;
  $('#actualizado').textContent = `Preguntas revisadas con el texto vigente de cada ley a ${new Date(b.actualizado+'T12:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'})}.`;
  inicio();
  Premium.comprobar().then(() => { if (!sesion) inicio(); });
});
