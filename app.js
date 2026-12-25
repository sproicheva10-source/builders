const grid = document.querySelector("#professional-grid");
const count = document.querySelector("#result-count");
const serviceFilter = document.querySelector("#service-filter");
const servicePicker = document.querySelector("#service-picker");
const servicePickerTrigger = document.querySelector("#service-picker-trigger");
const servicePickerOptions = document.querySelector("#service-picker-options");
const servicePickerValue = document.querySelector("#service-picker-value");
const locationFilter = document.querySelector("#location-filter");
const locationPicker = document.querySelector("#location-picker");
const locationPickerTrigger = document.querySelector("#location-picker-trigger");
const locationPickerOptions = document.querySelector("#location-picker-options");
const locationPickerResults = document.querySelector("#location-picker-results");
const locationPickerSearch = document.querySelector("#location-picker-search");
const locationPickerEmpty = document.querySelector("#location-picker-empty");
const locationPickerValue = document.querySelector("#location-picker-value");
const categoryCards = [...document.querySelectorAll(".category-card")];
const toast = document.querySelector("#toast");
const authOverlay = document.querySelector("#auth-overlay");
const authForm = document.querySelector("#auth-form");
const authTitle = document.querySelector("#auth-title");
const authSubtitle = document.querySelector("#auth-subtitle");
const authMessage = document.querySelector("#auth-message");
const authSubmit = document.querySelector(".auth-submit");
const accountOverlay = document.querySelector("#account-overlay");
const accountTitle = document.querySelector("#account-title");
const accountAvatar = document.querySelector("#account-avatar");
const accountName = document.querySelector("#account-name");
const accountEmail = document.querySelector("#account-email");
const accountRole = document.querySelector("#account-role");
const accountNav = document.querySelector(".account-nav");
const accountPanels = [...document.querySelectorAll("[data-account-panel]")];
const accountWorkNav = document.querySelector("#account-work-nav");
const accountWorkLabel = document.querySelector("#account-work-label");
const accountWorkTitle = document.querySelector("#account-work-title");
const accountWorkDescription = document.querySelector("#account-work-description");
const accountWorkList = document.querySelector("#account-work-list");
const accountSettingsForm = document.querySelector("#account-settings-form");
const accountSettingsStatus = document.querySelector("#account-settings-status");
const accountProjectForm = document.querySelector("#account-project-form");
const accountProjectStatus = document.querySelector("#account-project-status");
const accountProjectCalendar = createAvailabilityCalendar(accountProjectForm);
const accountListingForm = document.querySelector("#account-listing-form");
const accountListingStatus = document.querySelector("#account-listing-status");
const accountPrivacyStatus = document.querySelector("#account-privacy-status");
const menuButton = document.querySelector(".menu-button");
const mainNav = document.querySelector(".main-nav");
const headerActions = document.querySelector(".header-actions");
const siteHeader = document.querySelector(".site-header");

const getAuthUser = StroiSession.user;
const clearAuthSession = StroiSession.clear;

const serviceIconFiles = {
  "Строителство":"brickwall",
  "Къртене и извозване":"demolition-hammer",
  "Покриви":"roof",
  "ВиК услуги":"washing-machine",
  "Електроуслуги":"flash",
  "Отопление и климатизация":"air-conditioner",
  "Гипсокартон":"knife",
  "Шпакловка и боядисване":"paint",
  "Плочки и настилки":"floor",
  "Изолации":"insulator",
  "Дограма и врати":"window",
  "Мебели и монтаж":"armchair",
  "Почистване":"cleaning",
  "Двор и градина":"garden",
  "Сигурност и видеонаблюдение":"cctv",
  "Металообработване и заваряване":"torch-fire",
  "Ремонт на уреди":"repairing",
  "Външни конструкции":"swimming-pool",
  "Изкопни работи":"backhoe",
  "Дезинфекция":"pesticide"
};

const serviceDetails = {
  "Строителство": {image:"images/services/construction.jpg", description:"Строежи и зидария"},
  "Къртене и извозване": {image:"images/services/demolition-removal.jpg", description:"Къртене и извозване"},
  "Покриви": {image:"images/services/roofing.jpg", description:"Ремонт и хидроизолация"},
  "ВиК услуги": {image:"images/services/plumbing.jpg", description:"Тръби и санитария"},
  "Електроуслуги": {image:"images/services/electrical-service.jpg", description:"Инсталации и осветление"},
  "Отопление и климатизация": {image:"images/services/hvac.jpg", description:"Климатици и отопление"},
  "Гипсокартон": {image:"images/services/drywall.jpg", description:"Стени, тавани и обивки"},
  "Шпакловка и боядисване": {image:"images/services/painting.jpg", description:"Подготовка и боядисване"},
  "Плочки и настилки": {image:"images/services/tiling-flooring.jpg", description:"Плочки, ламинат и паркет"},
  "Изолации": {image:"images/services/insulation.jpg", description:"Топло и хидроизолация"},
  "Дограма и врати": {image:"images/services/windows-doors.jpg", description:"Прозорци, врати и комарници"},
  "Мебели и монтаж": {image:"images/services/furniture.jpg", description:"Мебели, кухни и монтажи"},
  "Почистване": {image:"images/services/cleaning.jpg", description:"Дом и почистване след ремонт"},
  "Двор и градина": {image:"images/services/garden.jpg", description:"Озеленяване и поддръжка"},
  "Сигурност и видеонаблюдение": {image:"images/services/security-cameras.jpg", description:"Камери, СОТ и достъп"},
  "Металообработване и заваряване": {image:"images/services/welding.jpg", description:"Метални конструкции и огради"},
  "Ремонт на уреди": {image:"images/services/appliance-repair.jpg", description:"Диагностика и ремонт"},
  "Външни конструкции": {image:"images/services/outdoor-pools.jpg", description:"Навеси, тераси и огради"},
  "Изкопни работи": {image:"images/services/excavation.jpg", description:"Изкопи и подготовка на терен"},
  "Дезинфекция": {image:"images/services/pest-control.jpg", description:"Дезинфекция и профилактика"}
};

const serviceOptions = [...serviceFilter.options].map((option) => {
  const details = serviceDetails[option.value];
  const button = document.createElement("button");
  button.className = "service-picker-option";
  button.type = "button";
  button.setAttribute("role", "option");
  button.setAttribute("aria-selected", "false");
  button.tabIndex = -1;
  button.dataset.serviceValue = option.value;
  if (!details) button.innerHTML = '<span class="service-option-copy"><strong></strong></span>';
  else button.innerHTML = `<span class="service-option-icon" aria-hidden="true"><img src="images/icons/${serviceIconFiles[option.value]}.png" alt="" /></span><span class="service-option-copy"><strong></strong><small>${details.description}</small></span>`;
  button.querySelector("strong").textContent = option.textContent;
  servicePickerOptions.append(button);
  return button;
});

const locationOptions = [...locationFilter.options].map((option) => {
  const button = document.createElement("button");
  button.className = "location-picker-option";
  button.type = "button";
  button.setAttribute("role", "option");
  button.setAttribute("aria-selected", "false");
  button.tabIndex = -1;
  button.dataset.locationValue = option.value;
  button.innerHTML = `<span class="location-option-copy"><strong></strong></span>`;
  button.querySelector("strong").textContent = option.textContent;
  locationPickerResults.append(button);
  return button;
});

function updateServicePicker(value = serviceFilter.value) {
  serviceFilter.value = value;
  const selectedOption = [...serviceFilter.options].find((option) => option.value === value);
  servicePickerValue.textContent = selectedOption.textContent;
  serviceOptions.forEach((option) => {
    const selected = option.dataset.serviceValue === value;
    option.setAttribute("aria-selected", String(selected));
    option.classList.toggle("selected", selected);
  });
  categoryCards.forEach((card) => card.classList.toggle("selected", (card.dataset.filter || card.dataset.category) === value));
}

function updateLocationPicker(value = locationFilter.value) {
  locationFilter.value = value;
  const selectedOption = [...locationFilter.options].find((option) => option.value === value);
  locationPickerValue.textContent = value ? selectedOption.textContent : "Навсякъде";
  locationOptions.forEach((option) => {
    const selected = option.dataset.locationValue === value;
    option.setAttribute("aria-selected", String(selected));
    option.classList.toggle("selected", selected);
  });
}

const pickerCloseTimers = new WeakMap();

