function offset(months, days = 0) {
  const today = new Date();
  const d = new Date(today.getFullYear(), today.getMonth() + months, 1, 12);
  const last = new Date(d.getFullYear(), d.getMonth()+1, 0).getDate();
  d.setDate(Math.min(today.getDate(), last) + days);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}

const key = "stroihub_demo_visit_georgi";
const periods = [
  ["fast", "Спешно до 24 ч."],
  ["today", "Днес по уговорка"],
  ["tomorrow", "Утре"],
  ["soon", "От вдругиден до един месец"],
  ["month", "От един до три месеца"],
  ["later", "След 3 месеца или повече"]
];
const weekdays = ["Пн","Вт","Ср","Чт","Пт","Сб","Нд"];
function accepts(offer, date) {
  if (offer.paused || date < offer.from) return false;
  const day = (new Date(date+"T12:00").getDay()+6)%7;
  if (offer["day"+day] === false) return false;
  const period = date === offset(0) ? "today" : date === offset(0,1) ? "tomorrow"
    : date < offset(1) ? "soon" : date < offset(3) ? "month" : "later";
  return offer[period] !== false;
}

function readOffer() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (typeof saved?.fast === "boolean" && /^\d{4}-\d{2}-\d{2}$/.test(saved.from)) {
      return {...saved, from:saved.from < offset(0) ? offset(0) : saved.from};
    }
  } catch { /* Use the sample schedule if browser storage is unavailable. */ }
  return {fast:true, today:false, from:offset(0)};
}

export function setupProfile() {
  loadStyle();
  const panel = document.createElement("div");
  panel.className = "visit visit-profile";
  panel.innerHTML = `
    <h3>Посещения при клиенти</h3>
    <p class="visit-demo-note">Примерен профил на Георги Димитров · Промените важат само в този браузър.</p>
    <label class="visit-pause">
      <span>В отпуск съм<small>Спри временно всички посещения, без да губиш настройките си.</small></span>
      <input type="checkbox" name="paused" role="switch">
    </label>
    <fieldset>
      <div class="visit-grid">
        <div>
          <h4 id="visit-period-title">За кога приемам заявки</h4>
          <div class="visit-periods" role="group" aria-labelledby="visit-period-title">
            ${periods.map(([name,title]) => `<label>${title}<input type="checkbox" name="${name}" role="switch"></label>`).join("")}
          </div>
          <p>Сроковете се броят от днес. Ако датата е точно след един или три месеца, важи срокът, който започва тогава.</p>
        </div>
        <div class="visit-plan">
          <h4>Планирани посещения</h4>
          <label>Начална дата<input name="from" type="date" required></label>
          <span>Работни дни</span>
          <div class="visit-days" role="group" aria-label="Работни дни за планирани посещения">
            ${weekdays.map((day,i) => `<label><input type="checkbox" name="day${i}"><span>${day}</span></label>`).join("")}
          </div>
          <p>Началната дата и работните дни важат само за планирани посещения.</p>
        </div>
      </div>
    </fieldset>
    <p role="status"></p>
    <a href="index.html?timing=demo#professionals">Виж резултатите като клиент →</a>`;
  document.querySelector("#profile-settings .section-title").after(panel);
  const switches = panel.querySelectorAll("input[type=checkbox]");
  const start = panel.querySelector("input[type=date]");
  const settings = panel.querySelector("fieldset");
  const status = panel.querySelector("[role=status]");
  start.min = offset(0);
  function sync() {
    const offer = readOffer();
    for (const input of switches) {
      input.checked = offer[input.name] ?? (input.name !== "paused");
    }
    settings.disabled = Boolean(offer.paused);
    start.value = offer.from;
  }
  sync();
  panel.onchange = event => {
    if (event.target === start && !start.reportValidity()) {
      sync();
      status.textContent = "Избери днешна или бъдеща дата.";
      return;
    }
    const offer = readOffer();
    if (event.target === start) offer.from = start.value;
    else offer[event.target.name] = event.target.checked;
    try {
      localStorage.setItem(key, JSON.stringify(offer));
      sync();
      status.textContent = "Настройките са запазени в този браузър.";
    } catch {
      sync();
      status.textContent = "Браузърът не позволи запазване на настройките.";
    }
  };
  window.addEventListener("pageshow", sync);
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) sync();
  });
}

function loadStyle() {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "timing-preview.css?v=profile2";
  document.head.append(css);
}

export function setup(refresh) {
  loadStyle();
  const panel = document.createElement("div");
  panel.className = "visit";
  panel.innerHTML = `
    <div class="visit-head"><strong>Кога да дойде майсторът?</strong>
    </div>
    <div class="visit-options" role="group" aria-label="Първо посещение">
      <button data-when="any">Без значение</button>
      <button data-when="urgent"><svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 1 3 14h7l-1 9 12-14h-8z"/></svg>Спешно до 24 ч.</button>
      <button data-when="tomorrow">Утре</button>
      <button data-when="1">След 1 месец</button>
      <button data-when="3">След 3 месеца</button>
      <input type="date" aria-label="Избери конкретна дата">
    </div>
    <p role="status"></p>
`;
  document.querySelector(".company-filter").before(panel);
  const date = panel.querySelector("input[type=date]");
  const buttons = panel.querySelectorAll("[data-when]");
  const example = "Георги Димитров";
  const format = iso => new Date(iso+"T12:00").toLocaleDateString("bg-BG",{day:"numeric",month:"long",year:"numeric"});
  date.min = offset(0);
  let mode;
  function select(value) {
    mode = value;
    buttons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.when === mode)));
    if (mode !== "custom") date.value = mode === "tomorrow" ? offset(0,1)
      : ["1","3"].includes(mode) ? offset(Number(mode)) : "";
    panel.querySelector("[role=status]").textContent = "Примерни данни · " + (mode === "urgent"
      ? "Майсторът потвърждава часа на посещението. Срокът за ремонта се уговаря отделно."
      : date.value ? "Желано посещение на " + format(date.value) + ". Очаква се потвърждение от майстора."
      : "Избери срок за първо посещение или конкретна дата.");
  }
  select("urgent");
  buttons.forEach(b => b.onclick = () => { select(b.dataset.when); refresh(); });
  date.onchange = () => {
    if (!date.reportValidity()) return;
    select(date.value ? "custom" : "any");
    refresh();
  };
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) refresh();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) refresh();
  });
  // Simulated offers are restricted to sample accounts.
  function offer(pro) {
    if (pro.name === example) return readOffer();
    const group = Array.from(pro.name).reduce((sum,c) => sum + c.charCodeAt(0),0) % 4;
    return {fast:group === 0, from:[offset(0,1),offset(0,7),offset(1),offset(3)][group]};
  }
  return {
    filter(list) {
      return list.filter(p => {
        if (!p.isDemo) return false;
        const schedule = offer(p);
        if (schedule.paused) return false;
        return mode === "any" || (mode === "urgent" ? schedule.fast : accepts(schedule,date.value));
      })
        .sort((a,b) => Number(b.name === example) - Number(a.name === example));
    },
    decorate(identity, pro) {
      const badge = document.createElement("span");
      badge.className = "visit-badge";
      const {fast} = offer(pro);
      if (!date.value && !fast) return;
      badge.textContent = date.value ? "Посещение на " + format(date.value)
        : "Спешно посещение до 24 ч.";
      identity.append(badge);
    }
  };
}
