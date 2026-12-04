// Listas no celular (27/11/2026, Eduardo): as mesmas do computador (compras, manutenção...). O que se faz aqui aparece na hora e o computador aplica quando está aberto.
'use strict';

const CHAVE_LISTAS = 'dudoo-lite-web-listas';
const listasVazias = () => ({ marcados: {}, excluidos: {}, novos: [] });
let listaAberta = null, textoItem = '', listasLocais = listasVazias();
try { listasLocais = Object.assign(listasVazias(), JSON.parse(localStorage.getItem(CHAVE_LISTAS) || '{}')); } catch (e) { /* sem armazenamento */ }

function guardarListas() { gravarChave(CHAVE_LISTAS, listasLocais); }
// o computador já aplicou tudo o que era de lista: vale o que veio na foto
function conferirListas() { if (!comandos.some((c) => c.status === 'pendente' && /^lista_/.test(c.tipo))) { listasLocais = listasVazias(); guardarListas(); } }

// a foto do computador mais o que foi feito aqui e ele ainda não aplicou (marcado vai para o fim, como no computador)
function listasDaFoto() {
  return ((foto && foto.listas) || []).map((l) => {
    const itens = l.itens.filter((i) => !listasLocais.excluidos[i.id]).map((i) => (i.id in listasLocais.marcados ? { ...i, feito: listasLocais.marcados[i.id] } : i));
    const novos = listasLocais.novos.filter((n) => n.lista_id === l.id && !l.itens.some((i) => !i.feito && semAcento(i.nome) === semAcento(n.nome)))
      .map((n) => ({ id: '', nome: n.nome, quantidade: '', feito: false }));
    return { ...l, itens: itens.filter((i) => !i.feito).concat(novos, itens.filter((i) => i.feito)) };
  });
}

function blocoListas() {
  if (!foto.listas) return '';
  const listas = listasDaFoto();
  const cartoes = listas.map((l) => {
    const falta = l.itens.filter((i) => !i.feito).length;
    return `<div class="card" data-lista="${esc(l.id)}"><div class="linha"><div><div class="t">${esc(l.nome)}</div><div class="m">${falta ? falta + ' item(ns)' : 'Nada pendente'}</div></div><div class="m">›</div></div></div>`;
  });
  return `<h2>Listas</h2>${cartoes.join('') || '<div class="vazio">Nenhuma lista. Crie no computador, em Tarefas → Listas → Gerenciar.</div>'}`;
}

function telaLista() {
  const l = listasDaFoto().find((x) => x.id === listaAberta);
  if (!l) { listaAberta = null; return ''; }
  const linhas = l.itens.map((i) => `<div class="card item${i.feito ? ' fechada' : ''}"><div class="linha">
    <label class="marcavel"><input type="checkbox" ${i.id ? `data-marca="${esc(i.id)}"` : 'disabled'} ${i.feito ? 'checked' : ''}>
    <span class="t">${esc(i.nome)}${i.quantidade ? ' · ' + esc(i.quantidade) : ''}${i.id ? '' : ' <span class="m">aguardando o computador</span>'}</span></label>
    ${i.id ? `<button class="b" data-tira="${esc(i.id)}" aria-label="Remover ${esc(i.nome)}">×</button>` : ''}</div></div>`);
  return `<div class="acoes"><button class="b" id="lista-voltar">‹ Voltar</button></div><h2>${esc(l.nome)}</h2>
    <input id="item-novo" placeholder="Escreva um item" aria-label="Novo item" value="${esc(textoItem)}" enterkeyhint="done">
    <div class="acoes"><button class="b p" id="item-adicionar">Adicionar</button></div>
    <div class="itens-lista">${linhas.join('') || '<div class="vazio">Lista vazia.</div>'}</div>
    ${l.itens.some((i) => i.feito && i.id) ? '<div class="acoes"><button class="b" id="lista-limpar">Limpar marcados</button></div>' : ''}`;
}

// item que veio do estoque, ao marcar: pergunta quanto entrou (Cancelar só marca)
function perguntarEntrada(item) {
  if (!item || !item.entrada) return '';
  const q = window.prompt(`Dar entrada no estoque? Quantidade de ${item.nome} (${item.entrada.unidade}) que entrou.\nCancelar só marca o item.`, item.entrada.quantidade || '');
  if (q === null || !q.trim()) return '';
  if (!(Number(q.trim().replace(',', '.')) > 0)) { toast('Quantidade inválida: marquei sem dar entrada.'); return ''; }
  return q.trim();
}

function marcarNaLista(id, feito) {
  const item = ((listasDaFoto().find((x) => x.id === listaAberta) || {}).itens || []).find((i) => i.id === id);
  const entrada = feito ? perguntarEntrada(item) : '';
  listasLocais.marcados[id] = feito; guardarListas(); desenhar();
  return enviar('lista_marcar', { id, feito, entrada }, entrada ? 'Marcado. A entrada no estoque é feita no computador.' : 'Guardado.');
}

function adicionarNaLista() {
  const nome = textoItem.trim().replace(/\s+/g, ' ');
  if (!nome) return null;
  const l = listasDaFoto().find((x) => x.id === listaAberta);
  if (l && l.itens.some((i) => !i.feito && semAcento(i.nome) === semAcento(nome))) { toast(`“${nome}” já está na lista.`); return null; }
  textoItem = ''; listasLocais.novos.push({ lista_id: listaAberta, nome }); guardarListas(); desenhar();
  return enviar('lista_adicionar', { lista_id: listaAberta, nome }, 'Guardado.');
}

function ligarListas() {
  document.querySelectorAll('[data-lista]').forEach((c) => { c.onclick = () => { listaAberta = c.dataset.lista; textoItem = ''; desenhar(); window.scrollTo(0, 0); }; });
  if (!listaAberta) return;
  const voltar = $('#lista-voltar'); if (voltar) voltar.onclick = () => { listaAberta = null; desenhar(); };
  const campo = $('#item-novo');
  if (campo) { campo.oninput = () => { textoItem = campo.value; }; campo.onkeydown = (e) => { if (e.key === 'Enter') { textoItem = campo.value; adicionarNaLista(); const n = $('#item-novo'); if (n) n.focus(); } }; }
  const mais = $('#item-adicionar'); if (mais) mais.onclick = () => adicionarNaLista();
  document.querySelectorAll('[data-marca]').forEach((c) => { c.onchange = () => marcarNaLista(c.dataset.marca, c.checked); });
  document.querySelectorAll('[data-tira]').forEach((b) => { b.onclick = () => { listasLocais.excluidos[b.dataset.tira] = true; guardarListas(); desenhar(); enviar('lista_excluir_item', { id: b.dataset.tira }, 'Item removido.'); }; });
  const limpar = $('#lista-limpar'); if (limpar) limpar.onclick = () => {
    const id = listaAberta;
    (listasDaFoto().find((x) => x.id === id) || { itens: [] }).itens.forEach((i) => { if (i.feito && i.id) listasLocais.excluidos[i.id] = true; });
    guardarListas(); desenhar(); enviar('lista_limpar', { lista_id: id }, 'Marcados removidos.');
  };
}
