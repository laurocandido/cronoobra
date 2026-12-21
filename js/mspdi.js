// Geração do XML MSPDI (Microsoft Project). Porte de gerar_mspdi do script Python.
// Valores monetários chegam em centavos inteiros; datas saem sem fuso ("AAAA-MM-DDTHH:MM:SS").

import { CALENDARIO, dataHora, datas, fimDoProjeto, proximoUtil, somar } from "./agenda.js";
import { custo, ehResumo, nivel } from "./eap.js";

const NAMESPACE = "http://schemas.microsoft.com/project";
const FORMATO_DIAS = 7;

// Um nó é [tag, valor] (folha) ou [tag, [nós]] (com filhos).
const no = (tag, valor) => [tag, valor];

const escapar = (texto) =>
  String(texto).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Remove caracteres de controle proibidos em XML 1.0.
const limpar = (texto) => texto.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");

function texto(valor) {
  return typeof valor === "boolean" ? String(Number(valor)) : String(valor);
}

function serializar([tag, conteudo], profundidade = 0, atributos = "") {
  const recuo = "  ".repeat(profundidade);
  if (Array.isArray(conteudo)) {
    if (conteudo.length === 0) return `${recuo}<${tag}${atributos} />\n`;
    const filhos = conteudo.map((filho) => serializar(filho, profundidade + 1)).join("");
    return `${recuo}<${tag}${atributos}>\n${filhos}${recuo}</${tag}>\n`;
  }
  return `${recuo}<${tag}${atributos}>${escapar(limpar(texto(conteudo)))}</${tag}>\n`;
}

function duracaoXml(dias) {
  const total = dias * CALENDARIO.minutosPorDia;
  return `PT${Math.floor(total / 60)}H${total % 60}M0S`;
}

function turnosXml() {
  const hora = ([h, m]) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
  return no(
    "WorkingTimes",
    CALENDARIO.turnos.map(([de, ate]) =>
      no("WorkingTime", [no("FromTime", hora(de)), no("ToTime", hora(ate))])
    )
  );
}

function calendarioXml() {
  const dias = [];
  for (let tipoDia = 1; tipoDia <= 7; tipoDia++) {
    const diaPython = (tipoDia + 5) % 7; // MSPDI: 1 = domingo; 0 = segunda
    const util = CALENDARIO.diasUteis.includes(diaPython);
    const filhos = [no("DayType", tipoDia), no("DayWorking", util)];
    if (util) filhos.push(turnosXml());
    dias.push(no("WeekDay", filhos));
  }
  return no("Calendars", [
    no("Calendar", [
      no("UID", 1),
      no("Name", "Padrão"),
      no("IsBaseCalendar", true),
      no("BaseCalendarUID", -1),
      no("WeekDays", dias),
    ]),
  ]);
}

// ordenadas: tarefas já agendadas; nome: nome do projeto; inicio: { ano, mes, dia }.
export function gerarMspdi(ordenadas, nome, inicioEscolhido) {
  const inicio = proximoUtil(inicioEscolhido);
  const { abertura, encerramento, minutosPorDia, diasUteis } = CALENDARIO;
  const fimProjeto = fimDoProjeto(ordenadas);

  const projeto = [
    no("SaveVersion", 14),
    no("Name", `${nome}.xml`),
    no("Title", nome),
    no("ScheduleFromStart", true),
    no("StartDate", dataHora(inicio, abertura)),
    no("FinishDate", dataHora(somar(inicio, Math.max(fimProjeto - 1, 0)), encerramento)),
    no("CurrencyDigits", 2),
    no("CurrencySymbol", "R$"),
    no("CurrencyCode", "BRL"),
    no("CurrencySymbolPosition", 2),
    no("CalendarUID", 1),
    no("DefaultStartTime", abertura),
    no("DefaultFinishTime", encerramento),
    no("MinutesPerDay", minutosPorDia),
    no("MinutesPerWeek", minutosPorDia * diasUteis.length),
    no("DaysPerMonth", 20),
    no("DurationFormat", FORMATO_DIAS),
    no("NewTasksAreManual", false),
    calendarioXml(),
  ];

  const contadores = new Map();
  const raizes = ordenadas.filter((t) => !t.pai);
  const tarefas = ordenadas.map((tarefa) => {
    const codigoPai = tarefa.pai ? tarefa.pai.item : "";
    const irmaos = tarefa.pai ? tarefa.pai.filhos : raizes;
    const posicao = irmaos.indexOf(tarefa) + 1;
    const prefixo = contadores.get(codigoPai);
    contadores.set(tarefa.item, prefixo ? `${prefixo}.${posicao}` : String(posicao));

    const [comeco, termino] = datas(tarefa, inicio);
    const resumo = ehResumo(tarefa);
    const filhos = [
      no("UID", tarefa.uid),
      no("ID", tarefa.uid),
      no("Name", tarefa.nome),
      no("Active", true),
      no("Manual", false),
      no("Type", 1),
      no("IsNull", false),
      no("WBS", tarefa.item),
      no("OutlineNumber", contadores.get(tarefa.item)),
      no("OutlineLevel", nivel(tarefa)),
      no("Priority", 500),
      no("Start", comeco),
      no("Finish", termino),
      no("Duration", duracaoXml(tarefa.fim - tarefa.inicio)),
      no("DurationFormat", FORMATO_DIAS),
      no("Work", "PT0H0M0S"),
      no("EffortDriven", false),
      no("Estimated", false), // 0 evita o "?" nas durações do MS Project / ProjectLibre
      no("Milestone", !resumo && tarefa.duracao === 0),
      no("Summary", resumo),
      no("FixedCost", resumo ? 0 : custo(tarefa)),
      no("FixedCostAccrual", 3),
      no("Cost", custo(tarefa)),
      no("ConstraintType", 0),
      no("CalendarUID", -1),
    ];
    for (const v of tarefa.vinculos) {
      filhos.push(
        no("PredecessorLink", [
          no("PredecessorUID", v.predecessora.uid),
          no("Type", v.tipo),
          no("CrossProject", false),
          no("LinkLag", v.lag * minutosPorDia * 10),
          no("LagFormat", FORMATO_DIAS),
        ])
      );
    }
    return no("Task", filhos);
  });

  projeto.push(no("Tasks", tarefas), no("Resources", []), no("Assignments", []));
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    serializar(["Project", projeto], 0, ` xmlns="${NAMESPACE}"`)
  );
}
