const form = document.querySelector("#report-form");
const result = document.querySelector("#report-result");
const params = new URLSearchParams(location.search);
form.elements.target.value = (params.get("target") || "").slice(0,500);
if (params.has("review")) form.elements.reason.value = "Отзив";
const details = form.elements.details;
function updateCount() {
  document.querySelector("#report-count").textContent = details.value.length + " / " + details.maxLength;
}
details.addEventListener("input", updateCount);
window.addEventListener("pageshow", updateCount);
form.addEventListener("submit", async event => {
  event.preventDefault();
  const button = form.querySelector("button");
  if (button.disabled) return;
  button.querySelector("span").textContent = "Изпращане…";
  result.textContent = "";
  button.disabled = true;
  try {
    const data = Object.fromEntries(new FormData(form));
    data.goodFaith = form.elements.goodFaith.checked;
    const response = await fetch("/api/reports", {
      method:"POST", headers:{"Content-Type":"application/json","X-StroiHub":"1"},
      body:JSON.stringify(data)
    });
    const body = await response.json().catch(() => null);
    if (response.status === 429) {
      result.textContent = "Изчакай една минута, преди да опиташ отново.";
      return;
    }
    if (!body) throw new Error();
    if (!response.ok) {
      result.textContent = body.message || "Сигналът не е записан.";
      return;
    }
    form.hidden = true;
    document.querySelector(".report-success").hidden = false;
    document.querySelector("#report-again").hidden = false;
    result.textContent = body.temporary
      ? "Сигналът е симулиран само в тази сесия. За истински проблем пиши на екипа."
      : "Сигналът е записан за преглед. Запази номера му — " + body.id;
    result.focus();
  } catch {
    result.textContent = "Не успяхме да потвърдим записа. Опитай отново по-късно.";
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "Подай сигнал";
  }
});
