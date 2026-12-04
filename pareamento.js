/* PAREAMENTO POR CÓDIGO — lado do CELULAR, uma vez só para todos os apps web (04/12/2026; nasceu no Dudoo Web do Arq em 18/11/2026). Fonte: DUDOO ADM/nucleo_padrao/web.
   NUNCA editar a cópia (dudoo_web/pareamento.js, web_lite/pareamento.js): editar a fonte e rodar sincronizar_nucleo_padrao.py.
   O computador gera um código de 8 caracteres (vale 5 min, uso único); aqui ele é trocado por uma chave PRÓPRIA do aparelho (dudoo_pareamento_trocar), junto com o NOME que a
   pessoa deu ao aparelho e o MODELO/versão do sistema (vindo do navegador). A chave fica só no armazenamento deste aparelho: nunca vai em URL, nunca é escrita em log/aviso.
   Regras puras (sem tela), testadas no núcleo (test_pareamento_dispositivos.py roda este arquivo no Node, se existir).
   O método antigo (token no link de conexão) foi DESLIGADO em 04/12/2026: só a chave do aparelho (X-Dudoo-Chave) vale; quem tinha só o token cai na tela de código com aviso. */
"use strict";

const DudooPareamento = (() => {
  const BASE_PADRAO = "https://www.eduardoschmidt.arq.br/_functions";
  const TAMANHO_CODIGO = 8;

  // Só letras e números, em maiúsculas, até 8 (aceita "ABCD 2345", "abcd-2345" e colagem com espaços).
  const normalizarCodigo = (texto) => String(texto || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, TAMANHO_CODIGO);

  // iPad moderno se apresenta como Mac: o que o entrega é a tela de toque (toques > 1). No iPad/iPhone a versão do Safari é a do iOS.
  const ehIpad = (ua, toques) => /iPad/i.test(ua) || (/Macintosh/.test(ua) && Number(toques || 0) > 1);

  // Nome sugerido no campo "Nome do aparelho" (a pessoa troca): "iPad", "iPhone", "Android", "Aparelho".
  const nomeSugerido = (agente, toques) => {
    const ua = String(agente || "");
    if (ehIpad(ua, toques)) return "iPad";
    if (/iPhone/i.test(ua)) return "iPhone";
    if (/Android/i.test(ua)) return "Android";
    return "Aparelho";
  };
  const rotuloDoAparelho = nomeSugerido;   // nome antigo

  // Modelo e versão do sistema, do navegador: "iPad, iOS 18", "iPhone, iOS 17", "Android 14", "Windows", "Mac", "Linux"; vazio se não souber.
  // MESMA regra de descrever_aparelho em pareamento_dispositivos.py (o teste confere os dois).
  const descreverAparelho = (agente, toques) => {
    const ua = String(agente || "");
    const ios = /(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)/.exec(ua), safari = /Version\/(\d+)/.exec(ua);
    const versao = ios ? ios[1] : safari ? safari[1] : "";
    if (ehIpad(ua, toques)) return "iPad" + (versao ? ", iOS " + versao : "");
    if (/iPhone/i.test(ua)) return "iPhone" + (versao ? ", iOS " + versao : "");
    const android = /Android (\d+)/.exec(ua);
    if (android) return "Android " + android[1];
    if (/Windows/.test(ua)) return "Windows";
    if (/Macintosh|Mac OS X/.test(ua)) return "Mac";
    if (/Linux|X11/.test(ua)) return "Linux";
    return "";
  };

  // ISO ('2026-11-18T10:00:00Z') -> DD/MM/AAAA no fuso do aparelho; vazio se não vier.
  const dataCompleta = (iso) => {
    const d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return "";
    const dois = (n) => String(n).padStart(2, "0");
    return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
  };

  const mensagemDaTroca = (status) => {
    if (status === 404) return "Código inválido, vencido ou já usado. No Dudoo do computador, gere outro em Adicionar dispositivo.";
    if (status === 429) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
    if (status === 400) return "Digite o código de 8 caracteres que aparece no Dudoo.";
    return `O serviço não respondeu direito (erro ${status}). Tente de novo em instantes.`;
  };

  // Troca o código pela chave do aparelho. `rotulo` = nome que a pessoa deu; `modelo` = descreverAparelho(...).
  // Devolve {chave, chaveId, criadoEm[, app, tenant]}; em qualquer falha lança Error com texto em português (sem nunca citar chave/código).
  async function trocarCodigo(base, codigoDigitado, rotulo, buscar, modelo) {
    const codigo = normalizarCodigo(codigoDigitado);
    if (codigo.length !== TAMANHO_CODIGO) throw new Error(mensagemDaTroca(400));
    const corpo = { codigo_pareamento: codigo, rotulo: String(rotulo || "").trim().slice(0, 80) };
    if (modelo) corpo.modelo = String(modelo).slice(0, 80);
    let r;
    try {
      r = await buscar(`${String(base || BASE_PADRAO).replace(/\/$/, "")}/dudoo_pareamento_trocar`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
    } catch (e) { throw new Error("Sem conexão com o serviço. Confira a internet do aparelho e tente de novo."); }
    if (!r.ok) throw new Error(mensagemDaTroca(r.status));
    let j = null;
    try { j = await r.json(); } catch (e) { /* resposta sem corpo */ }
    const c = j && j.chave_dispositivo;
    if (!(c && c.chave)) throw new Error("O serviço não devolveu a chave do aparelho. Gere outro código e tente de novo.");
    const saida = { chave: String(c.chave), chaveId: String(c.chaveId || ""), criadoEm: String(c.criadoEm || "") };
    if (c.app) saida.app = String(c.app);
    if (c.tenant) saida.tenant = String(c.tenant);
    return saida;
  }

  // Cabeçalho de autorização: SÓ a chave do aparelho (X-Dudoo-Chave). O token do link antigo foi desligado em 04/12/2026 (o servidor também o recusa): sem chave, nada é enviado.
  // O 2º parâmetro (nome do cabeçalho do token antigo) é ignorado; fica só para os apps que ainda o passam.
  const cabecalhos = (c) => {
    c = c || {};
    return c.chave ? { "X-Dudoo-Chave": c.chave } : {};
  };
  // `revogada`: a chave foi cancelada no Dudoo (e tudo foi apagado daqui); o app continua "com conexão" para pedir novo pareamento em vez de cair em dados de exemplo.
  const temCredencial = (c) => !!(c && c.base && (c.chave || c.revogada));

  // ---- Link de conexão antigo (desligado em 04/12/2026) ----
  // Conexão guardada só com o token do link (sem chave própria): não vale mais. O app apaga o token e cai na tela de código com esta mensagem (sem travar).
  const MENSAGEM_LINK_ANTIGO = "O link de conexão antigo foi desativado por segurança. Digite o código de 8 caracteres do Dudoo para reconectar este aparelho.";
  const ehLinkAntigo = (c) => !!(c && !c.chave && (c.token || c.k));
  // Texto do aviso na tela de entrada: o motivo gravado na conexão ("link_antigo") ou o erro atual; sem nenhum, "desconectado".
  const mensagemDeEntrada = (c, erro) => (c && c.motivo === "link_antigo") ? MENSAGEM_LINK_ANTIGO : (erro || MENSAGEM_DESCONECTADO);

  // Depois de um 403 com chave: pergunta ao servidor se foi revogada ou só não vale. Devolve "revogada" | "invalida" | "desconhecida" (rede/429).
  async function situacaoDaChave(base, chave, buscar) {
    try {
      const r = await buscar(`${String(base || BASE_PADRAO).replace(/\/$/, "")}/dudoo_chave_status`, { headers: { "X-Dudoo-Chave": chave } });
      if (r.ok) return "ativa";
      if (r.status === 403) {
        let j = null;
        try { j = await r.json(); } catch (e) { /* sem corpo */ }
        return j && j.erro === "chave_revogada" ? "revogada" : "invalida";
      }
      return "desconhecida";
    } catch (e) { return "desconhecida"; }
  }

  // ---- Aparelho desconectado (04/12/2026, falha de segurança: o aparelho excluído no computador continuava mostrando os dados guardados) ----
  const MENSAGEM_DESCONECTADO = "Este aparelho foi desconectado. Digite um novo código para reconectar.";
  const PRAZO_DADOS_SEM_CONFERIR_MS = 24 * 3600 * 1000;   // sem conseguir falar com o servidor, os dados guardados só aparecem por até 24 h desde a última conferência da chave
  const INTERVALO_CONFERENCIA_MS = 60 * 1000;             // ao voltar para o primeiro plano, no máximo uma conferência por minuto

  // Revogada OU desconhecida pelo servidor: o aparelho não pode mais ver nada. "ativa" e "desconhecida" (rede/429) não apagam.
  const deveDesconectar = (situacao) => situacao === "revogada" || situacao === "invalida";

  // Os dados guardados no aparelho só podem aparecer se a chave foi conferida há menos de 24 h (`ultimaConferenciaMs` = 0/vazio: nunca conferida).
  const dadosGuardadosValem = (ultimaConferenciaMs, agoraMs) => {
    const u = Number(ultimaConferenciaMs || 0);
    return u > 0 && (Number(agoraMs) - u) < PRAZO_DADOS_SEM_CONFERIR_MS && Number(agoraMs) >= u - 60000;
  };
  const precisaConferir = (ultimaTentativaMs, agoraMs) => !(Number(ultimaTentativaMs || 0) > 0 && (Number(agoraMs) - Number(ultimaTentativaMs)) < INTERVALO_CONFERENCIA_MS);

  // Apaga TUDO que o app guardou neste aparelho: localStorage (credencial, dados, fila de envios, rascunhos, PIN...) e todos os bancos IndexedDB (fotos, plantas, PDFs).
  // A fila de envios pendentes também é descartada (decisão de segurança: aparelho sem acesso não pode guardar dado do escritório; o que não chegou ao Dudoo se perde).
  // `amb` = {storage, indexedDB, nomesBancos[]}: o app passa localStorage e indexedDB; o teste passa falsos. Devolve {envios: quantos pendentes foram descartados}.
  async function apagarDadosDoAparelho(amb, chaveFila) {
    amb = amb || {};
    let envios = 0;
    try {
      const bruto = amb.storage && chaveFila ? amb.storage.getItem(chaveFila) : null;
      const fila = bruto ? JSON.parse(bruto) : [];
      envios = Array.isArray(fila) ? fila.filter((i) => i && (i.status === "pendente" || !i.status)).length : 0;
    } catch (e) { envios = 0; }
    try { if (amb.storage) amb.storage.clear(); } catch (e) { /* sem armazenamento */ }
    const idb = amb.indexedDB;
    if (idb) {
      let nomes = Array.isArray(amb.nomesBancos) ? amb.nomesBancos.slice() : [];
      try { if (idb.databases) nomes = nomes.concat((await idb.databases()).map((d) => d && d.name).filter(Boolean)); } catch (e) { /* Safari antigo: só os nomes conhecidos */ }
      await Promise.all([...new Set(nomes)].map((n) => new Promise((ok) => {
        try { const q = idb.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => ok(); } catch (e) { ok(); }
      })));
    }
    return { envios };
  }

  return { MENSAGEM_DESCONECTADO, PRAZO_DADOS_SEM_CONFERIR_MS, INTERVALO_CONFERENCIA_MS, deveDesconectar, dadosGuardadosValem, precisaConferir, apagarDadosDoAparelho, BASE_PADRAO, normalizarCodigo, rotuloDoAparelho, nomeSugerido, descreverAparelho, dataCompleta, mensagemDaTroca, trocarCodigo, cabecalhos, temCredencial, situacaoDaChave, MENSAGEM_LINK_ANTIGO, ehLinkAntigo, mensagemDeEntrada };
})();

if (typeof module !== "undefined" && module.exports) module.exports = DudooPareamento;
