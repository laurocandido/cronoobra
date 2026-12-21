// Montagem da EAP (estrutura analítica) a partir das linhas do orçamento.
// Porte de montar_eap do script Python. Custos em centavos inteiros.

import { ErroEntrada } from "./leitor.js";

export function criarTarefa(linha) {
  return {
    item: linha.item,
    nome: linha.nome,
    valor: linha.valor, // centavos ou null
    unidade: linha.unidade,
    quantidade: linha.quantidade,
    pai: null,
    filhos: [],
    vinculos: [],
    duracao: 0,
    estimada: true,
    uid: 0,
    inicio: 0,
    fim: 0,
  };
}

export const ehResumo = (tarefa) => tarefa.filhos.length > 0;
export const nivel = (tarefa) => tarefa.item.split(".").length;

// Custo em centavos: resumo = soma dos filhos; folha = valor (ou 0).
export function custo(tarefa) {
  if (ehResumo(tarefa)) return tarefa.filhos.reduce((soma, f) => soma + custo(f), 0);
  return tarefa.valor || 0;
}

export function descendeDe(tarefa, outra) {
  for (let atual = tarefa.pai; atual; atual = atual.pai) {
    if (atual === outra) return true;
  }
  return false;
}

// Recebe as linhas de lerOrcamento e devolve { ordenadas, avisos } (ordem de pré-ordem, UID 1..n).
export function montarEap(linhas) {
  const avisos = [];
  const porItem = new Map(linhas.map((linha) => [linha.item, criarTarefa(linha)]));
  const raizes = [];
  for (const [item, tarefa] of porItem) {
    if (!item.includes(".")) {
      raizes.push(tarefa);
      continue;
    }
    const codigoPai = item.slice(0, item.lastIndexOf("."));
    const pai = porItem.get(codigoPai);
    if (!pai) throw new ErroEntrada(`Item ${item} não tem o grupo ${codigoPai} na planilha`);
    tarefa.pai = pai;
    pai.filhos.push(tarefa);
  }

  const ordenadas = [];
  const percorrer = (grupo) => {
    for (const tarefa of grupo) {
      tarefa.uid = ordenadas.length + 1;
      ordenadas.push(tarefa);
      percorrer(tarefa.filhos);
    }
  };
  percorrer(raizes);

  for (const tarefa of ordenadas) {
    if (!ehResumo(tarefa) && tarefa.valor === null) {
      avisos.push(`Item ${tarefa.item} sem Valor Total (se for fórmula, abra e salve no Excel)`);
    }
    if (ehResumo(tarefa) && tarefa.valor !== null) {
      if (Math.abs(tarefa.valor - custo(tarefa)) > 1) {
        avisos.push(
          `Item ${tarefa.item}: Valor Total ${formatarReais(tarefa.valor)} difere da soma ` +
            `dos subitens ${formatarReais(custo(tarefa))}; vale a soma`
        );
      }
    }
  }
  return { ordenadas, avisos };
}

export function custoTotal(ordenadas) {
  return ordenadas.filter((t) => !ehResumo(t)).reduce((soma, t) => soma + custo(t), 0);
}

// Formata centavos inteiros como "R$ 1.234,56", sem usar ponto flutuante.
export function formatarReais(centavos) {
  const negativo = centavos < 0;
  const absoluto = Math.abs(centavos);
  const reais = String(Math.floor(absoluto / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const resto = String(absoluto % 100).padStart(2, "0");
  return `${negativo ? "-" : ""}R$ ${reais},${resto}`;
}
