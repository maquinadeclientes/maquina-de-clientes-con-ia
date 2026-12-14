/* Site de Produto â€” modelo. Â© 2026 Enzo Barbatto â€” Sparo AutomaÃ§Ãµes. Uso conforme LICENCA.md.
 *
 * Partes (cada uma funciona sozinha; apague a que o seu site nÃ£o usar):
 *   1. abertura e menu
 *   2. revelaÃ§Ãµes e tÃ­tulos que se montam letra por letra
 *   3. trocador de variante: produto, flutuantes, textos e cor do "mundo" mudam juntos
 *   4. o produto que viaja com a rolagem, de parada em parada (sÃ³ no computador)
 *   5. cartÃµes: o produto salta pra cima do cartÃ£o quando ele aparece
 *   6. seleÃ§Ã£o (o "+" dos cartÃµes) e o fecho
 *   7. monte o seu: toque e o item cai no produto
 *   8. cena presa curta: a lista acende com a rolagem
 *
 * Regra de ouro: sem JavaScript ou com "reduzir movimento", a pÃ¡gina jÃ¡ estÃ¡
 * completa. Tudo aqui sÃ³ ANIMA o que jÃ¡ estÃ¡ visÃ­vel.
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

  /* ---------- 2. revelaÃ§Ãµes e tÃ­tulos letra por letra ---------- */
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
    // tudo que tem data-v na pÃ¡gina acompanha: produto que viaja, paradas, flutuantes e textos
    $$("[data-v]").forEach((el) => { if (!el.matches(".trocador button")) el.classList.toggle("ativo", el.dataset.v === v); });
    botoesVariante.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    const botao = botoesVariante.find((b) => b.dataset.v === v);
    if (botao?.dataset.cor) raiz.style.setProperty("--mundo", botao.dataset.cor);
    if (botao?.dataset.corLuz) raiz.style.setProperty("--mundo-luz", botao.dataset.corLuz);
    resumoMonte(); // o "monte o seu" passa a falar da variante nova (sÃ³ roda depois que a pÃ¡gina iniciou)
  }
  function pararAutomatico() { clearInterval(automatico); automatico = null; }
  botoesVariante.forEach((b) => b.addEventListener("click", () => { pararAutomatico(); trocarVariante(b.dataset.v); }));
  if (!reduzido && botoesVariante.length > 1) {
    setTimeout(() => {
      automatico = setInterval(() => {
        if (scrollY > 60 || document.hidden) return; // sÃ³ troca sozinho enquanto a pessoa estÃ¡ no topo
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
   * Paradas: a .vaga do topo e cada [data-parada], na ordem da pÃ¡gina.
   * Medimos tudo em coordenadas do DOCUMENTO (offsetTop/offsetLeft), que nÃ£o
   * mudam quando o produto se mexe. Medir com getBoundingClientRect durante a
   * animaÃ§Ã£o dÃ¡ nÃºmeros errados, porque inclui as transformaÃ§Ãµes.
   * Ao chegar na Ãºltima parada, o produto passa o bastÃ£o: some, e a imagem da
   * prÃ³pria parada aparece no mesmo lugar (classe .chegou).
   * No celular o produto nÃ£o viaja: cada seÃ§Ã£o mostra o seu, jÃ¡ no lugar. */
  const viajante = $("#viajante");
  const vaga = $("#vaga");
  const paradas = $$("[data-parada]");
  const telaGrande = matchMedia("(min-width: 761px)");
  let medir = () => {};

  if (viajante && vaga && paradas.length && !reduzido) {
    const INCLINA = -15; // graus de inclinaÃ§Ã£o no meio do caminho (alterna o lado a cada trecho)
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
      // em que rolagem cada parada fica no centro da tela (a vaga do topo Ã© a rolagem 0)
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
    // imagens que carregam depois podem mexer na altura da pÃ¡gina: mede de novo
    $$("img").forEach((img) => { if (!img.complete) img.addEventListener("load", () => medir(), { once: true }); });
    medir();
  }

  /* ---------- 5. cartÃµes: o produto salta quando o cartÃ£o aparece ---------- */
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

  /* ---------- 6. seleÃ§Ã£o e fecho ---------- */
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
        ? "Sua seleÃ§Ã£o: " + [...selecao].join(", ") + "."
        : "Sua seleÃ§Ã£o estÃ¡ vazia. Toque no + de um produto pra guardar.";
    }
  }
  $$(".mais").forEach((b) => b.addEventListener("click", () => {
    const item = b.dataset.item;
    const entrou = !selecao.has(item);
    entrou ? selecao.add(item) : selecao.delete(item);
    b.setAttribute("aria-pressed", String(entrou));
    b.setAttribute("aria-label", (entrou ? "Tirar " : "PÃ´r ") + item + (entrou ? " da seleÃ§Ã£o" : " na seleÃ§Ã£o"));
    atualizarSelecao();
    avisar(entrou ? item + " entrou na sua seleÃ§Ã£o" : item + " saiu da seleÃ§Ã£o");
  }));
  $("#copiar-selecao")?.addEventListener("click", async () => {
    if (!selecao.size) { avisar("Sua seleÃ§Ã£o ainda estÃ¡ vazia"); return; }
    const texto = "Minha seleÃ§Ã£o: " + [...selecao].join(", ");
    try { await navigator.clipboard.writeText(texto); avisar("SeleÃ§Ã£o copiada. Ã‰ sÃ³ colar nas suas notas."); }
    catch { avisar(texto); }
  });

  /* ---------- 7. monte o seu ---------- */
  const zona = $("#monte-zona");
  const monteProduto = $(".monte-produto");
  const monteTexto = $("#monte-texto");
  const montados = [];
  const LIMITE = 8;
  // o nome da base Ã© o da variante escolhida no topo (texto do botÃ£o do trocador)
  const base = () => botoesVariante.find((b) => b.getAttribute("aria-pressed") === "true")?.textContent.trim()
    || monteTexto?.dataset.base || "";
  function resumoMonte() {
    if (!monteTexto) return;
    const nomes = [...new Set(montados)];
    monteTexto.textContent = nomes.length ? base() + " + " + nomes.join(" + ") : base() + ", clásico";
  }
  if (zona) {
    $$(".opcoes button").forEach((b) => b.addEventListener("click", () => {
      if (montados.length >= LIMITE) { avisar("JÃ¡ estÃ¡ cheio. Comece de novo pra trocar."); return; }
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
      const item = nomes.length ? base() + " com " + nomes.join(", ") : base();
      selecao.add(item);
      atualizarSelecao();
      avisar("Guardado: " + item);
    });
  }

  /* ---------- 8. cena presa curta: a lista acende ----------
   * <section data-presa data-telas="2.6" data-etapas="4"> com um .palco dentro.
   * O palco fica preso enquanto a seÃ§Ã£o passa. O produto continua em cena
   * (nada de cena presa onde sÃ³ um vÃ­deo muda). Use no mÃ¡ximo UMA por site. */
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
    medir(); // a cena presa mudou a altura da pÃ¡gina
  }
})();

