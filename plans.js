const get = id => document.getElementById(id);
const user = StroiSession.user();
const provider = ["company","professional"].includes(user?.role);
const money = cents => (cents/100).toLocaleString("bg-BG",{minimumFractionDigits:2}) + " €";
const date = value => new Date(value).toLocaleString("bg-BG",{dateStyle:"medium",timeStyle:"short"});
let account, offers, selected, saving = false;
let role = provider ? user.role : "professional";
const dialog = document.querySelector("dialog");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function reveal(element) {
  if (reducedMotion.matches) return;
  element.animate([{opacity:.35,transform:"translateY(6px)"},{opacity:1,transform:"none"}],
    {duration:250,easing:"ease-out"});
}

async function request(path, body) {
  const response = await StroiSession.request(path, body ? {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
  } : {});
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message || "Провери връзката и влез отново в профила си.");
  return data;
}

function action(offer, label) {
  if (!user) {
    if (offer?.role) return '<button data-try>Изпробвай ' + offer.name + '</button>';
    if (offer) return "";
    return '<a class="cta" href="professional-signup.html' + (role === "company" ? "?role=company" : "") + '">Създай профил →</a>';
  }
  if (offer?.role && role !== user.role) return '<button data-try>Изпробвай ' + offer.name + '</button>';
  if (!account || role !== user.role) return "";
  if (!offer) return account.end ? "Безплатен след изтичане" : "Текущ план";
  const until = offer.role ? account.end : account.boostEnd;
  if (until) return '<small>Активно до ' + date(until) + '</small>';
  return `<button data-code="${offer.code}">${label}</button>`;
}

function showExample(paid) {
  const offer = offers.find(o => o.role === role);
  const capacity = paid ? offer.limit : role === "company" ? 10 : 5;
  const isFirm = role === "company";
  const used = isFirm ? 10 : 5;
  document.querySelectorAll("[data-preview]").forEach(button => {
    button.setAttribute("aria-pressed", String((button.dataset.preview === "paid") === paid));
  });
  get("example").innerHTML = `
    <div class="sample-name"><b>${isFirm ? "Строй Пример ООД" : "Иван Петров"}</b>
      <span>${paid ? offer.name : "Free"}</span></div>
    <div class="sample-grid">
      <div><small>Портфолио</small><b>${used} от ${capacity} проекта</b>
        <progress value="${used}" max="${capacity}"></progress>
        <small>${paid ? "Още " + (capacity - used) + " свободни места" : "Достигнат лимит"}</small></div>
      <div><small>Запитвания</small><b>${paid ? "18 за 6 месеца" : "Без статистика"}</b>
        ${paid ? '<div class="spark" aria-hidden="true">' + [2,3,1,5,3,4].map(n=>'<i style="height:'+n*6+'px"></i>').join("") + '</div>' : "<small>Продължаваш да получаваш запитвания.</small>"}</div>
      <div><small>Видимост</small><b>${paid ? offer.boostDays + " дни промотиране" : "Стандартна"}</b>
        <small>${paid ? "С етикет „Промотирано“" : "Без включено промотиране"}</small></div>
    </div>`;
}

function compare(offer, limit) {
  get("comparison").hidden = false;
  const rows = [
    ["Проекти", limit, offer.limit],
    ["Статистика", "Няма", "6 месеца"],
    ["Включено промотиране", "Няма", offer.boostDays + " дни"],
    ["Комисиона", "0%", "0%"],
    ["Цена за 30 дни", "0 €", money(offer.cents)]
  ];
  get("features").innerHTML = `<thead><tr><th scope="col">Сравнение</th><th scope="col">Free</th><th scope="col">${offer.name}</th></tr></thead>
    <tbody>${rows.map(([name,free,paid])=>`<tr><th scope="row">${name}</th><td>${free}</td><td>${paid}</td></tr>`).join("")}</tbody>`;
  document.querySelector('[data-preview="paid"]').textContent = offer.name;
  showExample(Boolean(account?.end && role === user?.role));
  get("take-plan").innerHTML = !user
    ? '<a href="login.html">Вход</a> или ' + action(null)
    : role !== user.role ? "Този план е за " + (role === "company" ? "фирми." : "майстори.")
    : account.end ? '<a href="professional-dashboard.html#statistics">Виж моята статистика →</a>'
    : action(offer, "Вземи " + offer.name);
}

