document.querySelector("#clear-preferences").addEventListener("click", () => {
  const status = document.querySelector("#cleared");
  try {
    for (const key of Object.keys(localStorage)) {
      if (/^stroihub_(professional|client)_dashboard_.+_profile$/.test(key)) localStorage.removeItem(key);
    }
    status.textContent = "Настройките за известия са изчистени. Презареди отворените профили.";
  } catch { status.textContent = "Браузърът не разрешава достъп до настройките."; }
});
