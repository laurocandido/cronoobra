// Leitura da planilha de orçamento. Porte de ler_orcamento do script Python.
// Valores monetários saem em centavos inteiros.

export class ErroEntrada extends Error {}

const COLUNAS = ["item", "descricao", "unidade", "quantidade", "valor total"];
const LINHAS_DE_CABECALHO = 20;
const NUMERO = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

export function normalizar(texto) {
  const base = texto ? String(texto) : "";
  return base.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

export function lerItem(celula) {
  const texto = celula === null || celula === undefined ? "" : String(celula);
  return texto.trim().replace(/\.+$/, "");
}

// Número em formato BR ou numérico. Retorna número (float) ou null.
export function lerNumero(celula, contexto) {
  if (celula === null || celula === undefined || celula === "") return null;
  if (typeof celula === "number") return celula;
  let texto = String(celula).replace("R$", "").replace(/\u00a0/g, "").replace(/ /g, "");
  if (texto.includes(",") || /^[+-]?[1-9]\d{0,2}(\.\d{3})+$/.test(texto)) {
    texto = texto.replace(/\./g, "").replace(",", ".");
  }
  if (!NUMERO.test(texto)) {
    throw new ErroEntrada(`${contexto}: número inválido ${JSON.stringify(celula)}`);
  }
  return Number(texto);
}

export function paraCentavos(valor) {
  return valor === null ? null : Math.round(valor * 100);
}

function textoDe(celula) {
  return celula ? String(celula).trim() : "";
}

// Recebe as linhas da planilha (matriz) e devolve { linhas, avisos }.
export function lerLinhas(matriz) {
  const avisos = [];
  let indice = -1;
  let colunas = null;
  for (let i = 0; i < Math.min(matriz.length, LINHAS_DE_CABECALHO); i++) {
    const cabecalho = matriz[i].map(normalizar);
    if (COLUNAS.every((nome) => cabecalho.includes(nome))) {
      colunas = Object.fromEntries(COLUNAS.map((nome) => [nome, cabecalho.indexOf(nome)]));
      indice = i;
      break;
    }
  }
  if (!colunas) {
    throw new ErroEntrada(
      "Cabeçalho não encontrado. Colunas esperadas: Item, Descrição, Unidade, Quantidade, Valor Total"
    );
  }

  const linhas = [];
  const vistos = new Set();
  for (let i = indice + 1; i < matriz.length; i++) {
    const numero = i + 1;
    const linha = matriz[i];
    const dado = (nome) => (colunas[nome] < linha.length ? linha[colunas[nome]] : null);
    const item = lerItem(dado("item"));
    const nome = textoDe(dado("descricao"));
    if (!item) {
      if (nome) avisos.push(`linha ${numero} sem Item ignorada: ${nome}`);
      continue;
    }
    if (!item.split(".").every((parte) => /^\d+$/.test(parte))) {
      throw new ErroEntrada(`linha ${numero}: Item inválido ${JSON.stringify(item)}`);
    }
    if (vistos.has(item)) {
      throw new ErroEntrada(
        `linha ${numero}: Item ${item} repetido. ` +
          "Formate a coluna Item como Texto para preservar códigos como 1.10."
      );
    }
    if (!nome) throw new ErroEntrada(`linha ${numero}: Item ${item} sem Descrição`);
    vistos.add(item);
    const contexto = `linha ${numero}`;
    linhas.push({
      numero,
      item,
      nome,
      valor: paraCentavos(lerNumero(dado("valor total"), contexto)),
      unidade: textoDe(dado("unidade")),
      quantidade: lerNumero(dado("quantidade"), contexto),
    });
  }

  if (linhas.length === 0) throw new ErroEntrada("Nenhuma linha de orçamento encontrada");
  return { linhas, avisos };
}

// Lê um ArrayBuffer .xlsx com SheetJS (window.XLSX) e devolve { linhas, avisos }.
export function lerOrcamento(buffer, XLSX = window.XLSX) {
  const bytes = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (bytes.length < 2 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    // .xlsx é um zip (começa com "PK"); o SheetJS aceitaria texto puro como CSV.
    throw new ErroEntrada("Não foi possível ler o arquivo. Ele é um .xlsx válido?");
  }
  let planilha;
  try {
    const livro = XLSX.read(buffer, { type: "array" });
    planilha = livro.Sheets[livro.SheetNames[0]];
  } catch {
    throw new ErroEntrada("Não foi possível ler o arquivo. Ele é um .xlsx válido?");
  }
  if (!planilha) throw new ErroEntrada("A planilha não tem nenhuma aba.");
  const matriz = XLSX.utils.sheet_to_json(planilha, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: true,
  });
  return lerLinhas(matriz);
}