function setCatalog(open) {
  get("catalog").hidden = !open;
  get("compare-toggle").setAttribute("aria-expanded", String(open));
  get("compare-toggle").textContent = open ? "Скрий сравнението" : "Сравни плановете";
}

get("compare-toggle").addEventListener("click", () => {
  setCatalog(get("catalog").hidden);
  if (!get("catalog").hidden) reveal(get("catalog"));
});

function renderMembership() {
  const panel = get("account");
  const plan = offers.find(o => o.name === account.plan);
  const title = plan ? "Моят абонамент" : "Избери абонамент";
  document.title = title + " · StroiHub";
  document.querySelector(".intro h1").textContent = title;
  document.querySelector(".intro p").hidden = Boolean(plan);
  if (get("compare-toggle").hidden || !plan) setCatalog(!plan);
  get("compare-toggle").hidden = !plan;
  panel.hidden = false;
  const fields = [
    ["Портфолио", account.projects + " от " + account.limit + " проекта"],
    ["Промотиране", account.boostEnd ? "До " + date(account.boostEnd) : "Няма активно"],
  ];
  if (plan) {
    const start = new Date(account.end);
    start.setUTCDate(start.getUTCDate() - plan.days);
    fields.unshift(["Активиран на",date(start)], ["Валиден до",date(account.end)],
      ["Примерна цена",money(plan.cents) + " за " + plan.days + " дни"]);
    fields.push(["Включено промотиране", plan.boostDays + " дни"]);
  }
  panel.innerHTML = `<div class="plan-summary"><h2></h2><strong>${account.plan}</strong></div>
    <dl class="plan-facts">${fields.map(([name,value])=>`<div><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl>
    <p>Публичен профил, услуги, отзиви и оферти без комисиона.</p>
    ${plan ? "<p>Включени са значка " + plan.name + " и статистика за запитванията и любимите. След изтичане се връщаш към Free без автоматично подновяване.</p>" : ""}
    ${account.temporary ? "<p>Промените в тази сесия се губят при изход.</p>" : ""}
    ${plan ? '<div class="plan-actions"><a class="cta" href="professional-dashboard.html#statistics">Виж статистиката →</a><button id="cancel-plan" data-code="cancel" aria-haspopup="dialog">Откажи абонамента</button></div>' : ""}`;
  panel.querySelector("h2").textContent = account.name;
}

function render() {
  const offer = offers.find(o => o.role === role);
  const limit = role === "company" ? 10 : 5;
  document.querySelectorAll("[data-role]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.role === role)));
  get("options").innerHTML = `
    <article><h2>Free</h2><strong>0 €</strong><small> без срок</small>
      <ul><li>Публичен профил и услуги</li><li>Получаване на запитвания и изпращане на оферти</li><li>Отзиви и оценки</li><li>До ${limit} проекта в портфолиото</li></ul>
      <div class="action">${action(null)}</div>
    </article>
    <article class="premium"><h2>${offer.name}</h2><strong>${money(offer.cents)}</strong><small> / 30 дни</small>
      <ul><li>Всичко от Free</li><li>До ${offer.limit} проекта в портфолиото</li><li>Статистика за запитванията и любимите</li><li>${offer.boostDays} дни включено промотиране</li></ul>
      <div class="action">${action(offer, "Вземи " + offer.name)}</div>
    </article>`;
  compare(offer, limit);
  get("boosts").innerHTML = offers.filter(o => !o.role).map(o =>
    `<div><b>${o.name}</b><strong>${money(o.cents)}</strong>${action(o,"Промотирай")}</div>`).join("");
  if (!account) return;
  renderMembership();
  get("history").hidden = !account.history.length;
  get("history").innerHTML = "<h2>Последни поръчки</h2>" + account.history.map(order => {
    const item = offers.find(o=>o.code===order.code);
    const status = order.cancelledAt ? " · Прекратен на " + date(order.cancelledAt) : "";
    return `<p class="row"><span>${date(order.start)} · ${item.role ? "" : "Промотиране "}${item.name}${status}</span><b>${money(order.cents)}</b></p>`;
  }).join("");
}

document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || !offers || saving || (provider && !account)) return;
  if (button.hasAttribute("data-try") || button.dataset.preview) {
    showExample(button.dataset.preview !== "free");
    reveal(get("example"));
    if (button.hasAttribute("data-try")) {
      document.querySelector('[data-preview="paid"]').focus({preventScroll:true});
      get("comparison").scrollIntoView({block:"start"});
    }
    return;
  }
  if (button.dataset.role) {
    if (role === button.dataset.role) return;
    role = button.dataset.role;
    render();
    reveal(get("options"));
    reveal(get("comparison"));
  }
  if (!button.dataset.code) return;
  const cancelling = button.dataset.code === "cancel";
  selected = cancelling ? {code:"cancel"} : offers.find(o=>o.code===button.dataset.code);
  dialog.classList.toggle("cancelling", cancelling);
  dialog.querySelector(".demo").textContent = cancelling ? "Моят абонамент" : "Примерна поръчка";
  dialog.querySelector('[value="cancel"]').textContent = cancelling ? "Запази плана" : "Отказ";
  dialog.querySelector('[value="confirm"]').textContent = cancelling ? "Прекрати" : "Активирай";
  get("payment-note").hidden = cancelling;
  if (cancelling) {
    get("confirm-title").textContent = "Да прекратиш " + account.plan + "?";
    get("summary").textContent = "Връщаш се веднага към Free с лимит от " + (account.role === "company" ? 10 : 5) +
      " проекта. Запазваш публикуваните проекти и отделно активираните промоции. Статистиката и промотирането от плана спират.";
  } else {
    get("confirm-title").textContent = (selected.role ? selected.name : "Промотиране") + " · " + money(selected.cents);
    get("summary").textContent = selected.role
      ? "Активираш план за 30 дни. Получаваш " + selected.boostDays + " дни промотиране, които се добавят към текущия срок."
      : "Профилът ще бъде промотиран за " + selected.name + " от момента на потвърждение.";
  }
  dialog.returnValue = "";
  dialog.showModal();
});
dialog.addEventListener("close", async () => {
  if (dialog.returnValue !== "confirm" || saving) return;
  saving = true;
  const notice = get("notice");
  const cancelling = selected.code === "cancel";
  notice.textContent = cancelling ? "Прекратяване…" : "Активиране…";
  try {
    account = await request("/api/account/plan",{code:selected.code,revision:account.revision});
    if (selected.role) {
      sessionStorage.setItem("stroihub_activated_plan",account.plan);
      location.replace("index.html");
      return;
    }
    if (cancelling) role = account.role;
    render();
    notice.textContent = cancelling ? "Абонаментът е прекратен. Вече използваш Free." : "Промотирането е активно. Няма реално плащане.";
  } catch (e) {
    notice.textContent = e.message;
  } finally { saving = false; }
  notice.scrollIntoView({block:"center"});
});

async function initPlans() {
  if (user) {
    get("back").href = (provider ? "professional" : user.role === "admin" ? "admin" : "client") + "-dashboard.html";
    get("back").textContent = "Моят панел →";
  }
  try {
    offers = await request("/api/plans");
    if (provider) account = await request("/api/account/plan");
    get("notice").textContent = "";
    render();
  } catch (e) { get("notice").textContent = e.message; }
}
initPlans();
