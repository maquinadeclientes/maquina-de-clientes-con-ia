/* Site de Produto — modelo. © 2026 Enzo Barbatto — Sparo Automações. Uso conforme LICENCA.md.
 *
 * Partes (cada uma funciona sozinha; apague a que o seu site não usar):
 *   1. abertura e menu
 *   2. revelações e títulos que se montam letra por letra
 *   3. trocador de variante: produto, flutuantes, textos e cor do "mundo" mudam juntos
 *   4. o produto que viaja com a rolagem, de parada em parada (só no computador)
 *   5. cartões: o produto salta pra cima do cartão quando ele aparece
 *   6. seleção (o "+" dos cartões) e o fecho
 *   7. monte o seu: toque e o item cai no produto
 *   8. cena presa curta: a lista acende com a rolagem
 *
 * Regra de ouro: sem JavaScript ou com "reduzir movimento", a página já está
 * completa. Tudo aqui só ANIMA o que já está visível.
 */
(() => {
  "use strict";

  const raiz = document.documentElement;
  const reduzido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const faixa = (v, a, b) => limitar((v - a) / (b - a), 0, 1);
  const suave = (t) => t * t * (3 - 2 * t);

  /* ---------- 1. abertura e menu ---------- */
  let abriu = false;
  const abrir = () => { if (!abriu) { abriu = true; raiz.classList.add("pronto"); } };
  if (reduzido) abrir();
  else {
    const primeiro = $(".viajante .produto.ativo");
    if (primeiro && !primeiro.complete) primeiro.addEventListener("load", () => setTimeout(abrir, 300), { once: true });
    else setTimeout(abrir, 300);
    setTimeout(abrir, 2200); // nunca prende a pessoa esperando
  }

  const recado = $("#recado");
  let recadoTempo;
  function avisar(texto) {
    if (!recado) return;
    recado.textContent = texto;
    recado.classList.add("visivel");
    clearTimeout(recadoTempo);
    recadoTempo = setTimeout(() => recado.classList.remove("visivel"), 2600);
  }

  const menu = $(".menu");
  if (menu) {
    const aoRolarMenu = () => menu.classList.toggle("rolou", scrollY > 40);
    addEventListener("scroll", aoRolarMenu, { passive: true });
    aoRolarMenu();
  }

  /* ---------- 2. revelações e títulos letra por letra ---------- */
  $$("[data-revela][data-atraso]").forEach((el) => { el.style.transitionDelay = el.dataset.atraso + "ms"; });
  if (!reduzido) {
    $$("[data-letras]").forEach((el) => {
      el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
      let i = 0;
      const quebrar = (no) => {
        [...no.childNodes].forEach((filho) => {
          if (filho.nodeType === 3) {
            const frag = document.createDocumentFragment();
            filho.textContent.split(/(\s+)/).forEach((pedaco) => {
              if (!pedaco) return;
              if (/^\s+$/.test(pedaco)) { frag.append(" "); return; }
              const palavra = document.createElement("span");
              palavra.className = "p";
              palavra.setAttribute("aria-hidden", "true");
              [...pedaco].forEach((ch) => {
                const l = document.createElement("span");
                l.className = "l";
                l.style.setProperty("--i", i++);
                l.textContent = ch;
                palavra.append(l);
              });
              frag.append(palavra);
            });
            filho.replaceWith(frag);
          } else if (filho.nodeType === 1) quebrar(filho);
        });
      };
      quebrar(el);
    });
  }
  const alvosRevela = $$("[data-revela], [data-letras]");
  if (reduzido || !("IntersectionObserver" in window)) alvosRevela.forEach((el) => el.classList.add("visto"));
  else {
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("visto"); obs.unobserve(e.target); } });
    }, { threshold: 0.25, rootMargin: "0px 0px -8% 0px" });
    alvosRevela.forEach((el) => obs.observe(el));
  }

  /* ---------- 3. trocador de variante ---------- */
  const topo = $("#topo");
  const botoesVariante = $$(".trocador button");
  let automatico = null;

  function trocarVariante(v) {
    if (!topo || topo.dataset.variante === v) return;
    const anterior = topo.dataset.variante;
    $$(`.viajante .produto[data-v="${anterior}"]`).forEach((el) => {
      el.classList.add("saindo");
      setTimeout(() => el.classList.remove("saindo"), 760);
    });
    topo.dataset.variante = v;
    // tudo que tem data-v na página acompanha: produto que viaja, paradas, flutuantes e textos
    $$("[data-v]").forEach((el) => { if (!el.matches(".trocador button")) el.classList.toggle("ativo", el.dataset.v === v); });
    botoesVariante.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    const botao = botoesVariante.find((b) => b.dataset.v === v);
    if (botao?.dataset.cor) raiz.style.setProperty("--mundo", botao.dataset.cor);
    if (botao?.dataset.corLuz) raiz.style.setProperty("--mundo-luz", botao.dataset.corLuz);
    resumoMonte(); // o "monte o seu" passa a falar da variante nova (só roda depois que a página iniciou)
  }
  function pararAutomatico() { clearInterval(automatico); automatico = null; }
  botoesVariante.forEach((b) => b.addEventListener("click", () => { pararAutomatico(); trocarVariante(b.dataset.v); }));
  if (!reduzido && botoesVariante.length > 1) {
    setTimeout(() => {
      automatico = setInterval(() => {
        if (scrollY > 60 || document.hidden) return; // só troca sozinho enquanto a pessoa está no topo
        const ordem = botoesVariante.map((b) => b.dataset.v);
        trocarVariante(ordem[(ordem.indexOf(topo.dataset.variante) + 1) % ordem.length]);
      }, 4200);
    }, 2400);
  }

  // os flutuantes acompanham o ponteiro de leve
  if (topo && !reduzido && matchMedia("(pointer: fine)").matches) {
    topo.addEventListener("pointermove", (e) => {
      const r = topo.getBoundingClientRect();
      topo.style.setProperty("--mx", (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
      topo.style.setProperty("--my", (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
    }, { passive: true });
  }

  /* ---------- 4. o produto que viaja com a rolagem ----------
   * Paradas: a .vaga do topo e cada [data-parada], na ordem da página.
   * Medimos tudo em coordenadas do DOCUMENTO (offsetTop/offsetLeft), que não
   * mudam quando o produto se mexe. Medir com getBoundingClientRect durante a
   * animação dá números errados, porque inclui as transformações.
   * Ao chegar na última parada, o produto passa o bastão: some, e a imagem da
   * própria parada aparece no mesmo lugar (classe .chegou).
   * No celular o produto não viaja: cada seção mostra o seu, já no lugar. */
  const viajante = $("#viajante");
  const vaga = $("#vaga");
  const paradas = $$("[data-parada]");
  const telaGrande = matchMedia("(min-width: 761px)");
  let medir = () => {};

  if (viajante && vaga && paradas.length && !reduzido) {
    const INCLINA = -15; // graus de inclinação no meio do caminho (alterna o lado a cada trecho)
    const posicao = (el) => {
      let x = 0, y = 0, n = el;
      while (n) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
      return { cx: x + el.offsetWidth / 2, by: y + el.offsetHeight, w: el.offsetWidth, h: el.offsetHeight };
    };
    let pontos = null;

    const mover = () => {
      if (!pontos) return;
      const y = scrollY;
      const ultimo = pontos.length - 1;
      let k = 0;
      while (k < ultimo && y > pontos[k + 1].rolagem) k++;
      const chegou = k === ultimo;
      paradas.forEach((p, i) => p.classList.toggle("chegou", chegou && i === ultimo - 1));
      viajante.style.opacity = chegou ? "0" : "1";
      if (chegou) return;
      const a = pontos[k], b = pontos[k + 1];
      const t = faixa(y, a.rolagem, b.rolagem), s = suave(t);
      const cx = mix(a.cx, b.cx, s), by = mix(a.by, b.by, t), w = mix(a.w, b.w, s);
      const giro = Math.sin(t * Math.PI) * INCLINA * (k % 2 ? -1 : 1);
      const o = pontos[0];
      viajante.style.transform = `translate(${(cx - o.cx).toFixed(1)}px, ${(by - o.by).toFixed(1)}px) rotate(${giro.toFixed(2)}deg) scale(${(w / o.w).toFixed(4)})`;
    };

    medir = () => {
      if (!telaGrande.matches) { // celular: desliga a viagem
        raiz.classList.remove("viagem");
        viajante.style.transform = ""; viajante.style.opacity = "";
        paradas.forEach((p) => p.classList.remove("chegou"));
        pontos = null;
        return;
      }
      raiz.classList.add("viagem");
      const lista = [vaga, ...paradas].map(posicao);
      // em que rolagem cada parada fica no centro da tela (a vaga do topo é a rolagem 0)
      lista.forEach((p, i) => {
        p.rolagem = i === 0 ? 0 : Math.max(lista[i - 1].rolagem + 120, p.by - p.h / 2 - innerHeight / 2);
      });
      pontos = lista;
      mover();
    };

    let pedido = false;
    addEventListener("scroll", () => {
      if (pedido) return;
      pedido = true;
      requestAnimationFrame(() => { pedido = false; mover(); });
    }, { passive: true });
    addEventListener("resize", () => medir());
    addEventListener("load", () => medir());
    if (document.fonts?.ready) document.fonts.ready.then(() => medir());
    // imagens que carregam depois podem mexer na altura da página: mede de novo
    $$("img").forEach((img) => { if (!img.complete) img.addEventListener("load", () => medir(), { once: true }); });
    medir();
  }

  /* ---------- 5. cartões: o produto salta quando o cartão aparece ---------- */
  const cartoes = $$(".cartao");
  if (reduzido || !("IntersectionObserver" in window)) cartoes.forEach((c) => c.classList.add("chegou"));
  else {
    const obsCartao = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (!e.isIntersecting) return;
        const atraso = cartoes.indexOf(e.target) % 4 * 110;
        setTimeout(() => e.target.classList.add("chegou"), atraso);
        obsCartao.unobserve(e.target);
      });
    }, { threshold: 0.35 });
    cartoes.forEach((c) => obsCartao.observe(c));
  }

  /* ---------- 6. seleção e fecho ---------- */
  const selecao = new Set();
  const conta = $("#conta-selecao");
  const menuSelecao = $(".menu-selecao");
  const fechoSelecao = $("#fecho-selecao");
  function atualizarSelecao() {
    if (conta) conta.textContent = selecao.size;
    if (menuSelecao) {
      menuSelecao.classList.toggle("tem", selecao.size > 0);
      menuSelecao.classList.add("pulo");
      setTimeout(() => menuSelecao.classList.remove("pulo"), 300);
    }
    if (fechoSelecao) {
      fechoSelecao.textContent = selecao.size
        ? "Tu selección: " + [...selecao].join(", ") + "."
        : "Tu selección está vacía. Toca el + de cualquier opción para guardarla.";
    }
  }
  $$(".mais").forEach((b) => b.addEventListener("click", () => {
    const item = b.dataset.item;
    const entrou = !selecao.has(item);
    entrou ? selecao.add(item) : selecao.delete(item);
    b.setAttribute("aria-pressed", String(entrou));
    b.setAttribute("aria-label", (entrou ? "Quitar " : "Añadir ") + item + (entrou ? " de la selección" : " a la selección"));
    atualizarSelecao();
    avisar(entrou ? item + " añadido a tu selección" : item + " quitado de tu selección");
  }));
  $("#copiar-selecao")?.addEventListener("click", async () => {
    if (!selecao.size) { avisar("Tu selección todavía está vacía"); return; }
    const texto = "Mi pedido: " + [...selecao].join(", ");
    try { await navigator.clipboard.writeText(texto); avisar("Selección copiada. Lista para pegar en WhatsApp."); }
    catch { avisar(texto); }
  });

  /* ---------- 7. monte o seu ---------- */
  const zona = $("#monte-zona");
  const monteProduto = $(".monte-produto");
  const monteTexto = $("#monte-texto");
  const montados = [];
  const LIMITE = 8;
  // o nome da base é o da variante escolhida no topo (texto do botão do trocador)
  const base = () => botoesVariante.find((b) => b.getAttribute("aria-pressed") === "true")?.textContent.trim()
    || monteTexto?.dataset.base || "";
  function resumoMonte() {
    if (!monteTexto) return;
    const nomes = [...new Set(montados)];
    monteTexto.textContent = nomes.length ? base() + " + " + nomes.join(" + ") : base() + ", clásico";
  }
  if (zona) {
    $$(".opcoes button").forEach((b) => b.addEventListener("click", () => {
      if (montados.length >= LIMITE) { avisar("Ya está completo. Limpia para cambiar."); return; }
      const img = document.createElement("img");
      img.className = "caido";
      img.src = b.dataset.img;
      img.alt = "";
      img.style.left = (14 + Math.random() * 72).toFixed(1) + "%";
      img.style.top = (15 + Math.random() * 70).toFixed(1) + "%";
      img.style.setProperty("--r0", (Math.random() * 120 - 60).toFixed(0) + "deg");
      img.style.setProperty("--r1", (Math.random() * 50 - 25).toFixed(0) + "deg");
      img.style.zIndex = String(Math.round(parseFloat(img.style.top)));
      zona.append(img);
      montados.push(b.dataset.nome);
      resumoMonte();
      if (reduzido) { img.classList.add("pousou"); return; }
      requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add("pousou")));
      setTimeout(() => {
        monteProduto.classList.remove("tremeu");
        void monteProduto.offsetWidth;
        monteProduto.classList.add("tremeu");
      }, 430);
    }));
    $("#monte-limpar")?.addEventListener("click", () => {
      $$(".caido", zona).forEach((img) => { img.classList.add("saiu"); setTimeout(() => img.remove(), 420); });
      montados.length = 0;
      resumoMonte();
    });
    $("#monte-guardar")?.addEventListener("click", () => {
      const nomes = [...new Set(montados)];
      const item = nomes.length ? base() + " con " + nomes.join(", ") : base();
      selecao.add(item);
      atualizarSelecao();
      avisar("Guardado: " + item);
    });
  }

  /* ---------- 8. cena presa curta: a lista acende ----------
   * <section data-presa data-telas="2.6" data-etapas="4"> com um .palco dentro.
   * O palco fica preso enquanto a seção passa. O produto continua em cena
   * (nada de cena presa onde só um vídeo muda). Use no máximo UMA por site. */
  if (!reduzido) {
    $$("[data-presa]").forEach((secao) => {
      const etapas = parseInt(secao.dataset.etapas || "0", 10);
      const itens = $$(".acende li", secao);
      secao.style.setProperty("--telas", secao.dataset.telas || "2.6");
      secao.setAttribute("data-etapa", "0");
      const atualizar = () => {
        const r = secao.getBoundingClientRect();
        const percurso = secao.offsetHeight - innerHeight;
        const prog = percurso > 0 ? limitar(-r.top / percurso, 0, 1) : 1;
        secao.style.setProperty("--progresso", prog.toFixed(4));
        const etapa = etapas ? limitar(Math.floor(prog * etapas + 0.35), 0, etapas) : 0;
        if (secao.dataset.etapa !== String(etapa)) {
          secao.dataset.etapa = String(etapa);
          itens.forEach((li, i) => li.classList.toggle("acesa", i < etapa));
        }
      };
      addEventListener("scroll", () => requestAnimationFrame(atualizar), { passive: true });
      addEventListener("resize", atualizar);
      atualizar();
    });
    medir(); // a cena presa mudou a altura da página
  }

  /* ---------- 9. Checkout direto Hotmart com preservação 100% de UTMs/SCK ---------- */
  const CHECKOUT = "https://pay.hotmart.com/C108866500U?off=2oxmxq1d&checkoutMode=10";
  const utmKeys = ["utm_source","utm_medium","utm_campaign","utm_content","utm_term","fbclid","src","sck"];
  const q = new URLSearchParams(location.search);
  let utms = {};
  try {
    const ls = JSON.parse(localStorage.getItem("mcia_utms_v2") || "{}");
    if (ls && ls.exp && ls.exp > Date.now() && ls.data) utms = Object.assign({}, ls.data);
  } catch (e) {}
  try {
    utms = Object.assign(utms, JSON.parse(sessionStorage.getItem("mcia_utms") || "{}"));
  } catch (e) {}
  utmKeys.forEach((k) => { const v = q.get(k); if (v) utms[k] = v; });
  if (!utms.src && utms.utm_source) utms.src = utms.utm_source;
  if (!utms.sck && utms.utm_content) {
    utms.sck = [utms.utm_campaign || "", utms.utm_content || ""].filter(Boolean).join("|").slice(0, 120);
  }
  try {
    sessionStorage.setItem("mcia_utms", JSON.stringify(utms));
    localStorage.setItem("mcia_utms_v2", JSON.stringify({ exp: Date.now() + 7 * 86400000, data: utms }));
  } catch (e) {}

  let checkoutHref = CHECKOUT;
  try {
    const u = new URL(CHECKOUT);
    Object.keys(utms).forEach((k) => { if (utms[k]) u.searchParams.set(k, utms[k]); });
    checkoutHref = u.toString();
  } catch (e) {}

  $$('a[href*="#oferta"]').forEach((a) => {
    a.href = checkoutHref;
    a.style.background = "linear-gradient(180deg,#FF6B3D 0%,#E63B17 100%)";
    a.style.color = "#FFFFFF";
    a.style.borderColor = "rgba(255,150,110,.55)";
    a.addEventListener("click", () => {
      if (typeof window.fbq === "function") {
        window.fbq("trackCustom", "CTA_Click", {
          content_name: "Máquina de Clientes con IA",
          button_position: "demo_direct_checkout",
          demo_page: location.pathname.split("/").pop() || "demo",
          value: 12,
          currency: "USD",
          utm_content: utms.utm_content || "direct",
        });
      }
    });
  });
})();

