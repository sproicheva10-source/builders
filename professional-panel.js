const professionalWorkspace = (() => {
  const get = selector => document.querySelector(selector);
  const symbols = new Map([
    ["Боядисване", "M4 3h12a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM17 6h3a1 1 0 0 1 1 1v3l-10 3v2M9.5 15h3v6h-3z"],
    ["Електро услуги", "M14 2 4 14h7l-1 8 10-13h-7z"],
    ["ВиК услуги", "M5 2v10a5 5 0 0 0 5 5h4a4 4 0 0 0 4-4V8h4M2.5 5h5M22 6v4"],
    ["Строителство", "M2 5h20v15H2zM2 10h20M2 15h20M8 5v5m8-5v5m-4 0v5m-4 0v5m8-5v5"],
    ["Ремонти", "M21 5a6 6 0 0 1-7.5 7.5l-8 8a2 2 0 1 1-3-3l8-8A6 6 0 0 1 18 2l-4 4 3 3z"],
    ["Монтажи", "M3 5h12v8H3zM15 7h3v4h-3m3-2h4M5 13l-1 8h5l1-8m0 3h3v-3M6 8h3"],
    ["Дограма и остъкляване", "M3 3h18v18H3zM12 3v18M3 9h18M9 13v3m6-3v3"],
    ["Почистване", "M10 5c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8ZM19 2v6m-3-3h6m-3 12v4m-2-2h4"]
  ]);
  function icon(path) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");
    svg.classList.add("pro-icon");
    const shape = document.createElementNS(svg.namespaceURI,"path");
    shape.setAttribute("d",path);
    svg.append(shape);
    return svg;
  }
  function serviceMark(category) {
    const path = symbols.get(category) || symbols.get("Ремонти");
    const mark = document.createElement("span");
    mark.className = "service-mark";
    mark.append(icon(path));
    return mark;
  }
  const nav = get("#pro-nav");
  const filters = document.querySelectorAll(".queue-tabs button");
  const queues = new Map([
    ["Изпратено","new"], ["Предложение от майстора","offer"],
    ["Прието","active"], ["В процес на обсъждане","active"],
    ["Приключено","closed"], ["Отказано","declined"]
  ]);
  const queueFor = status => queues.get(status) || "other";
  let filter = "all";

  function applyFilter() {
    filters.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.queue === filter)));
    const cards = [...document.querySelectorAll("#incoming-requests .incoming-request")];
    for (const card of cards) card.hidden = filter !== "all" && card.dataset.queue !== filter;
    get("#empty-filter").hidden = !cards.length || cards.some(card => !card.hidden);
  }

  function showRecent(requests) {
    workCalendar.syncRequests(requests);
    const list = get("#recent-list");
    const sorted = [...requests].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
    for (const queue of ["new","offer","active"]) {
      get("#" + queue + "-total").textContent = requests.filter(r => queueFor(r.status) === queue).length;
    }
    get("#empty-filter").hidden = true;
    list.replaceChildren();
    if (!sorted.length) {
      list.append(createTextElement("p","empty-copy","Все още няма запитвания. Провери дали услугите и населените места в профила ти са актуални."));
      return;
    }
    for (const request of sorted.slice(0,4)) {
      const link = document.createElement("a");
      link.href = "#requests";
      const copy = document.createElement("span");
      copy.append(createTextElement("strong","",request.service || "Проект"),
        createTextElement("small","",[request.name, request.city, new Date(request.createdAt).toLocaleDateString("bg-BG")].filter(Boolean).join(" · ")));
      const state = createTextElement("span","queue-state",request.status);
      state.dataset.state = queueFor(request.status);
      link.append(copy,state);
      link.onclick = () => {
        filter = "all";
        applyFilter();
        pendingRequest = String(request.id);
      };
      list.append(link);
    }
  }

  async function loadStatistics() {
    const panel = get("#statistics-content");
    if (!StroiSession.user()) {
      panel.innerHTML = '<a href="login.html">Влез в профила си, за да видиш статистиката.</a>';
      return;
    }
    panel.textContent = "Зареждане…";
    try {
      const response = await StroiSession.request("/api/account/plan");
      if (!response.ok) throw new Error();
      const {stats, role} = await response.json();
      if (!stats) {
        panel.innerHTML = `<p>Запитванията по месеци и броят на клиентите, които са те добавили в любими, са достъпни с ${role === "company" ? "BUSINESS" : "PRO"}.</p>
          <a class="button button-primary" href="plans.html">Виж абонаментите</a>`;
        return;
      }
      const total = stats.months.reduce((sum,month) => sum + month.count,0);
      const max = Math.max(1,...stats.months.map(month => month.count));
      panel.innerHTML = `<dl class="stats-totals">
        <div><dt>Запитвания за 6 месеца</dt><dd>${total}</dd></div>
        <div><dt>Добавяния в любими към момента</dt><dd>${stats.favorites}</dd></div>
      </dl>
      <h3>Запитвания по месеци</h3>
      <div class="request-chart">${stats.months.map(month => {
        const label = new Date(month.start).toLocaleString("bg-BG",{month:"short",timeZone:"UTC"});
        return `<div><b>${month.count}</b><i style="height:${3+120*month.count/max}px"></i>${label}</div>`;
      }).join("")}</div>
      <p>${total ? "В златисто е текущият месец." : "Все още няма запитвания за този период."}</p>`;
    } catch {
      panel.textContent = "Не успяхме да заредим статистиката. Опитай отново.";
    }
  }

  let pendingRequest;
  function route() {
    const current = [...nav.children].find(a => a.hash === location.hash) || nav.firstElementChild;
    for (const link of nav.children) {
      const active = link === current;
      const section = get(link.hash);
      (section.closest(".dashboard-section") || section).hidden = !active;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    }
    document.body.dataset.view = current.hash.slice(1);
    if (document.body.classList.contains("demo-preview")) {
      get(".pro-heading h1").textContent = current.hash === "#profile-settings" ? "Лични данни" : "Панел на майстора";
    }
    if (current.hash === "#calendar") void workCalendar.open();
    if (current.hash === "#statistics") void loadStatistics();
    if (location.hash === "#main-content") return;
    window.scrollTo({top:0,behavior:"instant"});
    if (pendingRequest && current.hash === "#requests") {
      const card = [...document.querySelectorAll(".incoming-request")].find(el => el.dataset.requestId === pendingRequest);
      if (card) {
        card.tabIndex = -1;
        card.focus({preventScroll:true});
        card.scrollIntoView({block:"center"});
      }
    }
    pendingRequest = null;
  }

  function init(preview) {
    if (preview || new URLSearchParams(location.search).get("timing") === "demo") {
      import("./timing-preview.js?v=profile3").then(module => module.setupProfile());
    }
    const shortNames = {"#calendar":"График", "#requests":"Заявки", "#portfolio":"Проекти", "#profile-settings":"Профил", "#statistics":"Анализ"};
    const compact = matchMedia("(max-width: 700px)");
    const fold = get("#fold-nav");
    fold.onclick = () => {
      const small = document.body.classList.toggle("folded");
      fold.setAttribute("aria-expanded",String(!small));
      fold.setAttribute("aria-label",small ? "Разгъни менюто" : "Свий менюто");
    };
    for (const link of nav.children) {
      link.title = link.textContent.trim();
      link.setAttribute("aria-label",link.title);
      const label = document.createElement("span");
      label.append(link.lastChild);
      link.append(label);
      if (shortNames[link.hash]) {
        const update = () => { label.textContent = compact.matches ? shortNames[link.hash] : link.title; };
        compact.addEventListener("change",update);
        update();
      }
      link.onclick = event => {
        if (link.hash === location.hash) {
          event.preventDefault();
          route();
        }
      };
    }
    document.querySelectorAll("[data-queue]").forEach(control => {
      control.onclick = () => {
        filter = control.dataset.queue;
        applyFilter();
      };
    });
    if (preview) {
      get("#public-profile-menu-link").hidden = true;
      get(".dashboard-footer").before(get(".preview-notice"));
      get("#recent-list").replaceChildren(
        createTextElement("p","","Влез в профила си, за да видиш запитванията на клиентите и да изпратиш оферта."),
        Object.assign(createTextElement("a","button button-primary","Вход в профила"), {href:"login.html"}));
      get("#profile-settings .section-title").innerHTML = `
        <span class="demo-initials" aria-hidden="true">ГД</span>
        <div><h2>Георги Димитров</h2><p>Промените важат само в този браузър.</p></div>
        <a class="button button-primary" href="login.html">Вход за редакция</a>`;
      get(".feedback-layout").hidden = true;
      get("#feedback-empty").hidden = false;
      get("#feedback-empty h3").textContent = "Какво споделят клиентите ти?";
      get("#feedback-empty p").textContent = "Влез в профила си, за да видиш оценките и мненията за работата си.";
      get("#feedback-empty a").href = "login.html";
      get("#feedback-empty a").textContent = "Вход в профила";
      get("#incoming-requests-refresh").hidden = true;
      get(".queue-tabs").hidden = true;
    }
    window.addEventListener("hashchange",route);
    if (location.hash && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
      window.addEventListener("load", () => requestAnimationFrame(route), {once:true});
    }
    route();
  }
  function loadCompanyDetails(user) {
    const form = get("#professional-profile-form");
    const description = form.elements.description;
    if (!description) return;
    if (!description.value && !description.dataset.edited) description.value = user.profileDescription || "";
    document.querySelectorAll("[data-company-eik]").forEach(node => {
      node.textContent = user.companyEik || "не е посочен";
    });
    get("#company-category").textContent = user.primaryCategory || "Фирмен профил";
  }

  function setupCompany(user) {
    document.body.classList.add("company-panel");
    document.title = "Фирмен панел · StroiHub";
    get(".header-user-copy small").textContent = "Фирмен профил";
    get('#pro-nav a[href="#profile-settings"]').lastChild.textContent = "Фирмени данни";
    get(".pro-heading h1").innerHTML = '<span data-user-name></span>';
    get(".pro-heading h1").insertAdjacentHTML("afterend",
      '<div class="company-meta"><span id="company-category"></span><span>ЕИК <b data-company-eik></b></span></div>');
    const identity = document.createElement("div");
    identity.className = "company-identity";
    get(".pro-heading").prepend(identity);
    identity.append(get(".pro-heading h1"), get(".company-meta"));
    get(".work-summary h2").textContent = "Дейност на фирмата";
    get(".pro-links h2").textContent = "Фирмен профил";
    get('.pro-links a[href="#services"] span').firstChild.textContent = "Услуги на фирмата";
    get(".work-summary>svg").innerHTML = `
      <path stroke-dasharray="4 6" d="M12 36h430M12 114h430M12 200h430M60 14v210M230 14v210M397 14v210"/>
      <path fill="#12395a" d="M51 200V98h113V37h130v36h79v127Z"/>
      <path stroke="#ffce59" stroke-width="2.5" d="M36 201h374M48 98h116V36h130v37h84"/>
      <path d="M164 98v102M294 73v127M181 36v164M276 36v164M213 200v-35h31v35M228 165v35M197 158h63M76 98V86h55v12M313 73V61h43v12"/>
      <g stroke-width="10" stroke-dasharray="14 8">
        <path d="M70 119h77m-77 25h77m-77 25h77M192 59h80m-80 22h80m-80 22h80m-80 22h80M316 96h37m-37 25h37m-37 25h37m-37 25h37"/>
        <path stroke="#ffce59" d="M92 144h14m108-63h36m-58 44h14m132 21h14"/>
      </g>
      <path d="M45 215h337m-290-6-12 12m243-12-12 12M397 34v167m-6-121 12-10m-12 133 12-10"/>`;
    const form = get("#professional-profile-form");
    get("#profile-settings h2").lastChild.textContent = "Фирмени данни и настройки";
    form.elements.name.parentElement.firstChild.textContent = "Наименование на фирмата";
    form.elements.name.autocomplete = "organization";
    form.elements.name.minLength = 2;
    get('label[for="professional-profile-photo-input"]').textContent = "Избери лого";
    form.querySelector(".notification-title").before(get("#company-settings").content.cloneNode(true));
    const description = form.elements.description;
    description.addEventListener("input", () => { description.dataset.edited = "true"; });
    loadCompanyDetails(user);
  }
  function showRequest(id) {
    filter = "all";
    applyFilter();
    pendingRequest = id;
    location.hash = "requests";
  }
  return {showRequest,init,queueFor,applyFilter,showRecent,serviceMark,icon,setupCompany,loadCompanyDetails};
})();
