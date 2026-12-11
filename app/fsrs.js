// FSRS-4.5 (algoritmo libre de repetición espaciada, mismo que usa Anki). Pesos por defecto publicados por open-spaced-repetition.
const FSRS = (() => {
  const w = [0.4872,1.4003,3.7145,13.8206,5.1618,1.2298,0.8975,0.031,1.6474,0.1367,1.0461,2.1072,0.0793,0.3246,1.587,0.2272,2.8755];
  const DECAY = -0.5, FACTOR = 19/81, DIA = 86400000;
  const clamp = (x,a,b) => Math.min(b, Math.max(a, x));
  const d0 = g => clamp(w[4] - (g-3)*w[5], 1, 10);
  const r = (dias, s) => Math.pow(1 + FACTOR*dias/s, DECAY);
  function retenibilidad(c, ahora = Date.now()) {
    if (!c || !c.s) return null;
    return r(Math.max(0,(ahora - c.ultima)/DIA), c.s);
  }
  // nota: 1 = otra vez, 2 = difícil, 3 = bien, 4 = fácil
  function repasar(c, nota, ahora = Date.now(), retencion = 0.9, diasExamen = null) {
    let s, d;
    if (!c || !c.s) { s = w[nota-1]; d = d0(nota); }
    else {
      const R = retenibilidad(c, ahora);
      const dn = c.d - w[6]*(nota-3);
      d = clamp(w[7]*d0(3) + (1-w[7])*dn, 1, 10);
      if (nota === 1) s = w[11]*Math.pow(c.d, -w[12])*(Math.pow(c.s+1, w[13]) - 1)*Math.exp(w[14]*(1-R));
      else s = c.s*(Math.exp(w[8])*(11-c.d)*Math.pow(c.s, -w[9])*(Math.exp(w[10]*(1-R)) - 1)*(nota===2?w[15]:1)*(nota===4?w[16]:1) + 1);
    }
    let intervalo = s/FACTOR*(Math.pow(retencion, 1/DECAY) - 1);
    if (nota === 1) intervalo = 10/1440;            // vuelve en 10 minutos
    if (diasExamen != null && diasExamen > 0) intervalo = Math.min(intervalo, Math.max(1, diasExamen/2)); // llegar fresco al examen
    return { s, d, ultima: ahora, vence: ahora + Math.max(intervalo, 10/1440)*DIA, repasos: ((c&&c.repasos)||0)+1, fallos: ((c&&c.fallos)||0)+(nota===1?1:0) };
  }
  return { repasar, retenibilidad };
})();
