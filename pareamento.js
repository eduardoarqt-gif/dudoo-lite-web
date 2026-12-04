/* PAREAMENTO POR CÓDIGO — lado do CELULAR, uma vez só para todos os apps web (04/12/2026; nasceu no Dudoo Web do Arq em 18/11/2026). Fonte: DUDOO ADM/nucleo_padrao/web.
   NUNCA editar a cópia (dudoo_web/pareamento.js, web_lite/pareamento.js): editar a fonte e rodar sincronizar_nucleo_padrao.py.
   O computador gera um código de 8 caracteres (vale 5 min, uso único); aqui ele é trocado por uma chave PRÓPRIA do aparelho (dudoo_pareamento_trocar), junto com o NOME que a
   pessoa deu ao aparelho e o MODELO/versão do sistema (vindo do navegador). A chave fica só no armazenamento deste aparelho: nunca vai em URL, nunca é escrita em log/aviso.
   Regras puras (sem tela), testadas no núcleo (test_pareamento_dispositivos.py roda este arquivo no Node, se existir).
   Enquanto o método antigo (token no link) existir, ele continua como alternativa: com chave, só a chave é enviada; se for recusada, o app tenta o token (se houver). */
"use strict";

const DudooPareamento = (() => {
  const BASE_PADRAO = "https://www.eduardoschmidt.arq.br/_functions";
  const TAMANHO_CODIGO = 8;

  // Só letras e números, em maiúsculas, até 8 (aceita "ABCD 2345", "abcd-2345" e colagem com espaços).
  const normalizarCodigo = (texto) => String(texto || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, TAMANHO_CODIGO);

  // iPad moderno se apresenta como Mac: o que o entrega é a tela de toque (toques > 1). No iPad/iPhone a versão do Safari é a do iOS.
  const ehIpad = (ua, toques) => /iPad/i.test(ua) || (/Macintosh/.test(ua) && Number(toques || 0) > 1);

  // Nome sugerido no campo "Nome do aparelho" (a pessoa troca): "iPad", "iPhone", "Celular Android", "Celular".
  const nomeSugerido = (agente, toques) => {
    const ua = String(agente || "");
    if (ehIpad(ua, toques)) return "iPad";
    if (/iPhone/i.test(ua)) return "iPhone";
    if (/Android/i.test(ua)) return "Celular Android";
    return "Celular";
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
    } catch (e) { throw new Error("Sem conexão com o serviço. Confira a internet do celular e tente de novo."); }
    if (!r.ok) throw new Error(mensagemDaTroca(r.status));
    let j = null;
    try { j = await r.json(); } catch (e) { /* resposta sem corpo */ }
    const c = j && j.chave_dispositivo;
    if (!(c && c.chave)) throw new Error("O serviço não devolveu a chave do celular. Gere outro código e tente de novo.");
    const saida = { chave: String(c.chave), chaveId: String(c.chaveId || ""), criadoEm: String(c.criadoEm || "") };
    if (c.app) saida.app = String(c.app);
    if (c.tenant) saida.tenant = String(c.tenant);
    return saida;
  }

  // Cabeçalho de autorização: com chave, SÓ a chave (o servidor decide só por ela quando vem); sem chave, o token do link antigo (cada app diz o nome do cabeçalho); sem nada, vazio.
  const cabecalhos = (c, cabecalhoToken) => {
    c = c || {};
    if (c.chave) return { "X-Dudoo-Chave": c.chave };
    if (c.token) return { [cabecalhoToken || "X-Dudoo-Token"]: c.token };
    return {};
  };
  // `revogada`: a chave foi cancelada no Dudoo (e apagada daqui); o app continua "com conexão" para pedir novo pareamento em vez de cair em dados de exemplo.
  const temCredencial = (c) => !!(c && c.base && (c.chave || c.token || c.revogada));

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

  return { BASE_PADRAO, normalizarCodigo, rotuloDoAparelho, nomeSugerido, descreverAparelho, dataCompleta, mensagemDaTroca, trocarCodigo, cabecalhos, temCredencial, situacaoDaChave };
})();

if (typeof module !== "undefined" && module.exports) module.exports = DudooPareamento;
