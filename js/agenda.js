// Calendário e agendamento. Porte de Calendario, aplicar_duracoes, vincular_sequencial e programar.
// Datas são { ano, mes, dia } tratadas via Date.UTC, só para aritmética de calendário:
// nenhum fuso horário entra nas contas nem nos textos gerados.

import { ErroEntrada } from "./leitor.js";
import { ehResumo } from "./eap.js";

export const FF = 0;
export const FS = 1;
export const SF = 2;
export const SS = 3;

export const CALENDARIO = {
  diasUteis: [0, 1, 2, 3, 4], // 0 = segunda (como no Python)
  turnos: [
    [[8, 0], [12, 0]],
    [[13, 0], [17, 0]],
  ],
  minutosPorDia: 480,
  abertura: "08:00:00",
  encerramento: "17:00:00",
};

const paraUtc = ({ ano, mes, dia }) => Date.UTC(ano, mes - 1, dia);

function deUtc(ms) {
  const d = new Date(ms);
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
}

const diaDaSemana = (data) => (new Date(paraUtc(data)).getUTCDay() + 6) % 7; // 0 = segunda

export const somarDiasCorridos = (data, n) => deUtc(paraUtc(data) + n * 86400000);

export const util = (data) => CALENDARIO.diasUteis.includes(diaDaSemana(data));

export function proximoUtil(data) {
  while (!util(data)) data = somarDiasCorridos(data, 1);
  return data;
}

// Dia útil `dias` dias úteis depois do próximo dia útil a partir de `inicio`.
export function somar(inicio, dias) {
  let dia = proximoUtil(inicio);
  for (let i = 0; i < dias; i++) dia = proximoUtil(somarDiasCorridos(dia, 1));
  return dia;
}

const dois = (n) => String(n).padStart(2, "0");

// "AAAA-MM-DDTHH:MM:SS" sem fuso, a partir dos componentes.
export function dataHora(data, hora) {
  return `${String(data.ano).padStart(4, "0")}-${dois(data.mes)}-${dois(data.dia)}T${hora}`;
}

export const formatarData = (data) => `${dois(data.dia)}/${dois(data.mes)}/${data.ano}`;

export function aplicarDuracoes(ordenadas, padrao) {
  for (const tarefa of ordenadas) {
    tarefa.duracao = ehResumo(tarefa) ? 0 : padrao;
    tarefa.estimada = true;
  }
}

export function vincularSequencial(ordenadas) {
  const grupos = [ordenadas.filter((t) => !t.pai), ...ordenadas.map((t) => t.filhos)];
  for (const grupo of grupos) {
    for (let i = 1; i < grupo.length; i++) {
      grupo[i].vinculos = [{ predecessora: grupo[i - 1], tipo: FS, lag: 0 }];
    }
  }
}

// Calcula inicio e fim (em dias úteis desde o início do projeto) de cada tarefa.
// Cada tarefa tem três nós: "porta" (restrições recebidas), "inicio" e "fim".
export function programar(ordenadas) {
  const chave = (no, tarefa) => `${no}:${tarefa.uid}`;
  const arestas = new Map(); // nó -> [[nó de origem, atraso]]
  for (const t of ordenadas) {
    for (const no of ["porta", "inicio", "fim"]) arestas.set(chave(no, t), []);
  }
  for (const t of ordenadas) {
    if (ehResumo(t)) {
      for (const f of t.filhos) {
        arestas.get(chave("porta", f)).push([chave("porta", t), 0]);
        arestas.get(chave("inicio", t)).push([chave("inicio", f), 0]);
        arestas.get(chave("fim", t)).push([chave("fim", f), 0]);
      }
    } else {
      arestas.get(chave("inicio", t)).push([chave("porta", t), 0]);
      arestas.get(chave("fim", t)).push([chave("inicio", t), t.duracao]);
    }
    for (const v of t.vinculos) {
      const origem = v.tipo === FS || v.tipo === FF ? "fim" : "inicio";
      const atraso = v.lag - (v.tipo === FF || v.tipo === SF ? t.duracao : 0);
      arestas.get(chave("porta", t)).push([chave(origem, v.predecessora), atraso]);
    }
  }

  // Ordenação topológica (Kahn): um nó só é calculado depois de todas as suas origens.
  const pendentes = new Map();
  const dependentes = new Map();
  for (const [no, entradas] of arestas) {
    pendentes.set(no, entradas.length);
    dependentes.set(no, []);
  }
  for (const [no, entradas] of arestas) {
    for (const [origem] of entradas) dependentes.get(origem).push(no);
  }
  const fila = [...pendentes].filter(([, n]) => n === 0).map(([no]) => no);
  const resumos = new Set(ordenadas.filter(ehResumo).map((t) => t.uid));
  const valores = new Map();
  let calculados = 0;
  while (fila.length) {
    const no = fila.pop();
    calculados++;
    const candidatos = arestas.get(no).map(([origem, atraso]) => valores.get(origem) + atraso);
    const [tipo, uid] = no.split(":");
    valores.set(
      no,
      tipo === "inicio" && resumos.has(Number(uid)) ? Math.min(...candidatos) : Math.max(0, ...candidatos)
    );
    for (const depende of dependentes.get(no)) {
      pendentes.set(depende, pendentes.get(depende) - 1);
      if (pendentes.get(depende) === 0) fila.push(depende);
    }
  }
  if (calculados !== arestas.size) {
    const ciclo = ordenadas
      .filter((t) => !valores.has(chave("fim", t)))
      .map((t) => t.item)
      .join(" -> ");
    throw new ErroEntrada(`Predecessoras circulares: ${ciclo}`);
  }

  for (const t of ordenadas) {
    t.inicio = valores.get(chave("inicio", t));
    t.fim = valores.get(chave("fim", t));
  }
}

export const fimDoProjeto = (ordenadas) => Math.max(...ordenadas.map((t) => t.fim));

// [inicio, fim] como "AAAA-MM-DDTHH:MM:SS" para a tarefa.
export function datas(tarefa, inicio) {
  const { abertura, encerramento } = CALENDARIO;
  if (tarefa.fim > tarefa.inicio) {
    return [
      dataHora(somar(inicio, tarefa.inicio), abertura),
      dataHora(somar(inicio, tarefa.fim - 1), encerramento),
    ];
  }
  const marco = tarefa.inicio
    ? dataHora(somar(inicio, tarefa.inicio - 1), encerramento)
    : dataHora(somar(inicio, 0), abertura);
  return [marco, marco];
}

// Data de término do projeto (dia do último expediente).
export function terminoDoProjeto(ordenadas, inicio) {
  return somar(proximoUtil(inicio), Math.max(fimDoProjeto(ordenadas) - 1, 0));
}
