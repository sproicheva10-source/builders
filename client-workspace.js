const clientWorkspace = (() => {
  const get = selector => document.querySelector(selector);
  const nav = get("#client-nav");
  const categories = get(".category-grid");
  const form = get("#specialist-search");
  const photos = ["03","05","09","14","10","18","20","22"];
  const cache = new Map();
  const observeCards = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      observeCards.unobserve(target);
      loadCover(target);
    }
  }, {rootMargin:"150px"});

  async function loadCover(card) {
    const id = card.dataset.id;
    try {
      if (!cache.has(id)) {
        cache.set(id, apiRequest("/api/professionals/" + encodeURIComponent(id)).then(profile => ({
          experience:profile.experience,
          image:profile.portfolio?.find(p => p.image && !/^\/?images\/(services\/|platform-overview)/i.test(p.image))?.image || profile.portfolioPhotos?.[0]
        })));
      }
      const {experience,image} = await cache.get(id);
      if (!card.isConnected) return;
      if (experience != null) card.querySelector(".maker-city").textContent += " · " + experience + " г. опит";
      if (image) {
        const photo = new Image();
        photo.alt = "Снимка от портфолиото";
        photo.onload = () => card.querySelector(".maker-cover").replaceChildren(photo);
        photo.src = image;
      }
    } catch { cache.delete(id); }
  }

  function decorate(card, professional) {
    card.dataset.id = professional.id;
    const cover = createTextElement("div","maker-cover",professional.serviceCategories?.[0] || "StroiHub");
    card.prepend(cover);
    const favorite = card.querySelector(".favorite-button");
    if (favorite) card.append(favorite);
    observeCards.observe(card);
  }

  function init() {
    const designButtons = document.querySelectorAll("#client-design button");
    function applyDesign(value) {
      document.documentElement.classList.toggle("classic-client", value === "classic");
      for (const button of designButtons) button.setAttribute("aria-pressed", String(button.value === value));
    }
    applyDesign(document.documentElement.classList.contains("classic-client") ? "classic" : "modern");
    for (const button of designButtons) {
      button.addEventListener("click", () => {
        applyDesign(button.value);
        try { localStorage.setItem("stroihub_client_design", button.value); }
        catch { showToast("Избраният дизайн ще важи само до презареждане."); }
      });
    }
    for (const link of nav.children) {
      link.title = link.textContent.trim();
      link.setAttribute("aria-label",link.title);
      const label = document.createElement("span");
      label.append(link.lastChild);
      link.append(label);
    }
    const fold = get("#fold-nav");
    fold.onclick = () => {
      const small = document.body.classList.toggle("folded");
      fold.setAttribute("aria-expanded",String(!small));
      fold.setAttribute("aria-label", small ? "Разгъни менюто" : "Свий менюто");
    };
    const views = {
      overview:["search","categories","specialists"], specialists:["search","specialists"],
      requests:["requests"], favorites:["favorites"], activity:["activity"], profile:["profile"]
    };
    function route() {
      const hash = location.hash.slice(1);
      const view = Object.hasOwn(views,hash) ? hash : hash === "search" ? "specialists" : "overview";
      document.body.dataset.view = view;
      for (const id of new Set(Object.values(views).flat())) get("#"+id).hidden = !views[view].includes(id);
      get(".two-column-section").hidden = !["favorites","activity"].includes(view);
      get("#overview").hidden = view !== "overview";
      get("#all-crafts").hidden = view !== "overview";
      for (const link of nav.children) {
        const active = link.hash === "#" + view;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current","page");
        else link.removeAttribute("aria-current");
      }
      if (hash === "categories") get("#categories").scrollIntoView();
      else if (hash !== "main-content") window.scrollTo({top:0,behavior:"instant"});
    }
    window.addEventListener("hashchange", route);
    // Direct links should also show the search controls above the results.
    if (location.hash && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
      window.addEventListener("load", () => requestAnimationFrame(route), {once:true});
    }
    nav.addEventListener("click", event => {
      if (event.target.closest("a")?.hash !== location.hash) return;
      event.preventDefault();
      route();
    });
    get("#all-crafts").addEventListener("click", () => {
      form.reset();
      renderProfessionalCards();
    });
    route();
    const notice = get(".preview-notice");
    if (notice) {
      get(".dashboard-footer").before(notice);
      get(".client-top h1").textContent = "Клиентски панел";
    }
    for (const option of form.elements.service.options) {
      if (!option.value || [...categories.children].some(el => el.dataset.categoryFilter === option.value)) continue;
      const tile = categories.firstElementChild.cloneNode(true);
      tile.dataset.categoryFilter = option.value;
      tile.firstElementChild.dataset.serviceIcon = option.value;
      tile.firstElementChild.innerHTML = getServiceIconMarkup(option.value);
      tile.lastElementChild.textContent = option.value;
      tile.hidden = true;
      categories.append(tile);
    }
    [...categories.children].forEach((tile,index) => {
      const img = new Image();
      img.alt = "";
      img.loading = "lazy";
      img.src = "images/projects/project_" + photos[index] + ".jpg";
      tile.prepend(img);
      tile.append(document.createElement("small"));
    });
    const more = get("#all-categories");
    more.onclick = () => {
      const expand = more.getAttribute("aria-expanded") !== "true";
      more.setAttribute("aria-expanded",String(expand));
      more.textContent = expand ? "Покажи по-малко ↑" : "Всички категории ↓";
      [...categories.children].slice(4).forEach(tile => tile.hidden = !expand);
    };
  }
  function updateCategories(directory) {
    for (const tile of categories.children) {
      const count = directory.filter(p => p.serviceCategories?.includes(tile.dataset.categoryFilter)).length;
      tile.lastElementChild.textContent = count + (count === 1 ? " майстор" : " майстори");
    }
  }
  function updateProjects(requests) {
    const count = requests.filter(r => !["Приключено","Отказано"].includes(r.status)).length;
    const link = get("#open-projects");
    link.hidden = false;
    link.textContent = count + (count === 1 ? " активна заявка →" : " активни заявки →");
  }
  function progress(status) {
    const track = document.createElement("ol");
    track.className = "project-track";
    const steps = status === "Отказано" ? ["Изпратено","Отказано"] :
      ["Изпратено","Предложение от майстора",status === "В процес на обсъждане" ? status : "Прието","Приключено"];
    const current = steps.indexOf(status);
    track.hidden = current < 0;
    steps.forEach((step,i) => {
      const item = createTextElement("li",i <= current ? "reached" : "",step === "Предложение от майстора" ? "Предложение" : step);
      if (i === current) item.setAttribute("aria-current","step");
      track.append(item);
    });
    return track;
  }
  function clearCards(container) {
    for (const card of container.children) observeCards.unobserve(card);
    container.replaceChildren();
  }
  return {init,decorate,clearCards,updateCategories,updateProjects,progress};
})();