function openPickerMenu(field, menu, trigger) {
  const closeTimer = pickerCloseTimers.get(menu);
  if (closeTimer) window.clearTimeout(closeTimer);
  fitPickerMenuToViewport(field, menu);
  menu.hidden = false;
  menu.setAttribute("aria-hidden", "false");
  menu.classList.remove("is-closing");
  field.classList.add("is-open");
  trigger.setAttribute("aria-expanded", "true");
  window.requestAnimationFrame(() => {
    if (!menu.hidden && trigger.getAttribute("aria-expanded") === "true") {
      menu.classList.add("is-open");
    }
  });
}

function closePickerMenu(field, menu, trigger, returnFocus = false) {
  trigger.setAttribute("aria-expanded", "false");
  if (returnFocus) trigger.focus({preventScroll:true});
  menu.setAttribute("aria-hidden", "true");
  menu.classList.remove("is-open");
  menu.classList.add("is-closing");
  field.classList.remove("is-open");

  const closeTimer = pickerCloseTimers.get(menu);
  if (closeTimer) window.clearTimeout(closeTimer);
  const finishClose = () => {
    menu.hidden = true;
    menu.classList.remove("is-closing");
    pickerCloseTimers.delete(menu);
  };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finishClose();
  } else {
    pickerCloseTimers.set(menu, window.setTimeout(finishClose, 220));
  }
}

function closeServicePicker(returnFocus = false) {
  closePickerMenu(servicePicker, servicePickerOptions, servicePickerTrigger, returnFocus);
}

function fitPickerMenuToViewport(field, menu) {
  const bounds = field.getBoundingClientRect();
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop || 0;
  const bottom = top + (viewport?.height || innerHeight);
  const header = document.querySelector(".site-header").getBoundingClientRect();
  const above = bounds.top - Math.max(top, header.bottom) - 16;
  const below = bottom - bounds.bottom - 16;
  const upward = below < 270 && above > below;
  menu.classList.toggle("opens-up", upward);
  menu.style.maxHeight = Math.max(120, Math.min(390, upward ? above : below)) + "px";
}

function resizeOpenPickers() {
  if (servicePicker.classList.contains("is-open")) fitPickerMenuToViewport(servicePicker, servicePickerOptions);
  if (locationPicker.classList.contains("is-open")) fitPickerMenuToViewport(locationPicker, locationPickerOptions);
}
window.addEventListener("resize", resizeOpenPickers);
window.visualViewport?.addEventListener("resize", resizeOpenPickers);

function openServicePicker() {
  openPickerMenu(servicePicker, servicePickerOptions, servicePickerTrigger);
  const selectedOption = serviceOptions.find((option) => option.dataset.serviceValue === serviceFilter.value);
  window.requestAnimationFrame(() => {
    if (servicePickerTrigger.getAttribute("aria-expanded") === "true") {
      (selectedOption || serviceOptions[0]).focus();
    }
  });
}

function closeLocationPicker(returnFocus = false) {
  closePickerMenu(locationPicker, locationPickerOptions, locationPickerTrigger, returnFocus);
}

function openLocationPicker() {
  openPickerMenu(locationPicker, locationPickerOptions, locationPickerTrigger);
  locationPickerSearch.value = "";
  filterLocationOptions();
  window.requestAnimationFrame(() => {
    if (locationPickerTrigger.getAttribute("aria-expanded") === "true") locationPickerSearch.focus();
  });
}

function filterLocationOptions() {
  const query = locationPickerSearch.value.trim().toLocaleLowerCase("bg");
  let visibleCount = 0;
  locationOptions.forEach((option) => {
    const matches = option.textContent.toLocaleLowerCase("bg").includes(query);
    option.hidden = !matches;
    if (matches) visibleCount += 1;
  });
  locationPickerResults.scrollTop = 0;
  locationPickerEmpty.hidden = visibleCount > 0;
}

function visibleLocationOptions() {
  return locationOptions.filter((option) => !option.hidden);
}

function selectLocation(option) {
  updateLocationPicker(option.dataset.locationValue);
  closeLocationPicker(true);
}

servicePickerTrigger.addEventListener("click", () => {
  if (!servicePicker.classList.contains("is-open")) openServicePicker();
  else closeServicePicker();
});

servicePickerTrigger.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    openServicePicker();
  }
});

locationPickerTrigger.addEventListener("click", () => {
  if (!locationPicker.classList.contains("is-open")) openLocationPicker();
  else closeLocationPicker();
});

locationPickerTrigger.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    openLocationPicker();
  }
});

servicePickerOptions.addEventListener("click", (event) => {
  const option = event.target.closest("[data-service-value]");
  if (!option) return;
  updateServicePicker(option.dataset.serviceValue);
  closeServicePicker(true);
});

locationPickerOptions.addEventListener("click", (event) => {
  const option = event.target.closest("[data-location-value]");
  if (!option) return;
  selectLocation(option);
});

locationPickerSearch.addEventListener("input", filterLocationOptions);
locationPickerSearch.addEventListener("keydown", (event) => {
  const visibleOptions = visibleLocationOptions();
  if (event.key === "ArrowDown" && visibleOptions.length) {
    event.preventDefault();
    visibleOptions[0].focus();
  } else if (event.key === "ArrowUp" && visibleOptions.length) {
    event.preventDefault();
    visibleOptions[visibleOptions.length - 1].focus();
  } else if (event.key === "Enter") {
    event.preventDefault();
    if (visibleOptions.length) selectLocation(visibleOptions[0]);
  } else if (event.key === "Escape") {
    event.preventDefault();
    closeLocationPicker(true);
  }
});

servicePickerOptions.addEventListener("keydown", (event) => {
  const currentIndex = serviceOptions.indexOf(event.target.closest("[data-service-value]"));
  if (currentIndex < 0) return;
  let nextIndex = currentIndex;
  if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % serviceOptions.length;
  else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + serviceOptions.length) % serviceOptions.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = serviceOptions.length - 1;
  else if (event.key === "Escape") {
    event.preventDefault();
    closeServicePicker(true);
    return;
  } else return;
  event.preventDefault();
  serviceOptions[nextIndex].focus();
});

locationPickerOptions.addEventListener("keydown", (event) => {
  const visibleOptions = visibleLocationOptions();
  const currentIndex = visibleOptions.indexOf(event.target.closest("[data-location-value]"));
  if (currentIndex < 0) return;
  let nextIndex = currentIndex;
  if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % visibleOptions.length;
  else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + visibleOptions.length) % visibleOptions.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = visibleOptions.length - 1;
  else if (event.key === "Escape") {
    event.preventDefault();
    closeLocationPicker(true);
    return;
  } else if (event.key === "Enter") {
    event.preventDefault();
    selectLocation(visibleOptions[currentIndex]);
    return;
  } else return;
  event.preventDefault();
  visibleOptions[nextIndex].focus();
});

document.addEventListener("click", (event) => {
  if (!servicePicker.contains(event.target)) closeServicePicker();
  if (!locationPicker.contains(event.target)) closeLocationPicker();
});

servicePicker.addEventListener("focusout", () => {
  window.setTimeout(() => {
    if (!servicePicker.contains(document.activeElement)) closeServicePicker();
  });
});

locationPicker.addEventListener("focusout", () => {
  window.setTimeout(() => {
    if (!locationPicker.contains(document.activeElement)) closeLocationPicker();
  });
});

updateServicePicker();
updateLocationPicker();
let authMode = "login";
let professionals = [];

function showImageFallback(image) {
  const fallback = document.createElement("span");
  fallback.className = `${image.className} image-fallback`;
  fallback.textContent = image.alt;
  fallback.setAttribute("role", "img");
  fallback.setAttribute("aria-label", image.alt);
  image.replaceWith(fallback);
}

document.querySelectorAll("img[alt]").forEach((image) => {
  image.addEventListener("error", () => showImageFallback(image), {once:true});
  if (image.complete && image.naturalWidth === 0) showImageFallback(image);
});

function closeMobileMenu() {
  mainNav.classList.remove("mobile-open");
  headerActions.classList.remove("mobile-open");
  siteHeader.classList.remove("menu-open");
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-label", "Отвори меню");
}

