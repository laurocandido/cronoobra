import { ErroEntrada, lerOrcamento } from "./leitor.js";
import { custo, custoTotal, ehResumo, formatarReais, montarEap } from "./eap.js";
import {
  aplicarDuracoes,
  datas,
  fimDoProjeto,
  formatarData,
  programar,
  proximoUtil,
  terminoDoProjeto,
  vincularSequencial,
} from "./agenda.js";

import { gerarMspdi } from "./mspdi.js";

// "orcamento_galpao_ficticio.xlsx" -> "cronograma_galpao_ficticio"
const nomeDoProjeto = (nomeArquivo) =>
  "cronograma_" + nomeArquivo.replace(/\.xlsx$/i, "").replace(/^orcamento[_ -]*/i, "");

const escaparHtml = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// "AAAA-MM-DDTHH:MM:SS" -> "dd/mm/aaaa"
const dataIso = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const status = document.getElementById("status");
const formulario = document.getElementById("formulario");
const campoArquivo = document.getElementById("arquivo");
const campoInicio = document.getElementById("inicio");
const campoDuracao = document.getElementById("duracao");
const infoArquivo = document.getElementById("info-arquivo");
const mensagem = document.getElementById("mensagem");
const resumo = document.getElementById("resumo");

// O aviso só aparece se a biblioteca falhar; quando carrega, fica oculto.
if (!window.XLSX) {
  status.textContent = "Erro: a biblioteca de leitura de planilhas (SheetJS) não carregou. Recarregue a página.";
  status.hidden = false;
}

function formatarTamanho(bytes) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function mostrar(texto, tipo) {
  resumo.innerHTML = "";
  mensagem.textContent = texto;
  mensagem.className = tipo || "";
}

// Converte "dd/mm/aaaa" em { ano, mes, dia }, sem fuso. Retorna null se inválida.
function lerData(texto) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const ano = Number(m[3]);
  const conferencia = new Date(ano, mes - 1, dia);
  if (
    conferencia.getFullYear() !== ano ||
    conferencia.getMonth() !== mes - 1 ||
    conferencia.getDate() !== dia
  ) {
    return null;
  }
  return { ano, mes, dia };
}

campoArquivo.addEventListener("change", () => {
  const arquivo = campoArquivo.files[0];
  infoArquivo.textContent = arquivo
    ? `${arquivo.name} (${formatarTamanho(arquivo.size)})`
    : "";
  mostrar("");
});

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const arquivo = campoArquivo.files[0];
  if (!arquivo) return mostrar("Escolha a planilha .xlsx.", "erro");
  if (!arquivo.name.toLowerCase().endsWith(".xlsx")) {
    return mostrar("O arquivo precisa ser .xlsx.", "erro");
  }
  const inicio = lerData(campoInicio.value);
  if (!inicio) return mostrar("Data de início inválida. Use dd/mm/aaaa.", "erro");
  const textoDuracao = campoDuracao.value.trim();
  const duracao = Number(textoDuracao);
  if (textoDuracao === "" || !Number.isInteger(duracao) || duracao < 0) {
    return mostrar("A duração padrão deve ser um número inteiro, 0 ou maior.", "erro");
  }
  try {
    const lido = lerOrcamento(await arquivo.arrayBuffer());
    const { ordenadas, avisos: avisosEap } = montarEap(lido.linhas);
    const avisos = [...lido.avisos, ...avisosEap];
    console.log({ arquivo: arquivo.name, inicio, duracao });
    avisos.forEach((aviso) => console.warn(`AVISO: ${aviso}`));
    mostrar(`${lido.linhas.length} linhas de orçamento lidas.`, "ok");

    aplicarDuracoes(ordenadas, duracao);
    vincularSequencial(ordenadas);
    programar(ordenadas);

    const folhas = ordenadas.filter((t) => !ehResumo(t)).length;
    const termino = terminoDoProjeto(ordenadas, inicio);
    const linhasTabela = ordenadas
      .map((t) => {
        const [comeco, fim] = datas(t, proximoUtil(inicio));
        return (
          `<tr class="${ehResumo(t) ? "resumo" : ""}"><td>${escaparHtml(t.item)}</td>` +
          `<td>${escaparHtml(t.nome)}</td><td>${dataIso(comeco)}</td><td>${dataIso(fim)}</td>` +
          `<td class="num">${formatarReais(custo(t))}</td></tr>`
        );
      })
      .join("");
    const listaAvisos = avisos.length
      ? `<div id="avisos"><h2>Avisos (${avisos.length})</h2><ul>${avisos
          .map((a) => `<li>${escaparHtml(a)}</li>`)
          .join("")}</ul></div>`
      : "";
    resumo.innerHTML =
      `<h2>Resumo</h2><ul id="indicadores">` +
      `<li><strong id="n-tarefas">${ordenadas.length}</strong> tarefas</li>` +
      `<li><strong id="folhas">${folhas}</strong> folhas</li>` +
      `<li><strong id="dias-uteis">${fimDoProjeto(ordenadas)}</strong> dias úteis</li>` +
      `<li><strong id="termino">${formatarData(termino)}</strong> término</li>` +
      `<li><strong id="custo-total">${formatarReais(custoTotal(ordenadas))}</strong> custo total</li></ul>` +
      listaAvisos +
      `<button type="button" id="baixar-xml">Baixar cronograma (.xml)</button>` +
      `<h2>Tarefas</h2><div class="rolagem"><table id="tabela"><thead><tr><th>Item</th><th>Tarefa</th>` +
      `<th>Início</th><th>Fim</th><th>Custo</th></tr></thead><tbody>${linhasTabela}</tbody></table></div>` +
      `<details><summary>Prévia do XML</summary><textarea id="xml-previa" readonly rows="12"></textarea></details>`;
    const xml = gerarMspdi(ordenadas, nomeDoProjeto(arquivo.name), inicio);
    document.getElementById("xml-previa").value = xml;

    document.getElementById("baixar-xml").addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${nomeDoProjeto(arquivo.name)}.xml`;
      link.click();
      URL.revokeObjectURL(url);
    });
  } catch (erro) {
    if (!(erro instanceof ErroEntrada)) console.error(erro);
    mostrar(
      erro instanceof ErroEntrada ? `Erro: ${erro.message}` : "Erro inesperado ao ler a planilha.",
      "erro"
    );
  }
});
