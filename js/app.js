const status = document.getElementById("status");

if (window.XLSX) {
  status.textContent = `Pronto. SheetJS ${window.XLSX.version} carregado.`;
  console.log("SheetJS carregado:", window.XLSX.version);
} else {
  status.textContent = "Erro: SheetJS não carregou.";
  console.error("window.XLSX indefinido");
}