function setupExamples() {
  const view = document.querySelector(".compare-view");
  const slider = view.querySelector("input");
  const [after,before] = view.querySelectorAll("img");
  const controls = document.querySelector(".scene-controls");
  const buttons = document.querySelectorAll("[data-example]");
  const summary = document.querySelector("#example-summary");
  const examples = {
    kitchen:{rendered:true, title:"Кухня", text:summary.textContent},
    bath:{images:["images/bathroom-0.webp","images/bathroom-rough.webp"], title:"Баня", text:"Проследи изграждането на банята от голи стени и ВиК изводи до напълно обзаведено помещение с душ и стъклена преграда."},
    lighting:{images:["images/living-room-0.webp","images/living-room-rough.webp"], title:"Дневна", text:"Виж как едно празно помещение се превръща в модерна дневна с декоративна каменна стена, скрито осветление и стилно обзавеждане."},
    villa:{images:["images/villa.png?v=4","images/plan.png?v=2"],text:"Проследи промяната от архитектурния чертеж до готовата къща."}
  };
  let key = "kitchen", turn = 0;
  const kitchenSplit = slider.defaultValue;
  controls.hidden = false;
  function updateSplit() {
    view.style.setProperty("--split",slider.value+"%");
  }
  slider.addEventListener("input", updateSplit);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let previousView;
  let shownKey = key;
  function crossfade() {
    previousView?.remove();
    if (reducedMotion.matches) return;
    const snapshot = view.cloneNode(true);
    snapshot.querySelector("input").remove();
    snapshot.setAttribute("aria-hidden", "true");
    snapshot.classList.add("compare-previous");
    view.after(snapshot);
    previousView = snapshot;
    const fade = snapshot.animate([{opacity:1}, {opacity:0}], {
      duration:450, easing:"ease-in-out"
    });
    fade.onfinish = fade.oncancel = () => {
      snapshot.remove();
      if (previousView === snapshot) previousView = null;
    };
  }
  let request = 0;
  async function showAngle(resetSplit = false) {
    const revision = ++request;
    const item = examples[key];
    // Both sides of a kitchen view are rendered from the same Blender camera.
    const suffix = item.rendered ? "-" + (turn + 2) : "";
    const images = item.images || ["after","before"].map(state => "images/"+key+"-"+state+suffix+".webp");
    controls.hidden = !item.rendered || key !== shownKey;
    controls.querySelector('[data-turn="-1"]').disabled = turn === -2;
    controls.querySelector('[data-turn="1"]').disabled = turn === 2;
    // Avoid mixing camera angles while the second image is still loading.
    try {
      await Promise.all(images.map(src => {
        const image = new Image();
        image.src = src;
        return image.decode();
      }));
    } catch {
      if (revision !== request) return;
      if (turn !== 0) {
        turn = 0;
        return showAngle(resetSplit);
      }
      key = shownKey;
      controls.hidden = !examples[key].rendered;
      buttons.forEach(button => button.setAttribute("aria-pressed",String(button.dataset.example === key)));
      showToast("Снимките не се заредиха. Опитай отново.");
      return;
    }
    if (revision !== request) return;
    crossfade();
    [after.src,before.src] = images;
    if (resetSplit) {
      view.classList.toggle("villa-comparison",key==="villa");
      shownKey = key;
      controls.hidden = !item.rendered;
      after.alt = key === "villa" ? "Завършена къща" : item.title+" след промяната";
      before.alt = key === "villa" ? "Архитектурен чертеж" : item.title+" преди промяната";
      slider.value = item.rendered ? kitchenSplit : 50;
      updateSplit();
      summary.textContent = item.text;
      if (!reducedMotion.matches) summary.animate([
        {opacity:0,transform:"translateY(6px)"}, {opacity:1,transform:"translateY(0)"}
      ], {duration:350,easing:"ease-out"});
    }
  }
  controls.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    const step = Number(button.dataset.turn);
    turn = step ? turn + step : 0;
    showAngle();
  }));
  buttons.forEach(button => button.addEventListener("click", () => {
    key = button.dataset.example;
    turn = 0;
    showAngle(true);
    buttons.forEach(item => item.setAttribute("aria-pressed",String(item===button)));
  }));
}
setupExamples();
const navSections = Array.from(mainNav.querySelectorAll('a[href^="#"]'), link => ({
  link,
  section: document.getElementById(link.hash.slice(1))
}));
let currentLink = mainNav.querySelector(".active");
let navigationTimer;
function selectHeaderLink(active) {
  if (active === currentLink) return;
  currentLink.classList.remove("active");
  currentLink.removeAttribute("aria-current");
  active.classList.add("active");
  active.setAttribute("aria-current", "location");
  currentLink = active;
}

// Keep the clicked destination highlighted while passing intermediate sections.
function waitForNavigation() {
  clearTimeout(navigationTimer);
  navigationTimer = setTimeout(finishNavigation, 180);
}
function finishNavigation() {
  if (!navigationTimer) return;
  clearTimeout(navigationTimer);
  navigationTimer = null;
  updateHeader();
}
function updateHeader() {
  const y = window.scrollY;
  siteHeader.classList.toggle("scrolled", y > 24);
  if (navigationTimer) {
    waitForNavigation();
    return;
  }
  const atEnd = y > 0 && y + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const marker = siteHeader.offsetHeight + Math.min(180, window.innerHeight * 0.2);
  let active = navSections[0].link;
  for (const {link, section} of navSections) {
    if (!atEnd && section.getBoundingClientRect().top > marker) break;
    active = link;
  }
  selectHeaderLink(active);
}
for (const event of ["wheel","touchmove","popstate"]) {
  window.addEventListener(event, finishNavigation, {passive:true});
}
window.addEventListener("scroll", updateHeader, {passive:true});
window.addEventListener("resize", updateHeader);
window.addEventListener("pageshow", updateHeader);
const sectionObserver = new ResizeObserver(updateHeader);
sectionObserver.observe(document.querySelector("main"));
updateHeader();

function showReviews(profiles) {
  const quotes = document.querySelector("#client-quotes");
  if (!quotes.hidden) return;
  const comments = profiles.flatMap(profile => (profile.reviews || [])
    .filter(review => review.comment?.trim())
    .map(review => ({review, profile})));
  if (!comments.length) return;
  const published = comments.filter(({review}) => !review.isDemo);
  const items = (published.length ? published : comments)
    .sort((a,b) => Date.parse(b.review.createdAt) - Date.parse(a.review.createdAt))
    .slice(0,12);
  const strip = quotes.querySelector(".quote-strip");
  const track = strip.querySelector(".quote-track");
  // Capture errors from both the original cards and their loop copies.
  track.addEventListener("error", event => {
    if (event.target.matches(".quote-initials img")) event.target.remove();
  }, true);
  for (const {review, profile} of items) {
    const card = document.createElement("a");
    card.className = "quote-card";
    card.href = "professional-profile.html?" + new URLSearchParams({id:profile.id});
    const rating = document.createElement("span");
    rating.className = "quote-rating";
    rating.textContent = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);
    rating.setAttribute("aria-label", review.rating + " от 5 звезди");
    const quote = document.createElement("blockquote");
    quote.textContent = "„" + review.comment + "“";
    const byline = document.createElement("div");
    byline.className = "quote-author";
    const name = document.createElement("strong");
    name.textContent = review.author || "Клиент";
    const initials = document.createElement("span");
    initials.className = "quote-initials";
    initials.setAttribute("aria-hidden", "true");
    initials.textContent = name.textContent.trim().split(/\s+/).slice(0,2)
      .map(word => word.charAt(0)).join("").toUpperCase();
    const photo = getReviewerPhotoUrl(review);
    if (photo) {
      const avatar = document.createElement("img");
      avatar.alt = "";
      avatar.loading = "lazy";
      avatar.src = photo;
      initials.append(avatar);
      if (review.isDemo) initials.title = "Илюстративен портрет";
    }
    const details = document.createElement("span");
    details.textContent = [review.isDemo && "Примерен отзив",review.service,review.city].filter(Boolean).join(" · ");
    byline.append(initials,name,rating);
    const link = document.createElement("span");
    link.className = "quote-profile";
    const professional = document.createElement("strong");
    professional.textContent = profile.name;
    link.append(professional,details);
    card.title = "Виж профила на " + profile.name;
    card.append(byline,quote,link);
    track.append(card);
  }
  quotes.hidden = false;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let touching = false;
  let frame, lastTime, position, period;
  let hovered = false;

  function advance(time) {
    // Keep fractional pixels between frames even when the browser rounds scrollLeft.
    if (Math.abs(strip.scrollLeft - position) > 1) position = strip.scrollLeft;
    position = (position + Math.min(time - lastTime, 50) * 0.024) % period;
    strip.scrollLeft = position;
    track.style.transform = "translate3d(" + (strip.scrollLeft - position) + "px,0,0)";
    lastTime = time;
    frame = requestAnimationFrame(advance);
  }
  function update() {
    cancelAnimationFrame(frame);
    if (!period || motion.matches || !visible || touching || hovered || strip.matches(":focus-within")) return;
    position = strip.scrollLeft;
    lastTime = performance.now();
    frame = requestAnimationFrame(advance);
  }
  function resize() {
    // Repeat the row only when it overflows. The second copy covers the loop seam.
    const cards = Array.from(track.children).slice(0, items.length);
    const width = parseFloat(getComputedStyle(cards[0]).width);
    const gap = parseFloat(getComputedStyle(track).columnGap);
    period = (width + gap) * cards.length;
    if (period - gap <= strip.clientWidth + 1) period = 0;
    if (period && track.children.length === cards.length) {
      for (const card of cards) {
        const copy = card.cloneNode(true);
        copy.tabIndex = -1;
        copy.setAttribute("aria-hidden", "true");
        track.append(copy);
      }
    } else if (!period) {
      track.style.transform = "";
      while (track.children.length > cards.length) track.lastChild.remove();
    }
    update();
  }
  new ResizeObserver(resize).observe(strip);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(strip);
  motion.addEventListener("change", update);
  track.addEventListener("pointerenter", event => {
    hovered = event.pointerType === "mouse";
    update();
  });
  track.addEventListener("pointerleave", () => { hovered = false; update(); });
  strip.addEventListener("focusin", update);
  strip.addEventListener("focusout", () => requestAnimationFrame(update));
  strip.addEventListener("touchstart", () => { touching = true; update(); }, {passive:true});
  for (const event of ["touchend","touchcancel"]) {
    strip.addEventListener(event, () => { touching = false; update(); });
  }
}

