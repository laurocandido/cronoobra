import { ErroEntrada, lerOrcamento } from "./leitor.js";

const status =document.getElementById("status");
const formulario = document.getElementById("formulario");
const campoArquivo = document.getElementById("arquivo");
const campoInicio = document.getElementById("inicio");
const campoDuracao = document.getElementById("duracao");
const infoArquivo = document.getElementById("info-arquivo");
const mensagem = document.getElementById("mensagem");

if (window.XLSX) {
  status.textContent = `Pronto. SheetJS ${window.XLSX.version} carregado.`;
} else {
  status.textContent = "Erro: SheetJS não carregou.";
}

function formatarTamanho(bytes) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function mostrar(texto, tipo) {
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
    const { linhas, avisos } = lerOrcamento(await arquivo.arrayBuffer());
    console.log({ arquivo: arquivo.name, inicio, duracao });
    console.table(linhas);
    avisos.forEach((aviso) => console.warn(`AVISO: ${aviso}`));
    const sufixo = avisos.length ? ` (${avisos.length} aviso(s) no console)` : "";
    mostrar(`${linhas.length} linhas de orçamento lidas${sufixo}.`, "ok");
  } catch (erro) {
    if (!(erro instanceof ErroEntrada)) console.error(erro);
    mostrar(
      erro instanceof ErroEntrada ? `Erro: ${erro.message}` : "Erro inesperado ao ler a planilha.",
      "erro"
    );
  }
});