const moreProfiles = document.querySelector("#more-profiles");
const profilesTitle = document.querySelector("#profiles-title");
const roleFilters = [...document.querySelectorAll('input[name="professional-role"]')];
const selectedRole = () => document.querySelector('input[name="professional-role"]:checked')?.value || "all";
roleFilters.forEach((radio) => radio.addEventListener("change", () => renderProfessionals(serviceFilter.value === "all")));
const craftFilters = document.querySelector("#craft-filters");
const compactFilter = document.createElement("select");
compactFilter.setAttribute("aria-label", "Услуга");
function filterCrafts(value) {
  updateServicePicker(value);
  renderProfessionals(value === "all");
  [...craftFilters.querySelectorAll("button")].forEach((button) => {
    button.setAttribute("aria-pressed", String(button.value === value));
  });
}
for (const option of serviceFilter.options) {
  const filter = document.createElement("button");
  filter.type = "button";
  filter.value = option.value;
  filter.textContent = option.value === "all" ? "Всички" : option.textContent;
  filter.setAttribute("aria-pressed", String(option.value === "all"));
  filter.addEventListener("click", () => filterCrafts(filter.value));
  compactFilter.add(new Option(option.value === "all" ? "Всички услуги" : option.textContent, option.value));
  craftFilters.append(filter);
}
compactFilter.addEventListener("change", () => filterCrafts(compactFilter.value));
craftFilters.append(compactFilter);

// Only request portfolio details for cards approaching the viewport.
const portfolioObserver = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (!isIntersecting || !target.isConnected) continue;
    portfolioObserver.unobserve(target);
    loadCardPortfolio(target);
  }
}, {rootMargin:"240px"});
let portfolioRequests;
async function loadCardPortfolio(card) {
  try {
    const response = await fetch("/api/professionals/" + encodeURIComponent(card.dataset.id),
      {signal:portfolioRequests.signal});
    if (!response.ok) return;
    const details = await response.json();
    if (details.experience != null) card.querySelector(".craft-city").textContent += " · " + details.experience + " г. опит";
    const project = details.portfolio?.find(p => p.image && !/^\/?images\/(services\/|platform-overview)/i.test(p.image));
    const src = project?.image || details.portfolioPhotos?.[0];
    if (typeof src !== "string" || !src) return;
    const image = new Image();
    image.alt = project?.title || "Снимка от портфолиото";
    image.decoding = "async";
    image.onload = () => card.querySelector(".craft-cover").replaceChildren(image);
    image.src = src;
  } catch {
    // Keep the category cover and profile link available offline.
  }
}
moreProfiles.addEventListener("click", () => {
  const extraCards = grid.querySelectorAll(".craft-card[hidden]");
  const firstExtra = extraCards[0];
  if (!firstExtra) return;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  extraCards.forEach((card, index) => {
    card.hidden = false;
    if (!reducedMotion) {
      card.animate([
        { opacity: 0, transform: "translateY(24px)" },
        { opacity: 1, transform: "translateY(0)" }
      ], {
        duration: 480,
        delay: Math.min(index, 5) * 55,
        easing: "cubic-bezier(.22, 1, .36, 1)",
        fill: "backwards"
      });
    }
  });
  moreProfiles.hidden = true;
  profilesTitle.textContent = "Всички изпълнители";
  count.textContent = `${grid.childElementCount} резултата`;
  firstExtra.querySelector("a")?.focus({preventScroll:true});
  firstExtra.scrollIntoView({behavior: reducedMotion ? "instant" : "smooth", block: "nearest"});
});
function clientScore(profile) {
  const ratings = (profile.reviews || []).filter(review => !review.isDemo);
  return profile.isDemo || !ratings.length ? 0 : ratings.reduce((sum,r) => sum+r.rating,0)/ratings.length;
}
let searchVersion = 0;
let profileTransition;
const timingPreview = new URLSearchParams(location.search).get("timing") === "demo"
  ? import("./timing-preview.js").then(module => module.setup(() => renderProfessionals()))
  : null;
async function renderProfessionals(preview = false) {
  const timing = timingPreview && await timingPreview;
  if (timing) preview = false;
  const version = ++searchVersion;
  profileTransition?.cancel();
  const animate = grid.childElementCount > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  moreProfiles.hidden = true;
  const service = serviceFilter.value;
  compactFilter.value = service;
  for (const filter of craftFilters.querySelectorAll("button")) filter.setAttribute("aria-pressed", String(filter.value === service));
  portfolioObserver.disconnect();
  portfolioRequests?.abort();
  portfolioRequests = new AbortController();
  const selectedLocation = locationFilter.selectedOptions[0];
  const location = (selectedLocation.dataset.cityName || locationFilter.value).trim().toLocaleLowerCase("bg");
  const query = new URLSearchParams();
  if (service !== "all") query.set("service", service);
  if (location) query.set("city", selectedLocation.dataset.cityName || locationFilter.value);
  grid.setAttribute("aria-busy", "true");
  const loading = setTimeout(() => {
    if (version === searchVersion) count.textContent = "Зареждане…";
  }, 350);
  try {
    const response = await fetch(`/api/professionals?${query}`);
    const result = await response.json().catch(() => []);
    if (version !== searchVersion) return;
    if (!response.ok) throw new Error(result.message || "Профилите не бяха заредени.");
    if (animate) {
      profileTransition = grid.animate(
        [{opacity:1}, {opacity:0, transform:"translateY(-5px)"}],
        {duration:125, easing:"ease-in", fill:"forwards"}
      );
      await profileTransition.finished;
      if (version !== searchVersion) return;
      profileTransition.cancel();
    }
    const role = selectedRole();
    profilesTitle.textContent = role === "company" ? "Фирми" : role === "professional" ? "Майстори" : preview ? "Майстори и фирми" : "Резултати от търсенето";
    grid.replaceChildren();
    professionals = role === "all" ? result : result.filter(pro => pro.role === role);
    if (timing) professionals = timing.filter(professionals);
    if (!query.toString()) showReviews(result);
    let limit = professionals.length;
    if (preview && role === "all" && !query.toString()) {
      professionals.sort((a,b) => clientScore(b)-clientScore(a) || Number(a.isDemo)-Number(b.isDemo));
      const recommended = professionals.filter(p => clientScore(p) >= 4);
      if (recommended.length) profilesTitle.textContent = "Изпълнители с високи оценки";
      limit = Math.min(6,recommended.length || professionals.length);
      moreProfiles.hidden = limit >= professionals.length;
    }
    // Rotate up to two sponsored positions hourly, preserving the other profiles' order.
    const promoted = professionals.filter(p => p.promoted);
    const featured = new Set();
    if (promoted.length) {
      const hour = Math.floor(Date.now() / 3600000);
      for (let i=0; i<Math.min(2,promoted.length); i++) featured.add(promoted[(hour+i)%promoted.length]);
      professionals = [...featured, ...professionals.filter(p => !featured.has(p))];
      if (preview && !query.toString() && role === "all") {
        profilesTitle.textContent = "Майстори и фирми";
        limit = Math.min(6, professionals.length, limit + featured.size);
        moreProfiles.hidden = limit >= professionals.length;
      }
    }
    count.textContent = limit < professionals.length
      ? `Показани профили: ${limit} от ${professionals.length}`
      : `${professionals.length} ${professionals.length === 1 ? "резултат" : "резултата"}`;
    if (!professionals.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = role === "company"
        ? "Няма фирми по тези критерии. Избери „Всички“, за да видиш останалите изпълнители."
        : role === "professional"
        ? "Няма майстори по тези критерии. Избери „Всички“, за да видиш останалите изпълнители."
        : "Не открихме публикувани специалисти по тези критерии.";
      grid.append(empty);
      if (timing) empty.textContent = "Няма съвпадения. Пробвай друга дата, услуга или населено място.";
      return;
    }
    professionals.forEach((pro,index) => {
      const card = document.createElement("article");
      card.hidden = index >= limit;
      card.className = "craft-card";
      card.dataset.id = pro.id;
      const cover = document.createElement("div");
      cover.className = "craft-cover";
      cover.textContent = pro.serviceCategories?.[0] || "StroiHub";
      const avatar = document.createElement("div");
      avatar.className = "craft-avatar";
      const generatedPhoto = () => {
        const image = document.createElement("img");
        image.loading = "lazy";
        image.src = pro.role === "company" ? "images/company.svg" : getGeneratedProfessionalPhotoUrl(pro.serviceCategories?.[0], pro.id);
        image.alt = pro.role === "company" ? "" : "Илюстративен портрет, не е реална снимка на специалиста.";
        avatar.replaceChildren(image);
      };
      if (pro.profilePhoto) {
        const image = document.createElement("img");
        image.loading = "lazy";
        if (pro.profilePhoto.startsWith("/images/professionals/")) {
          const imageUrl = new URL(pro.profilePhoto, window.location.origin);
          imageUrl.searchParams.set("profile", pro.id);
          imageUrl.searchParams.set("v", "20261128-portrait-refresh");
          image.src = imageUrl.href;
        } else {
          image.src = pro.profilePhoto;
        }
        image.alt = `Снимка на ${pro.name}`;
        image.addEventListener("error", () => {
          generatedPhoto();
        }, {once:true});
        avatar.append(image);
      } else {
        generatedPhoto();
      }
      const identity = document.createElement("div");
      const name = document.createElement("h3");
      name.textContent = pro.name;
      const serviceLabel = document.createElement("div");
      serviceLabel.textContent = pro.service;
      const city = document.createElement("span");
      city.className = "craft-city";
      city.textContent = pro.role === "company" ? "Фирма · " + pro.city : pro.city;
      const profile = document.createElement("a");
      profile.className = "craft-link";
      const profileQuery = new URLSearchParams({id:pro.id});
      if (pro.serviceCategories?.[0]) profileQuery.set("serviceCategory", pro.serviceCategories[0]);
      profile.href = `professional-profile.html?${profileQuery}`;
      profile.textContent = "Виж профила →";
      profile.setAttribute("aria-label", "Виж профила на " + pro.name);
      identity.className = "craft-identity";
      identity.append(name, serviceLabel, city);
      if (pro.isDemo) city.textContent += " · Примерен профил";
      addWorkConfirmation(identity, pro.reviews);
      if (timing) timing.decorate(identity, pro);
      const reviews = (pro.reviews || []).filter(r => !r.isDemo);
      const info = document.createElement("div");
      info.className = "craft-meta";
      const projects = document.createElement("span");
      projects.textContent = pro.portfolioCount ? pro.portfolioCount + (pro.portfolioCount === 1 ? " проект" : " проекта") : "";
      info.append(projects, profile);
      card.append(cover, avatar, identity, info);
      if (featured.has(pro) || pro.plan) {
        const labels = document.createElement("div");
        labels.className = "craft-labels";
        for (const text of [featured.has(pro) ? "Промотирано" : "", pro.plan].filter(Boolean)) {
          const label = document.createElement("span");
          label.textContent = text;
          labels.append(label);
        }
        card.append(labels);
      }
      const sampleRatings = pro.isDemo && !reviews.length ? (pro.reviews || []).filter(r => r.isDemo) : [];
      if (sampleRatings.length || (reviews.length && !pro.isDemo)) {
        const score = document.createElement("span");
        score.className = "craft-score";
        const average = sampleRatings.length
          ? sampleRatings.reduce((sum,r) => sum + r.rating,0) / sampleRatings.length : clientScore(pro);
        score.textContent = average.toLocaleString("bg", {minimumFractionDigits:1, maximumFractionDigits:1})
          + " (" + (sampleRatings.length || reviews.length) + ")";
        score.setAttribute("aria-label", "Оценка и брой отзиви " + score.textContent);
        card.append(score);
      }
      grid.append(card);
      portfolioObserver.observe(card);
    });
  } catch (error) {
    if (version !== searchVersion) return;
    count.textContent = "0 резултата";
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = error.message;
    grid.replaceChildren(empty);
  } finally {
    clearTimeout(loading);
    if (version === searchVersion) {
      grid.removeAttribute("aria-busy");
      if (animate) {
        profileTransition = grid.animate(
          [{opacity:0, transform:"translateY(10px)"}, {opacity:1, transform:"translateY(0)"}],
          {duration:270, easing:"cubic-bezier(.22, 1, .36, 1)"}
        );
      }
    }
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3200);
}

function getDashboardPath(role) {
  if (role === "admin") return "admin-dashboard.html";
  if (role === "professional" || role === "company") return "professional-dashboard.html";
  return "client-dashboard.html";
}

function showAccountDashboard() {
  const user = getAuthUser();
  if (!user || typeof user.name !== "string" || typeof user.email !== "string") {
    throw new Error("Информацията за профила не е налична. Влезте отново.");
  }

  const role = user.role || "client";
  const roleLabels = {admin:"Администратор", client:"Клиент", professional:"Майстор", company:"Фирма"};
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("bg");

  accountTitle.textContent = `Здравей, ${user.name.trim().split(/\s+/)[0]}!`;
  if (user.profilePhoto) {
    const image = document.createElement("img");
    image.className = "account-avatar-photo";
    image.src = user.profilePhoto;
    image.alt = "";
    accountAvatar.replaceChildren(image);
  } else {
    accountAvatar.textContent = initials;
  }
  accountName.textContent = user.name;
  accountEmail.textContent = user.email;
  accountRole.textContent = roleLabels[role] || "Потребител";
  accountSettingsForm.elements.name.value = user.name;
  accountSettingsForm.elements.email.value = user.email;
  accountSettingsForm.elements.phone.value = user.phone || "";
  accountSettingsForm.elements.city.value = user.city || "";
  document.querySelector("#account-profile-name").textContent = user.name;
  document.querySelector("#account-profile-email").textContent = user.email;
  document.querySelector("#account-profile-phone").textContent = user.phone || "Не е посочен";
  document.querySelector("#account-profile-city").textContent = user.city || "Не е посочено";
  document.querySelector("#account-profile-role").textContent = roleLabels[role] || "Потребител";
  const isProfessional = role === "professional" || role === "company";
  accountSettingsStatus.textContent = "";
  accountSettingsStatus.classList.remove("error");
  accountPrivacyStatus.textContent = "";
  accountPrivacyStatus.classList.remove("error");
  accountProjectStatus.textContent = "";
  accountProjectStatus.classList.remove("error");
  accountListingStatus.textContent = "";
  accountListingStatus.classList.remove("error");
  accountWorkLabel.textContent = isProfessional ? "Обяви" : "Заявки";
  accountWorkTitle.textContent = isProfessional ? "Моите обяви" : "Моите заявки";
  accountWorkDescription.textContent = isProfessional
    ? "Управлявай обявите за услугите, които предлагаш."
    : "Заявки за проекти, изпратени от твоя профил.";
  accountProjectForm.hidden = isProfessional;
  accountListingForm.hidden = !isProfessional;
  populateListingOptions();
  if (!isProfessional) {
    accountProjectForm.elements.name.value = user.name;
    accountProjectForm.elements.phone.defaultValue = user.phone || "";
    void populateProjectProfessionals();
  }
  openAccountView("profile");
  accountOverlay.hidden = false;
}

async function populateProjectProfessionals() {
  const select = accountProjectForm.elements.professionalId;
  const status = accountProjectStatus;
  select.replaceChildren(new Option("Зареждане на майсторите…", ""));
  select.disabled = true;
  try {
    const response = await fetch("/api/professionals");
    const result = await response.json().catch(() => []);
    if (!response.ok) throw new Error(result.message || "Майсторите не бяха заредени.");
    select.replaceChildren(new Option("Избери майстор", ""));
    result.forEach((professional) => {
      const option = new Option(`${professional.name} · ${professional.service}, ${professional.city}`, professional.id);
      option.dataset.service = professional.service;
      option.dataset.city = professional.city;
      select.add(option);
    });
    select.disabled = result.length === 0;
    if (!result.length) {
      select.replaceChildren(new Option("Няма публикувани майстори", ""));
      status.textContent = "Все още няма публикувани майстори, до които да изпратиш заявка.";
      status.classList.add("error");
    }
  } catch (error) {
    select.replaceChildren(new Option("Майсторите не бяха заредени", ""));
    status.textContent = error.message;
    status.classList.add("error");
  }
}

let projectAvailabilityRequest = 0;
accountProjectForm.elements.professionalId.addEventListener("change", async (event) => {
  const professionalId = event.currentTarget.value;
  const requestId = ++projectAvailabilityRequest;
  accountProjectCalendar.clear(professionalId ? "Зареждане на свободните дати…" : undefined);
  if (!professionalId) return;
  accountProjectStatus.textContent = "";
  accountProjectStatus.classList.remove("error");
  try {
    const response = await fetch(`/api/professionals/${encodeURIComponent(professionalId)}`);
    const profile = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(profile.message || "Графикът на майстора не беше зареден.");
    if (requestId !== projectAvailabilityRequest) return;
    accountProjectCalendar.setUnavailableDates(profile.busyDates);
  } catch (error) {
    if (requestId !== projectAvailabilityRequest) return;
    accountProjectCalendar.clear(error.message);
    accountProjectStatus.textContent = error.message;
    accountProjectStatus.classList.add("error");
  }
});

function populateListingOptions() {
  const serviceSelect = accountListingForm.elements.service;
  const citySelect = accountListingForm.elements.city;
  if (serviceSelect.options.length === 0) {
    [...serviceFilter.options].filter((option) => option.value !== "all").forEach((option) => {
      serviceSelect.add(new Option(option.textContent, option.value));
    });
  }
  if (citySelect.options.length === 0) {
    [...locationFilter.options].filter((option) => option.value !== "").forEach((option) => {
      citySelect.add(new Option(option.textContent, option.value));
    });
  }
}

function openAccountView(view) {
  accountPanels.forEach((panel) => { panel.hidden = panel.dataset.accountPanel !== view; });
  accountNav.querySelectorAll("[data-account-view]").forEach((button) => {
    const active = button.dataset.accountView === view;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (view === "requests") void loadAccountWork();
}

function accountAuthHeaders() {
  const signedIn = getAuthUser();
  if (!signedIn) throw new Error("Сесията е изтекла. Влезте отново.");
  return {"X-StroiHub":"1"};
}

async function loadAccountWork() {
  accountWorkList.replaceChildren();
  accountWorkList.textContent = "Зареждане...";
  try {
    const user = getAuthUser();
    const isProfessional = user?.role === "professional" || user?.role === "company";
    const response = await StroiSession.request(isProfessional ? "/api/account/listings" : "/api/account/projects", {
      headers:accountAuthHeaders()
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Неуспешно зареждане на данните.");
    accountWorkList.replaceChildren();
    if (!result.length) {
      const empty = document.createElement("p");
      empty.className = "account-empty-state";
      empty.textContent = isProfessional
        ? "Все още нямаш обяви. Попълни формата, за да публикуваш първата си услуга."
        : "Все още нямаш изпратени заявки. Можеш да добавиш проект от формата по-долу.";
      accountWorkList.append(empty);
      return;
    }
    result.forEach((item) => {
      const card = document.createElement("article");
      card.className = "account-record-card";
      const title = document.createElement("strong");
      title.textContent = isProfessional ? `${item.service} · ${item.city}` : `${item.professionalName || "Майстор"} · ${item.status || "Изпратено"}`;
      const description = document.createElement("p");
      description.textContent = item.description;
      const date = document.createElement("small");
      date.textContent = new Date(item.createdAt).toLocaleDateString("bg-BG");
      card.append(title, description, date);
      accountWorkList.append(card);
    });
  } catch (error) {
    accountWorkList.replaceChildren();
    const message = document.createElement("p");
    message.className = "account-form-status error";
    message.textContent = error.message;
    accountWorkList.append(message);
  }
}

async function revokeCurrentSession() {
  const signedIn = getAuthUser();
  if (!signedIn) return;
  const response = await StroiSession.request("/api/auth/logout", {
    method:"POST",
    headers:{"X-StroiHub":"1"}
  });
  if (!response.ok) throw new Error("Сесията не беше прекратена. Опитайте отново.");
}

async function logoutUser() {
  if (!await confirmExit()) return;
  try {
    await revokeCurrentSession();
  } catch (error) {
    showToast(error.message);
    return;
  }
  clearAuthSession();
  window.location.reload();
}

async function switchAccount() {
  try {
    await revokeCurrentSession();
  } catch (error) {
    showToast(error.message);
    return;
  }
  clearAuthSession();
  accountOverlay.hidden = true;
  setAuthMode("login");
  updateHeaderUser();
}

async function updatePlanLink() {
  const label = document.querySelector(".pricing-link span");
  const user = getAuthUser();
  label.textContent = "Абонамент";
  if (!["professional","company"].includes(user?.role)) return;
  try {
    const response = await StroiSession.request("/api/account/plan");
    if (!response.ok) return;
    const account = await response.json();
    if (account.end && user.id === getAuthUser()?.id) label.textContent = "Моят абонамент";
  } catch {
    // Keep the plans page accessible when the status cannot be loaded.
  }
}
window.addEventListener("pageshow", event => { if (event.persisted) updatePlanLink(); });
function updateHeaderUser() {
  updatePlanLink();
  const user = getAuthUser();
  if (!user) {
    const login = document.createElement("a");
    login.className = "auth-button login-button";
    login.textContent = "Вход";
    login.href = "login.html";
    const register = document.createElement("a");
    register.className = "auth-button register-button";
    register.textContent = "Регистрирай се";
    register.href = "signup.html";
    headerActions.replaceChildren(login, register);
    return;
  }
  const login = document.createElement("button");
  login.type = "button";
  login.className = "auth-button login-button";
  if (user.profilePhoto) {
    const image = document.createElement("img");
    image.className = "auth-profile-photo";
    image.src = user.profilePhoto;
    image.alt = "";
    login.append(image);
  }
  login.append(document.createTextNode("Моят профил"));
  login.setAttribute("aria-label", `Моят профил: ${user.name}`);
  login.addEventListener("click", () => {
    window.location.href = getDashboardPath(user.role);
  });
  const register = document.createElement("button");
  register.type = "button";
  register.className = "auth-button register-button";
  register.textContent = "Изход";
  register.addEventListener("click", logoutUser);
  headerActions.replaceChildren(login, register);
}

function setAuthMode(mode, role) {
  authMode = mode;
  const isRegister = mode === "register";
  authTitle.textContent = isRegister ? "Създайте своя профил" : "Влезте във вашия профил";
  authSubtitle.textContent = isRegister
    ? "Създайте профил, за да запазвате любими специалисти и да управлявате заявките си."
    : "Влезте, за да изпращате запитвания и да управлявате заявките си.";
  authSubmit.textContent = isRegister ? "Създай профил" : "Вход";
  document.querySelectorAll(".auth-tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.authMode === mode));
  document.querySelectorAll(".register-only").forEach((item) => {
    item.hidden = !isRegister;
    item.querySelectorAll("input,select,textarea").forEach((input) => { input.disabled = !isRegister; });
  });
  document.querySelectorAll(".login-only").forEach((item) => { item.hidden = isRegister; });
  document.querySelector("#auth-switch").innerHTML = isRegister
    ? 'Вече имате профил? <button type="button" data-auth-mode="login">Влезте в профила си</button>'
    : 'Нямате профил? <button type="button" data-auth-mode="register">Създайте го безплатно</button>';
  authMessage.textContent = "";
  authMessage.classList.remove("error");
  authForm.reset();
  authForm.elements.password.minLength = isRegister ? 15 : 6;
  authForm.elements.password.placeholder = isRegister ? "Минимум 15 символа" : "Въведи паролата си";
  authForm.elements.confirmPassword.minLength = 15;
  if (isRegister && role) {
    const roleOption = authForm.querySelector(`input[name="role"][value="${role}"]`);
    if (!roleOption) throw new Error(`Registration role not found: ${role}`);
    roleOption.checked = true;
  }
  authOverlay.hidden = false;
  authForm.querySelector("input:not([type=checkbox])").focus();
}

document.querySelectorAll("[data-auth]").forEach((button) => button.addEventListener("click", () => {
  const {auth, authRole} = button.dataset;
  if (auth === "register") {
    window.location.href = authRole === "professional"
      ? "professional-signup.html"
      : authRole === "client" ? "client-signup.html" : "signup.html";
    return;
  }
  setAuthMode(auth, authRole);
}));
menuButton.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("mobile-open");
  headerActions.classList.toggle("mobile-open", isOpen);
  siteHeader.classList.toggle("menu-open", isOpen);
  menuButton.setAttribute("aria-expanded", String(isOpen));
  menuButton.setAttribute("aria-label", isOpen ? "Затвори меню" : "Отвори меню");
});
navSections.forEach(({link, section}) => link.addEventListener("click", (event) => {
  event.preventDefault();
  closeMobileMenu();
  selectHeaderLink(link);
  waitForNavigation();
  if (window.location.hash !== link.hash) {
    window.history.pushState(null, "", link.hash);
  }
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  window.requestAnimationFrame(() => section.scrollIntoView({behavior, block:"start"}));
}));
function setupGuide() {
  const steps = document.querySelectorAll(".guide-list button");
  const scenes = document.querySelectorAll(".guide-demo");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false, current = 0, timer;
  function show(index) {
    current = index;
    steps.forEach((step, i) => {
      step.setAttribute("aria-pressed", String(i === index));
      scenes[i].hidden = i !== index;
    });
  }
  function sync() {
    clearInterval(timer);
    if (!reduced.matches && visible && !document.hidden) {
      timer = setInterval(() => show((current + 1) % steps.length), 5500);
    }
  }
  steps.forEach((step, i) => step.addEventListener("click", () => {
    show(i);
    sync();
  }));
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, {threshold:0.35}).observe(document.querySelector(".guide-stage"));
  sync();
}
setupGuide();
const benefitActions = {
  search: "Използвай търсачката, за да филтрираш майстори по услуга и град.",
  profiles: "Отвори профил на майстор от секцията с най-търсените специалисти.",
  contact: "Изпрати запитване и се свържи директно с подходящ специалист.",
  planning: "Разгледай стъпките, за да организираш проекта си по-лесно."
};
document.querySelectorAll(".benefit-card").forEach((card) => card.addEventListener("click", () => {
  showToast(benefitActions[card.dataset.benefit]);
}));
document.querySelector("[data-auth-close]").addEventListener("click", () => { authOverlay.hidden = true; });
document.querySelector("[data-account-close]").addEventListener("click", () => { accountOverlay.hidden = true; });
document.querySelector("[data-account-logout]").addEventListener("click", logoutUser);
document.querySelector("[data-account-switch]").addEventListener("click", switchAccount);
document.querySelectorAll("[data-account-delete]").forEach((button) => button.addEventListener("click", async () => {
  if (!await confirmAccountDeletion()) return;
  accountPrivacyStatus.textContent = "Изтриване на профила...";
  accountPrivacyStatus.classList.remove("error");
  try {
    const response = await StroiSession.request("/api/account", {method:"DELETE", headers:accountAuthHeaders()});
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Профилът не беше изтрит.");
    const user = StroiSession.user();
    if (user) localStorage.removeItem(`stroihub_${user.role === "client" ? "client" : "professional"}_dashboard_${user.id}_profile`);
    clearAuthSession();
    accountOverlay.hidden = true;
    updateHeaderUser();
    setAuthMode("login");
    showToast(result.message);
  } catch (error) {
    accountPrivacyStatus.textContent = error.message;
    accountPrivacyStatus.classList.add("error");
  }
}));
accountNav.addEventListener("click", (event) => {
  const button = event.target.closest("[data-account-view]");
  if (button) openAccountView(button.dataset.accountView);
});
document.querySelectorAll("[data-account-open-view]").forEach((button) => {
  button.addEventListener("click", () => openAccountView(button.dataset.accountOpenView));
});
accountOverlay.addEventListener("click", (event) => { if (event.target === accountOverlay) accountOverlay.hidden = true; });
authOverlay.addEventListener("click", (event) => { if (event.target === authOverlay) authOverlay.hidden = true; });
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    authOverlay.hidden = true;
    accountOverlay.hidden = true;
  }
});
document.addEventListener("click", (event) => {
  const modeButton = event.target.closest("[data-auth-mode]");
  if (modeButton?.dataset.authMode === "register") {
    window.location.href = "signup.html";
    return;
  }
  if (modeButton) setAuthMode(modeButton.dataset.authMode);
});
document.querySelectorAll("[data-toggle-password]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = button.parentElement.querySelector("input");
    input.type = input.type === "password" ? "text" : "password";
    button.textContent = input.type === "password" ? "Покажи" : "Скрий";
    button.setAttribute("aria-label", input.type === "password" ? "Покажи паролата" : "Скрий паролата");
    button.setAttribute("aria-pressed", String(input.type === "text"));
  });
});
accountSettingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  accountSettingsStatus.textContent = "Запазване...";
  accountSettingsStatus.classList.remove("error");
  const data = new FormData(accountSettingsForm);
  try {
    const response = await StroiSession.request("/api/account", {
      method:"PUT",
      headers:{...accountAuthHeaders(), "Content-Type":"application/json"},
      body:JSON.stringify({name:data.get("name"), email:data.get("email"), phone:data.get("phone"), city:data.get("city")})
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Промените не бяха запазени.");
    const storage = localStorage.getItem("stroihub_user") ? localStorage : sessionStorage;
    storage.setItem("stroihub_user", JSON.stringify(result.user));
    accountTitle.textContent = `Здравей, ${result.user.name.trim().split(/\s+/)[0]}!`;
    accountAvatar.textContent = result.user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("bg");
    accountName.textContent = result.user.name;
    accountEmail.textContent = result.user.email;
    accountRole.textContent = result.user.role === "professional" ? "Майстор" : result.user.role === "company" ? "Фирма" : "Клиент";
    document.querySelector("#account-profile-name").textContent = result.user.name;
    document.querySelector("#account-profile-email").textContent = result.user.email;
    document.querySelector("#account-profile-phone").textContent = result.user.phone || "Не е посочен";
    accountProjectForm.elements.phone.defaultValue = result.user.phone || "";
    document.querySelector("#account-profile-city").textContent = result.user.city || "Не е посочено";
    accountSettingsStatus.textContent = "Промените са запазени.";
    if (result.user.profilePhoto) {
      const image = document.createElement("img");
      image.className = "account-avatar-photo";
      image.src = result.user.profilePhoto;
      image.alt = "";
      accountAvatar.replaceChildren(image);
    }
    updateHeaderUser();
  } catch (error) {
    accountSettingsStatus.textContent = error.message;
    accountSettingsStatus.classList.add("error");
  }
});

accountProjectForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(accountProjectForm);
  if (!data.get("preferredPeriod")) {
    accountProjectStatus.textContent = "Избери начало и край на свободен период от календара.";
    accountProjectStatus.classList.add("error");
    return;
  }
  accountProjectStatus.textContent = "Изпращане...";
  accountProjectStatus.classList.remove("error");
  try {
    const response = await StroiSession.request("/api/projects", {
      method:"POST",
      headers:{...accountAuthHeaders(), "Content-Type":"application/json"},
      body:JSON.stringify({
        name:data.get("name"),
        description:data.get("description"),
        professionalId:data.get("professionalId"),
        service:accountProjectForm.elements.professionalId.selectedOptions[0]?.dataset.service,
        city:accountProjectForm.elements.professionalId.selectedOptions[0]?.dataset.city,
        preferredPeriod:data.get("preferredPeriod")
      })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Заявката не беше изпратена.");
    accountProjectForm.reset();
    accountProjectCalendar.clear();
    accountProjectStatus.textContent = "Заявката е изпратена успешно.";
    await loadAccountWork();
  } catch (error) {
    accountProjectStatus.textContent = error.message;
    accountProjectStatus.classList.add("error");
  }
});

accountListingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  accountListingStatus.textContent = "Публикуване...";
  accountListingStatus.classList.remove("error");
  const data = new FormData(accountListingForm);
  try {
    const response = await StroiSession.request("/api/account/listings", {
      method:"POST",
      headers:{...accountAuthHeaders(), "Content-Type":"application/json"},
      body:JSON.stringify({service:data.get("service"), city:data.get("city"), description:data.get("description")})
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Обявата не беше публикувана.");
    accountListingForm.reset();
    accountListingStatus.textContent = "Обявата е публикувана.";
    await loadAccountWork();
  } catch (error) {
    accountListingStatus.textContent = error.message;
    accountListingStatus.classList.add("error");
  }
});
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(authForm);
  if (authMode === "register" && data.get("password") !== data.get("confirmPassword")) {
    authMessage.textContent = "Паролите не съвпадат.";
    authMessage.classList.add("error");
    return;
  }
  const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
  const payload = authMode === "register"
    ? {name:data.get("name"), email:data.get("email"), password:data.get("password"), role:data.get("role"), phone:data.get("phone"), city:data.get("city")}
    : {email:data.get("email"), password:data.get("password"), remember:data.has("remember"),
       challenge:data.get("cf-turnstile-response")};
  authSubmit.disabled = true;
  try {
    const response = await StroiSession.request(endpoint, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)});
    if (authMode === "login" && response.status === 429) {
      await StroiSession.waitForLogin(authForm, response);
      return;
    }
    const result = await response.json().catch(() => ({}));
    if (result.siteKey) await StroiSession.showChallenge(authForm, result.siteKey);
    if (!response.ok) throw new Error(result.message || "Възникна проблем. Опитайте отново.");
    if (!result.user?.name || !result.user?.email) {
      throw new Error("Сървърът върна непълни данни за профила. Опитайте отново.");
    }
    StroiSession.save(result.user, payload.remember);
    authOverlay.hidden = true;
    window.location.href = getDashboardPath(result.user.role);
  } catch (error) {
    authMessage.textContent = error.message;
    authMessage.classList.add("error");
  } finally {
    authSubmit.disabled = false;
  }
});

document.querySelector("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  renderProfessionals();
  document.querySelector("#professionals").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
});

const categoryPhotos = {
  "Строителство":"construction",
  "Къртене и извозване":"demolition-removal",
  "Покриви":"roofing",
  "ВиК услуги":"plumbing",
  "Електроуслуги":"electrical-service",
  "Отопление и климатизация":"hvac",
  "Гипсокартон":"drywall",
  "Шпакловка и боядисване":"painting",
  "Плочки и настилки":"tiling-flooring",
  "Изолации":"insulation",
  "Дограма и врати":"windows-doors",
  "Мебели и монтаж":"furniture",
  "Почистване":"cleaning",
  "Двор и градина":"garden",
  "Сигурност и видеонаблюдение":"security-cameras",
  "Металообработване и заваряване":"welding",
  "Ремонт на уреди":"appliance-repair",
  "Външни конструкции":"outdoor-pools",
  "Изкопни работи":"excavation",
  "Дезинфекция":"pest-control"
};
const categorySlugs = {
  "Строителство":"stroitelstvo",
  "Къртене и извозване":"kurtene-izvozvane",
  "Покриви":"pokrivi",
  "ВиК услуги":"vik-uslugi",
  "Електроуслуги":"elektro-uslugi",
  "Отопление и климатизация":"otoplenie-klimatizatsiya",
  "Гипсокартон":"gypsokarton",
  "Шпакловка и боядисване":"shpaklovka-boyadisvane",
  "Плочки и настилки":"plochki-nastilki",
  "Изолации":"izolatsii",
  "Дограма и врати":"dograma-vrati",
  "Мебели и монтаж":"mebeli-montazh",
  "Почистване":"pochistvane",
  "Двор и градина":"dvor-gradina",
  "Сигурност и видеонаблюдение":"sigurnost-videonablyudenie",
  "Металообработване и заваряване":"metalovarabotvane-zavaryavane",
  "Ремонт на уреди":"remont-na-uredii",
  "Външни конструкции":"vunshni-konstruktsii",
  "Изкопни работи":"izkopni-raboti",
  "Дезинфекция":"dezinfektsiya"
};
categoryCards.forEach(card => {
  const photo = document.createElement("img");
  photo.src = "images/services/" + categoryPhotos[card.dataset.category] + ".jpg";
  photo.alt = card.querySelector("b")?.textContent || "";
  photo.loading = "lazy";
  card.prepend(photo);

  const info = document.createElement("span");
  info.className = "category-info-link";
  info.setAttribute("role", "link");
  info.setAttribute("tabindex", "0");
  info.setAttribute("aria-label", `Информация за ${card.dataset.category}`);
  info.innerHTML = '<img src="images/icons/info.png" alt="" />';
  const slug = categorySlugs[card.dataset.category];
  const openInfo = (event) => {
    event.preventDefault();
    event.stopPropagation();
    window.location.href = `info.html#${slug}`;
  };
  info.addEventListener("click", openInfo);
  info.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") openInfo(event);
  });
  card.append(info);
});
categoryCards.forEach((card) => card.addEventListener("click", () => {
  updateServicePicker(card.dataset.filter || card.dataset.category);
  renderProfessionals();
  document.querySelector("#professionals").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
}));

document.querySelectorAll("[data-scroll-to]").forEach((button) => button.addEventListener("click", () => {
  const target = document.querySelector(`#${button.dataset.scrollTo}`);
  if (!target) throw new Error(`Scroll target not found: #${button.dataset.scrollTo}`);
  target.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
}));
document.querySelector("#contact-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = document.querySelector("#contact-status");
  const formData = new FormData(form);
  const topic = formData.get("topic");
  const customTopic = formData.get("topicOther");
  formData.delete("topicOther");
  if (topic === "Друго") formData.set("topic", customTopic);
  status.textContent = "Изпращане...";
  status.classList.remove("error");
  try {
    const response = await fetch("/api/contact", {
      method: "POST",
      headers: {"Content-Type": "application/json", "X-StroiHub":"1"},
      body: JSON.stringify(Object.fromEntries(formData))
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.message || "Съобщението не беше изпратено.");
    }
    form.reset();
    contactTopic.dispatchEvent(new Event("change"));
    status.textContent = result.message;
  } catch (error) {
    status.textContent = error.message;
    status.classList.add("error");
  }
});
const contactTopic = document.querySelector("#contact-topic");
const customTopicField = document.querySelector("#contact-custom-topic-field");
const customTopic = document.querySelector("#contact-custom-topic");
contactTopic.addEventListener("change", () => {
  const isCustomTopic = contactTopic.value === "Друго";
  customTopicField.hidden = !isCustomTopic;
  customTopic.disabled = !isCustomTopic;
  customTopic.required = isCustomTopic;
  if (isCustomTopic) requestAnimationFrame(() => {
    // Let the browser return focus from the topic picker first.
    if (!customTopic.disabled && document.activeElement === contactTopic) customTopic.focus();
  });
  else customTopic.value = "";
});
contactTopic.dispatchEvent(new Event("change"));
document.querySelectorAll("[data-toast]").forEach((button) => button.addEventListener("click", () => showToast(button.dataset.toast)));
// Loading profile cards can move the initial fragment below the viewport.
const initialTarget = location.hash === "#house-plan"
  ? document.getElementById("house-plan")
  : navSections.find(({link}) => link.hash === location.hash)?.section;
const profilesReady = renderProfessionals(true);
if (initialTarget && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
  const pending = new AbortController();
  for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    window.addEventListener(event, () => pending.abort(), {passive:true, signal:pending.signal});
  }
  const pageReady = new Promise(resolve => window.addEventListener("load", resolve, {once:true}));
  Promise.all([profilesReady, pageReady]).then(() => requestAnimationFrame(() => {
    if (!pending.signal.aborted && "#" + initialTarget.id === location.hash) {
      initialTarget.scrollIntoView({behavior:"instant"});
    }
    pending.abort();
  }));
}
updateHeaderUser();
const activatedPlan = sessionStorage.getItem("stroihub_activated_plan");
if (activatedPlan) {
  sessionStorage.removeItem("stroihub_activated_plan");
  showToast("Абонаментът " + activatedPlan + " е активен за 30 дни.");
}
