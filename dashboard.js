const dashboardRole = document.body.dataset.dashboard;
const isProfessionalDashboard = dashboardRole === "professional";
const toast = document.querySelector("#dashboard-toast");
const storagePrefix = `stroihub_${dashboardRole}_dashboard_${StroiSession.user()?.id || "preview"}`;
let toastTimeout;
let professionals = [];
let favoriteIds = [];
let isPreviewMode = false;
let selectedRequestProfessional = null;
let clientRequestCalendar = null;
const clientReviewDialog = document.querySelector("#review-dialog");
const clientReviewForm = document.querySelector("#client-review-form");

function readStoredValue(key, fallback) {
  const value = localStorage.getItem(`${storagePrefix}_${key}`);
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    localStorage.removeItem(`${storagePrefix}_${key}`);
    return fallback;
  }
}

function writeStoredValue(key, value) {
  try {
    localStorage.setItem(`${storagePrefix}_${key}`, JSON.stringify(value));
    return true;
  } catch {
    showToast("Промяната не може да бъде запазена в този браузър.");
    return false;
  }
}

function apiHeaders() {
  const signedIn = StroiSession.user();
  if (!signedIn) throw new Error("Сесията е изтекла. Влез отново.");
  return {"X-StroiHub":"1"};
}

async function apiRequest(url, options = {}) {
  const response = await StroiSession.request(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem("stroihub_user");
      sessionStorage.removeItem("stroihub_user");
      window.location.replace("login.html");
      throw new Error("Сесията е изтекла. Влез отново.");
    }
    throw new Error(result.message || "Заявката не беше изпълнена. Опитай отново.");
  }
  return result;
}

function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("show"), 3200);
}

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function getMatchingUser() {
  const storedUser = localStorage.getItem("stroihub_user") || sessionStorage.getItem("stroihub_user");
  if (!storedUser) return null;
  try {
    const user = JSON.parse(storedUser);
    const matchingRole = isProfessionalDashboard
      ? user.role === "professional" || user.role === "company"
      : user.role === "client";
    return matchingRole ? user : null;
  } catch {
    return null;
  }
}

function updateUserDisplay(name, profilePhoto = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] || name;
  const initials = parts.slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("bg-BG");
  document.querySelectorAll("[data-user-name]").forEach((element) => { element.textContent = name; });
  document.querySelectorAll("[data-first-name]").forEach((element) => { element.textContent = firstName; });
  document.querySelectorAll("[data-user-initials]").forEach((element) => {
    if (profilePhoto) {
      const image = document.createElement("img");
      image.src = profilePhoto;
      image.alt = "";
      element.replaceChildren(image);
    } else {
      element.textContent = initials;
    }
  });
  const professionalName = document.querySelector("[data-professional-name]");
  if (professionalName && isProfessionalDashboard) professionalName.textContent = name;
}

function initializeProfile() {
  const demoProfile = isProfessionalDashboard
    ? {name:"", city:"", phone:"", email:"", experience:"", description:""}
    : {name:"", email:"", city:"", phone:""};
  const savedProfile = readStoredValue("profile", {});
  const user = getMatchingUser();
  if (isProfessionalDashboard && user?.role === "company") professionalWorkspace.setupCompany(user);
  const publicProfileMenuLink = document.querySelector("#public-profile-menu-link");
  if (publicProfileMenuLink) {
    if (user?.id) publicProfileMenuLink.href = `professional-profile.html?id=${encodeURIComponent(user.id)}`;
    else publicProfileMenuLink.href = "login.html";
    if (dashboardSession && isProfessionalDashboard) {
      void apiRequest("/api/account", {headers:apiHeaders()}).then((account) => {
        if (account?.user?.role === "company") professionalWorkspace.loadCompanyDetails(account.user);
        if (account?.user?.id) {
          publicProfileMenuLink.href = `professional-profile.html?id=${encodeURIComponent(account.user.id)}`;
        }
      }).catch(() => {});
    }
  }
  const profile = {
    ...demoProfile,
    ...(user?.name ? {name:user.name} : {}),
    ...(user?.email ? {email:user.email} : {}),
    ...(user?.phone ? {phone:user.phone} : {}),
    ...(user?.city ? {city:user.city} : {}),
    ...(user?.profileDescription ? {description:user.profileDescription} : {}),
    ...(user?.experience !== undefined ? {experience:String(user.experience)} : {}),
    ...savedProfile
  };
  updateUserDisplay(profile.name, user?.profilePhoto || "");

  const profileForm = document.querySelector("#client-profile-form");
  if (profileForm) {
    for (const [field, value] of Object.entries(profile)) {
      if (profileForm.elements[field] && value) profileForm.elements[field].value = value;
    }
    if (profile.requestNotifications !== undefined) profileForm.elements.requestNotifications.checked = profile.requestNotifications;
    if (profile.reviewNotifications !== undefined) profileForm.elements.reviewNotifications.checked = profile.reviewNotifications;
  }

  const professionalForm = document.querySelector("#professional-profile-form");
  if (professionalForm) {
    for (const [field, value] of Object.entries(profile)) {
      const input = professionalForm.elements[field];
      if (!input || value === undefined || value === null) continue;
      if (input.type === "checkbox") input.checked = Boolean(value);
      else if (value !== "") input.value = value;
    }
    updateProfessionalSummary(professionalForm);
  }

}

function updateProfessionalSummary(form) {
  const name = form.elements.namedItem("name")?.value.trim() || "";
  const city = form.elements.namedItem("city")?.value.trim() || "";
  const experience = form.elements.namedItem("experience")?.value || "";
  const description = form.elements.namedItem("description")?.value.trim() || "";
  const summaryName = document.querySelector("[data-professional-name]");
  const summary = document.querySelector(".profile-summary-copy");
  if (summaryName) summaryName.textContent = name;
  if (summary) {
    const location = summary.querySelector("[data-professional-location]");
    const summaryDescription = summary.querySelector("[data-professional-description]");
    if (location) location.textContent = `${city}${experience ? ` · ${experience} години опит` : ""}`;
    if (summaryDescription) summaryDescription.textContent = description;
  }
}

function initializeSectionNavigation() {
  if (isProfessionalDashboard) professionalWorkspace.init(isPreviewMode);
  else clientWorkspace.init();
}

document.querySelector("#remove-account").addEventListener("click", async () => {
  if (!await confirmAccountDeletion()) return;
  try {
    const response = await StroiSession.request("/api/account", {method:"DELETE", headers:{"X-StroiHub":"1"}});
    if (!response.ok) throw new Error("Профилът не беше изтрит. Провери дали си влязъл.");
    localStorage.removeItem(storagePrefix + "_profile");
    StroiSession.clear();
    location.replace("index.html");
  } catch (error) { showToast(error.message); }
});

function initializeLogout() {
  document.querySelectorAll("[data-logout]").forEach((button) => button.addEventListener("click", async () => {
    if (!await confirmExit()) return;
    StroiSession.request("/api/auth/logout", {method:"POST", headers:{"X-StroiHub":"1"}})
      .then((response) => {
        if (!response.ok && response.status !== 401) throw new Error("Не успяхме да прекратим сесията. Опитай отново.");
        localStorage.removeItem("stroihub_user");
        sessionStorage.removeItem("stroihub_user");
        window.location.href = "index.html";
      })
      .catch((error) => showToast(error.message));
  }));
}

function initializePreviewMode() {
  isPreviewMode = true;
  document.querySelector(".data-tools").hidden = true;
  document.body.classList.add("demo-preview");

  const headerUser = document.querySelector(".header-user");
  if (headerUser) {
    const login = createTextElement("a", "text-button", "Вход");
    login.href = "login.html";
    const register = createTextElement("a", "button button-primary button-small", "Създай профил");
    register.href = "signup.html";
    headerUser.replaceChildren(login, register);
  }

  const main = document.querySelector(".dashboard-main");
  if (main) {
    const notice = document.createElement("aside");
    notice.className = "preview-notice";
    notice.setAttribute("role", "note");
    notice.append(
      createTextElement("strong", "", "Преглеждате таблото без вход."),
      createTextElement("span", "", "Личните данни и действията се показват след вход в профила."),
      Object.assign(document.createElement("a"), {href:"login.html", textContent:"Влезте в профила си"})
    );
    main.prepend(notice);
  }

  document.querySelectorAll("#client-profile-form, #professional-profile-form").forEach((form) => {
    form.hidden = true;
  });
  document.querySelectorAll("[data-open-dialog], [data-toggle-panel]").forEach((button) => {
    button.disabled = true;
    button.title = "Влезте в профила си, за да използвате тази функция.";
  });

  const profileSection = document.querySelector("#profile");
  if (profileSection) {
    profileSection.append(createTextElement("p", "preview-hint", "Влезте, за да преглеждате и редактирате данните на профила."));
  }

  if (isProfessionalDashboard) {
    document.querySelector("#service-list")?.replaceChildren(createTextElement("p", "empty-copy", "Влезте, за да преглеждате и управлявате услугите."));
    document.querySelector("#portfolio-grid")?.replaceChildren(createTextElement("p", "empty-copy", "Влезте, за да преглеждате и управлявате портфолиото."));
    document.querySelector("#incoming-requests")?.replaceChildren(createTextElement("p", "empty-copy", "Влезте, за да преглеждате получените запитвания."));
    document.querySelectorAll("[data-active-service-count], [data-incoming-request-count]").forEach((element) => { element.textContent = "—"; });
  } else {
    document.querySelector("#request-list")?.replaceChildren(createTextElement("p", "empty-copy", "Влезте, за да преглеждате личните си запитвания."));
    document.querySelector("#favorite-list")?.replaceChildren(createTextElement("p", "empty-copy", "Влезте, за да преглеждате запазените специалисти."));
    document.querySelector("#activity-list")?.replaceChildren(createTextElement("li", "", "Влезте, за да преглеждате известията."));
  }
}

function renderFavorites() {
  const list = document.querySelector("#favorite-list");
  const count = document.querySelector("[data-favorites-count]");
  if (isPreviewMode) {
    if (count) count.textContent = "—";
    if (list) list.replaceChildren(createTextElement("p", "empty-copy", "Влезте, за да преглеждате запазените специалисти."));
    return;
  }
  if (count) count.textContent = String(favoriteIds.length);
  document.querySelectorAll("[data-favorite]").forEach((button) => {
    const selected = favoriteIds.includes(button.dataset.favorite);
    button.setAttribute("aria-pressed", String(selected));
    button.setAttribute("aria-label", selected ? "Премахни от любими" : "Добави в любими");
    button.title = selected ? "Премахни от любими" : "Добави в любими";
    button.textContent = selected ? "♥" : "♡";
  });
  if (!list) return;
  clientWorkspace.clearCards(list);
  const savedProfessionals = professionals.filter((professional, index, entries) =>
    favoriteIds.includes(professional.id) && entries.findIndex((entry) => entry.id === professional.id) === index
  );
  if (!savedProfessionals.length) {
    list.append(createTextElement("p", "empty-copy", "Запази профил, за да го намериш лесно по-късно."));
    return;
  }
  savedProfessionals.forEach((professional) => {
    list.append(createClientCard(professional));
  });
}

async function initializeFavorites() {
  const buttons = [...document.querySelectorAll("[data-favorite]")];
  if (!buttons.length && !document.querySelector("#favorite-list")) return;
  const list = document.querySelector("#favorite-list");
  try {
    favoriteIds = await apiRequest("/api/account/favorites", {headers:apiHeaders()});
  } catch (error) {
    if (list) list.replaceChildren(createTextElement("p", "empty-copy", error.message));
    else showToast(error.message);
    return;
  }
  renderFavorites();
  buttons.forEach((button) => button.addEventListener("click", () => { void toggleFavorite(button.dataset.favorite); }));
}

async function toggleFavorite(professionalId) {
  const updated = favoriteIds.includes(professionalId)
    ? favoriteIds.filter((id) => id !== professionalId)
    : [...favoriteIds, professionalId];
  try {
    favoriteIds = await apiRequest("/api/account/favorites", {
      method:"PUT",
      headers:{...apiHeaders(), "Content-Type":"application/json"},
      body:JSON.stringify({professionalIds:updated})
    });
    renderFavorites();
    showToast(favoriteIds.includes(professionalId) ? "Профилът е добавен в любимите." : "Профилът е премахнат от любимите.");
  } catch (error) {
    showToast(error.message);
  }
}

function normalizeServiceCategory(value) {
  return value.replace(/\s+/g, "").toLocaleLowerCase("bg");
}

function renderProfessionalCards(service = "", city = "") {
  const grid = document.querySelector("#professional-grid");
  if (!grid) return;
  const filtered = professionals.filter((professional) =>
    (!service ||
      professional.service === service ||
      professional.serviceCategories?.some((category) =>
        normalizeServiceCategory(category) === normalizeServiceCategory(service)
      )) &&
    (!city || professional.city.toLocaleLowerCase("bg").includes(city.toLocaleLowerCase("bg")))
  );
  clientWorkspace.clearCards(grid);
  filtered.forEach(professional => grid.append(createClientCard(professional)));
  const emptyState = document.querySelector("#no-results");
  if (emptyState) {
    emptyState.hidden = filtered.length > 0;
    emptyState.textContent = professionals.length
      ? "Не открихме специалисти по тези критерии. Промени населеното място или избери друга категория."
      : "Все още няма публикувани профили. Опитай отново по-късно.";
  }
  const feedback = document.querySelector("#search-feedback");
  if (feedback) feedback.textContent = `Намерени профили: ${filtered.length}.`;
  renderFavorites();
}

function createClientCard(professional) {
    const card = document.createElement("article");
    card.className = "maker";
    const image = document.createElement("img");
    image.className = "professional-image";
    image.loading = "lazy";
    image.src = professional.profilePhoto
      || getGeneratedProfessionalPhotoUrl(professional.serviceCategories?.[0], professional.id);
    image.alt = professional.profilePhoto
      ? `Снимка на ${professional.name}`
      : "Илюстративен портрет, не е реална снимка на специалиста.";
    const content = document.createElement("div");
    content.className = "professional-card-body";
    content.append(createTextElement("span", "service-tag", professional.service));
    content.append(
      createTextElement("h3", "", professional.name)
    );
    addWorkConfirmation(content, professional.reviews);
    const ratings = (Array.isArray(professional.reviews) ? professional.reviews : [])
      .filter((review) => professional.isDemo ? review.isDemo : !review.isDemo)
      .map((review) => Number(review.rating))
      .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
    if (ratings.length) {
      const average = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
      content.append(createTextElement("p", "rating-line", `Оценка ${average.toFixed(1)} / 5 · ${ratings.length} ${ratings.length === 1 ? "отзив" : "отзива"}`));
    }
    content.append(
      createTextElement("p", "maker-city", professional.city + (professional.isDemo ? " · Примерен профил" : ""))
    );
    const actions = document.createElement("div");
    actions.className = "card-actions";
    const profileLink = createTextElement("a", "client-profile-link", "Виж профила");
    profileLink.href = `professional-profile.html?id=${encodeURIComponent(professional.id)}`;
    if (isPreviewMode) {
      const loginLink = createTextElement("a", "button button-outline button-small", "Вход за заявка");
      loginLink.href = "login.html";
      actions.append(profileLink, loginLink);
    } else {
      const favorite = createTextElement("button", "favorite-button", "");
      favorite.type = "button";
      favorite.dataset.favorite = professional.id;
      favorite.setAttribute("aria-pressed", String(favoriteIds.includes(professional.id)));
      favorite.setAttribute("aria-label", favoriteIds.includes(professional.id) ? "Премахни от любими" : "Добави в любими");
      favorite.title = favoriteIds.includes(professional.id) ? "Премахни от любими" : "Добави в любими";
      favorite.textContent = favoriteIds.includes(professional.id) ? "♥" : "♡";
      favorite.addEventListener("click", () => { void toggleFavorite(professional.id); });
      const request = createTextElement("button", "button button-outline button-small", "Изпрати заявка");
      request.type = "button";
      request.addEventListener("click", () => openRequestDialog(professional));
      actions.append(profileLink, favorite, request);
    }
    card.append(image, content, actions);
    clientWorkspace.decorate(card, professional);
    return card;
}

function loadSearchCities(select, feedback) {
  fetch("locations.json")
    .then((response) => {
      if (!response.ok) throw new Error(`Неуспешно зареждане на градовете (${response.status}).`);
      return response.json();
    })
    .then((citiesByRegion) => {
      const selectedCity = select.value;
      const cities = [...new Set(Object.values(citiesByRegion).flat())]
        .sort((left, right) => left.localeCompare(right, "bg"));
      select.replaceChildren(
        new Option("Всички населени места", ""),
        ...cities.map((city) => new Option(city, city))
      );
      select.value = selectedCity;
    })
    .catch((error) => {
      console.error(error);
      feedback.textContent = "Списъкът с населени места не се зареди. Презареди страницата.";
    });
}

async function openRequestDialog(professional) {
  if (isPreviewMode) {
    window.location.href = "login.html";
    return;
  }
  const dialog = document.querySelector("#request-dialog");
  const form = document.querySelector("#new-request-form");
  if (!dialog || !form) return;
  const serviceSelect = form.elements.service;
  const citySelect = form.elements.city;
  const submit = form.querySelector('button[type="submit"]');
  const feedback = document.querySelector("#request-feedback");
  form.reset();
  selectedRequestProfessional = professional;
  clientRequestCalendar.clear("Зареждане на свободните дати…");
  form.elements.professionalId.value = professional.id;
  form.querySelector("#request-name").textContent = professional.name;
  const portrait = form.querySelector("#request-portrait");
  const fallback = () => getGeneratedProfessionalPhotoUrl(professional.serviceCategories?.[0], professional.id);
  portrait.onerror = () => { portrait.onerror = null; portrait.src = fallback(); };
  portrait.src = professional.profilePhoto || fallback();
  delete feedback.dataset.periodError;
  serviceSelect.replaceChildren(new Option("Зареждане на услугите…", ""));
  citySelect.replaceChildren(new Option("Зареждане на населените места…", ""));
  serviceSelect.disabled = true;
  citySelect.disabled = true;
  submit.disabled = true;
  feedback.textContent = "Зареждане на профила на майстора…";
  feedback.classList.remove("error");
  form.elements.phone.value = getMatchingUser()?.phone || "";
  dialog.showModal();
  dialog.scrollTop = 0;
  form.querySelector(".request-body").scrollTop = 0;
  try {
    const [professionalProfile, account] = await Promise.all([
      apiRequest(`/api/professionals/${encodeURIComponent(professional.id)}`),
      apiRequest("/api/account", {headers:apiHeaders()})
    ]);
    if (selectedRequestProfessional !== professional) return;
    form.elements.phone.value = account.user.phone?.trim() || "";
    const listings = Array.isArray(professionalProfile.listings) ? professionalProfile.listings : [];
    const services = [...new Set(listings.map((listing) => listing.service).filter(Boolean))];
    const cities = Array.isArray(professionalProfile.cities) ? professionalProfile.cities : [];
    if (!services.length || !cities.length) {
      throw new Error("Този майстор няма активни услуги или населени места за избор.");
    }

    serviceSelect.replaceChildren(...services.map(service => new Option(service, service)));
    serviceSelect.disabled = false;
    serviceSelect.value = services.includes(professional.service) ? professional.service : services[0];
    citySelect.replaceChildren(...cities.map(city => new Option(city, city)));
    citySelect.disabled = false;
    citySelect.value = cities.includes(professional.city) ? professional.city : cities[0];
    clientRequestCalendar.setUnavailableDates(professionalProfile.busyDates);
    if (!form.elements.phone.value) {
      feedback.textContent = "Добави телефон в профила си, преди да изпратиш заявка.";
      feedback.classList.add("error");
      return;
    }
    feedback.textContent = "";
    submit.disabled = false;
  } catch (error) {
    if (selectedRequestProfessional !== professional) return;
    selectedRequestProfessional = null;
    form.elements.professionalId.value = "";
    clientRequestCalendar.clear(error.message);
    feedback.textContent = error.message;
    feedback.classList.add("error");
  }
}

async function loadClientDirectory() {
  const grid = document.querySelector("#professional-grid");
  if (grid) grid.replaceChildren(createTextElement("p", "empty-copy", "Зареждане на профилите…"));
  try {
    professionals = await apiRequest("/api/professionals");
    clientWorkspace.updateCategories(professionals);
    const form = document.querySelector("#specialist-search");
    renderProfessionalCards(form.elements.service.value, form.elements.city.value);
  } catch (error) {
    if (grid) grid.replaceChildren(createTextElement("p", "empty-copy", error.message));
    const emptyState = document.querySelector("#no-results");
    if (emptyState) emptyState.hidden = true;
  }
}

function initializeClientSearch() {
  const form = document.querySelector("#specialist-search");
  if (!form) return;
  const searchFeedback = document.querySelector("#search-feedback");
  loadSearchCities(form.elements.city, searchFeedback);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    renderProfessionalCards(form.elements.service.value, form.elements.city.value);
    location.hash = "specialists";
  });
  document.querySelectorAll("[data-category-filter]").forEach((link) => link.addEventListener("click", () => {
    form.elements.service.value = link.dataset.categoryFilter;
    renderProfessionalCards(form.elements.service.value, form.elements.city.value);
  }));
  return loadClientDirectory();
}

function initializeProfilePhotoEditor(form, {previewId, initialsId, feedbackId}) {
  const photoInput = form.elements.profilePhoto;
  const nameField = form.elements.namedItem("name");
  const photoPreview = document.getElementById(previewId);
  const photoInitials = document.getElementById(initialsId);
  const photoFeedback = document.getElementById(feedbackId);
  const saveButton = form.querySelector('button[type="submit"]');
  if (!photoInput || !photoPreview || !photoInitials) return null;

  let existingPhoto = getMatchingUser()?.profilePhoto || "";
  let pendingPhoto = null;

  function getProfileName() {
    return nameField?.value?.trim() || getMatchingUser()?.name || "";
  }

  function showPhotoPreview(photo, name) {
    const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
      .map((part) => part[0]).join("").toLocaleUpperCase("bg-BG");
    if (photo) {
      photoPreview.src = photo;
      photoPreview.alt = `Профилна снимка на ${name}`;
      photoPreview.hidden = false;
      photoInitials.hidden = true;
    } else {
      photoPreview.removeAttribute("src");
      photoPreview.hidden = true;
      photoInitials.textContent = initials || "П";
      photoInitials.hidden = false;
    }
  }

  showPhotoPreview(existingPhoto, getProfileName());
  photoInput.addEventListener("change", async () => {
    if (photoFeedback) {
      photoFeedback.textContent = "";
      photoFeedback.classList.remove("error");
    }
    const file = photoInput.files?.[0];
    if (!file) {
      pendingPhoto = null;
      showPhotoPreview(existingPhoto, getProfileName());
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size === 0 || file.size > 2 * 1024 * 1024) {
      photoInput.value = "";
      pendingPhoto = null;
      showPhotoPreview(existingPhoto, getProfileName());
      if (photoFeedback) {
        photoFeedback.textContent = "Снимката трябва да е JPG, PNG или WebP и до 2 MB.";
        photoFeedback.classList.add("error");
      }
      return;
    }

    photoInput.disabled = true;
    if (saveButton) saveButton.disabled = true;
    try {
      pendingPhoto = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => {
          if (typeof reader.result === "string") resolve(reader.result);
          else reject(new Error("Изображението не може да бъде прочетено."));
        });
        reader.addEventListener("error", () => reject(new Error("Изображението не може да бъде прочетено.")));
        reader.readAsDataURL(file);
      });
      showPhotoPreview(pendingPhoto, getProfileName());
    } catch (error) {
      photoInput.value = "";
      pendingPhoto = null;
      showPhotoPreview(existingPhoto, getProfileName());
      if (photoFeedback) {
        photoFeedback.textContent = error.message;
        photoFeedback.classList.add("error");
      }
    } finally {
      photoInput.disabled = false;
      if (saveButton) saveButton.disabled = false;
    }
  });

  return {
    getPendingPhoto() {
      return pendingPhoto;
    },
    commit(photo, name) {
      existingPhoto = photo;
      pendingPhoto = null;
      photoInput.value = "";
      showPhotoPreview(existingPhoto, name);
      if (photoFeedback) {
        photoFeedback.textContent = "";
        photoFeedback.classList.remove("error");
      }
    }
  };
}

function initializeClientProfile() {
  const form = document.querySelector("#client-profile-form");
  if (!form) return;
  const photoEditor = initializeProfilePhotoEditor(form, {
    previewId:"client-profile-photo-preview",
    initialsId:"client-profile-photo-initials",
    feedbackId:"profile-photo-feedback"
  });
  const saveButton = form.querySelector('button[type="submit"]');

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const profile = {
      name:form.elements.name.value.trim(),
      email:form.elements.email.value.trim(),
      city:form.elements.city.value.trim(),
      phone:form.elements.phone.value.trim(),
      requestNotifications:form.elements.requestNotifications.checked,
      reviewNotifications:form.elements.reviewNotifications.checked
    };
    const feedback = document.querySelector("#profile-feedback");
    if (feedback) feedback.textContent = "Запазване…";
    if (saveButton) saveButton.disabled = true;
    try {
      const accountUpdate = {name:profile.name,email:profile.email,phone:profile.phone,city:profile.city};
      const pendingPhoto = photoEditor?.getPendingPhoto();
      if (pendingPhoto) accountUpdate.profilePhoto = pendingPhoto;
      const result = await apiRequest("/api/account", {
        method:"PUT",
        headers:{...apiHeaders(), "Content-Type":"application/json"},
        body:JSON.stringify(accountUpdate)
      });
      const storage = localStorage.getItem("stroihub_user") ? localStorage : sessionStorage;
      storage.setItem("stroihub_user", JSON.stringify(result.user));
      const profilePhoto = result.user.profilePhoto || "";
      photoEditor?.commit(profilePhoto, profile.name);
      updateUserDisplay(profile.name, profilePhoto);
      if (!writeStoredValue("profile", {requestNotifications:profile.requestNotifications, reviewNotifications:profile.reviewNotifications})) return;
      if (feedback) feedback.textContent = "Промените са запазени.";
    } catch (error) {
      if (feedback) {
        feedback.textContent = error.message;
        feedback.classList.add("error");
      }
    } finally {
      if (saveButton) saveButton.disabled = false;
    }
  });
}

function initializeClientRequests() {
  const dialog = document.querySelector("#request-dialog");
  const requestList = document.querySelector("#request-list");
  const form = document.querySelector("#new-request-form");
  if (!dialog || !requestList || !form) return;
  clientRequestCalendar = createAvailabilityCalendar(form);
  const feedback = document.querySelector("#request-feedback");
  form.querySelector("[data-calendar-days]").addEventListener("click", () => {
    if (feedback.dataset.periodError && form.elements.preferredPeriod.value) {
      delete feedback.dataset.periodError;
      feedback.textContent = "";
      feedback.classList.remove("error");
    }
  });

  document.querySelectorAll("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => dialog.close()));
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const submit = form.querySelector('button[type="submit"]');
    if (!selectedRequestProfessional || data.get("professionalId") !== selectedRequestProfessional.id) {
      feedback.textContent = "Избери конкретен майстор от профила му, преди да изпратиш заявка.";
      feedback.classList.add("error");
      return;
    }
    if (!data.get("preferredPeriod")) {
      feedback.dataset.periodError = "true";
      feedback.textContent = "Избери начало и край на свободен период от календара.";
      feedback.classList.add("error");
      form.querySelector(".request-dates").scrollIntoView({block:"nearest"});
      return;
    }
    submit.disabled = true;
    feedback.textContent = "Изпращане…";
    feedback.classList.remove("error");
    try {
      await apiRequest("/api/projects", {
        method:"POST",
        headers:{...apiHeaders(), "Content-Type":"application/json"},
        body:JSON.stringify({
          professionalId:data.get("professionalId"),
          service:data.get("service"),
          city:data.get("city"),
          description:data.get("description"),
          preferredPeriod:data.get("preferredPeriod"),
          name:document.querySelector("#client-profile-form")?.elements.name.value.trim() || ""
        })
      });
      form.reset();
      selectedRequestProfessional = null;
      clientRequestCalendar.clear();
      dialog.close();
      await loadClientRequests();
      showToast("Запитването е изпратено успешно.");
    } catch (error) {
      feedback.textContent = error.message;
      feedback.classList.add("error");
    } finally {
      submit.disabled = false;
    }
  });
}

function renderClientRequests(requests) {
  clientWorkspace.updateProjects(requests);
  const list = document.querySelector("#request-list");
  if (!list) return;
  list.replaceChildren();
  if (!requests.length) {
    list.append(createTextElement("p", "empty-copy", "Все още нямаш изпратени запитвания."));
    renderClientActivity([]);
    return;
  }
  requests.forEach((request) => {
    const professional = professionals.find((entry) => entry.id === request.professionalId);
    const card = document.createElement("article");
    card.className = "request-card";
    const heading = document.createElement("div");
    heading.className = "request-card-heading";
    const copy = document.createElement("div");
    copy.append(createTextElement("span", "service-tag", request.service || "Проект"));
    copy.append(createTextElement("h3", "", request.professionalName || professional?.name || "Специалист"));
    const requestStatus = request.status || "Изпратено";
    const statusClass = requestStatus === "Приключено" ? "status-complete"
      : requestStatus === "Изпратено" ? "status-sent"
        : requestStatus === "Отказано" ? "status-rejected"
          : "status-progress";
    heading.append(copy, createTextElement("span", `status ${statusClass}`, requestStatus));
    const date = new Date(request.createdAt).toLocaleDateString("bg-BG");
    const detail = createTextElement("p", "", `${request.city || "Населено място не е посочено"} · ${date}`);
    const description = createTextElement("p", "", request.description);
    const meta = document.createElement("div");
    meta.className = "request-meta";
    const statusMessage = request.status === "Отказано" ? "Майсторът отказа заявката."
      : request.status === "Предложение от майстора" ? "Майсторът изпрати предложение. Потвърди или откажи условията."
        : request.status === "Прието" || request.status === "В процес на обсъждане" ? "Майсторът прие заявката."
        : request.status === "Приключено" ? "Услугата е отбелязана като приключена."
          : request.preferredPeriod ? `Предпочитан период: ${formatScheduleDate(request.preferredPeriod)}`
            : "Очаква отговор от специалист";
    meta.append(createTextElement("span", "", statusMessage));
    let offerSummary = null;
    const hasOfferDetails = request.proposedPeriod && request.offeredPrice != null &&
      ["Предложение от майстора", "Прието", "В процес на обсъждане", "Приключено"].includes(request.status);
    if (hasOfferDetails) {
      const offeredPrice = Number(request.offeredPrice).toLocaleString("bg-BG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      offerSummary = createTextElement(
        "p",
        "request-offer-summary",
        `${request.status === "Предложение от майстора" ? "Предложение от майстора" : "Примерни условия"}: ${formatScheduleDate(request.proposedPeriod)} · ${offeredPrice} €`
      );
    }
    if (request.status === "Предложение от майстора") {
      const offerActions = document.createElement("div");
      offerActions.className = "request-actions";
      offerSummary?.append(" · Учебна симулация без договор или плащане.");
      for (const [status, label, style] of [
        ["Прието", "Потвърди интерес", "button button-primary button-small"],
        ["Отказано", "Откажи", "button button-outline button-small"]
      ]) {
        const button = createTextElement("button", style, label);
        button.type = "button";
        button.addEventListener("click", async () => {
          button.disabled = true;
          try {
            await apiRequest(`/api/account/projects/${encodeURIComponent(request.id)}/response`, {
              method:"PATCH",
              headers:{...apiHeaders(), "Content-Type":"application/json"},
              body:JSON.stringify({status})
            });
            await loadClientRequests();
            showToast(status === "Прието" ? "Интересът е потвърден без задължение за плащане." : "Предложението е отказано.");
          } catch (error) {
            button.disabled = false;
            showToast(error.message);
          }
        });
        offerActions.append(button);
      }
      meta.append(offerActions);
    }
    const profileLink = createTextElement("a", "", "Виж профила");
    if (request.professionalId) profileLink.href = `professional-profile.html?id=${encodeURIComponent(request.professionalId)}`;
    else profileLink.href = "#specialists";
    meta.append(profileLink);
    if (request.status === "Приключено" && !request.hasReview) {
      const reviewButton = createTextElement("button", "button button-outline button-small", "Остави отзив");
      reviewButton.type = "button";
      reviewButton.addEventListener("click", () => openClientReviewDialog(request));
      meta.append(reviewButton);
    } else if (request.status === "Приключено" && request.hasReview) {
      meta.append(createTextElement("span", "review-submitted-status", "Отзивът е публикуван"));
    }
    card.append(heading, clientWorkspace.progress(requestStatus), detail, description);
    if (offerSummary) card.append(offerSummary);
    card.append(meta);
    list.append(card);
  });
  renderClientActivity(requests);
}

function openClientReviewDialog(request) {
  if (!clientReviewDialog || !clientReviewForm) return;
  clientReviewForm.reset();
  clientReviewForm.elements.projectId.value = request.id;
  clientReviewForm.elements.projectName.value =
    `${request.service || "Услуга"} · ${request.professionalName || "Майстор"}`;
  document.querySelector("#client-review-feedback").textContent = "";
  clientReviewDialog.showModal();
}

function initializeClientReviewForm() {
  if (!clientReviewDialog || !clientReviewForm) return;
  const feedback = document.querySelector("#client-review-feedback");
  clientReviewDialog.querySelector("[data-close-review-dialog]")?.addEventListener("click", () => clientReviewDialog.close());
  clientReviewDialog.addEventListener("click", (event) => {
    if (event.target === clientReviewDialog) clientReviewDialog.close();
  });
  clientReviewForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = clientReviewForm.querySelector('button[type="submit"]');
    const values = new FormData(clientReviewForm);
    submit.disabled = true;
    feedback.textContent = "";
    try {
      await apiRequest("/api/account/reviews", {
        method:"POST",
        headers:{...apiHeaders(), "Content-Type":"application/json"},
        body:JSON.stringify({
          projectId:values.get("projectId"),
          rating:Number(values.get("rating")),
          workConfirmed:values.has("workConfirmed"),
          comment:values.get("comment")
        })
      });
      clientReviewDialog.close();
      await loadClientRequests();
      showToast("Отзивът е публикуван.");
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
}

function renderClientActivity(requests) {
  const list = document.querySelector("#activity-list");
  if (!list) return;
  list.replaceChildren();
  if (!requests.length) {
    const empty = document.createElement("li");
    empty.append(createTextElement("div", "", "Няма нови известия."));
    list.append(empty);
    return;
  }
  [...requests].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)).forEach((request) => {
    const item = document.createElement("li");
    const icon = createTextElement("span", "activity-symbol", request.status === "Приключено" ? "✓" : request.status === "Отказано" ? "×" : "↗");
    icon.setAttribute("aria-hidden", "true");
    item.append(icon);
    const content = document.createElement("div");
    const pro = professionals.find((entry) => entry.id === request.professionalId);
    content.append(
      createTextElement("strong", "", request.status || "Изпратено запитване"),
      createTextElement("p", "", `${request.service || "Проект"}${request.professionalName || pro?.name ? ` до ${request.professionalName || pro?.name}` : ""}`),
      createTextElement("small", "", new Date(request.createdAt).toLocaleDateString("bg-BG"))
    );
    item.append(content);
    list.append(item);
  });
}

async function loadClientRequests() {
  const list = document.querySelector("#request-list");
  if (!list) return;
  list.replaceChildren(createTextElement("p", "empty-copy", "Зареждане на запитванията…"));
  try {
    const requests = await apiRequest("/api/account/projects", {headers:apiHeaders()});
    renderClientRequests(requests);
  } catch (error) {
    list.replaceChildren(createTextElement("p", "empty-copy", error.message));
  }
}

function updateServiceCount() {
  const count = document.querySelector("[data-active-service-count]");
  const services = document.querySelectorAll("#service-list .managed-service");
  if (count) count.textContent = String(services.length);
  document.querySelector("#listing-total").textContent = services.length === 1 ? "1 услуга" : services.length + " услуги";
}

function initializeProfessionalProfile() {
  const form = document.querySelector("#professional-profile-form");
  if (!form) return;
  const photoEditor = initializeProfilePhotoEditor(form, {
    previewId:"professional-profile-photo-preview",
    initialsId:"professional-profile-photo-initials",
    feedbackId:"professional-profile-photo-feedback"
  });
  const saveButton = form.querySelector('button[type="submit"]');
  const feedback = document.querySelector("#professional-profile-feedback");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const profile = {
      name:form.elements.name.value.trim(),
      email:form.elements.email.value.trim(),
      phone:form.elements.phone.value.trim(),
      city:form.elements.city.value.trim(),
      requestNotifications:form.elements.requestNotifications.checked,
      reviewNotifications:form.elements.reviewNotifications.checked
    };
    if (feedback) {
      feedback.textContent = "Запазване…";
      feedback.classList.remove("error");
    }
    if (saveButton) saveButton.disabled = true;
    try {
      const accountUpdate = {
        name:profile.name,
        email:profile.email,
        phone:profile.phone,
        city:profile.city
      };
      if (dashboardUser.role === "company") accountUpdate.profileDescription = form.elements.description.value.trim();
      const pendingPhoto = photoEditor?.getPendingPhoto();
      if (pendingPhoto) accountUpdate.profilePhoto = pendingPhoto;
      const result = await apiRequest("/api/account", {
        method:"PUT",
        headers:{...apiHeaders(), "Content-Type":"application/json"},
        body:JSON.stringify(accountUpdate)
      });
      const storage = localStorage.getItem("stroihub_user") ? localStorage : sessionStorage;
      storage.setItem("stroihub_user", JSON.stringify(result.user));
      const profilePhoto = result.user.profilePhoto || "";
      photoEditor?.commit(profilePhoto, profile.name);
      updateUserDisplay(profile.name, profilePhoto);
      if (!writeStoredValue("profile", {requestNotifications:profile.requestNotifications, reviewNotifications:profile.reviewNotifications})) return;
      updateProfessionalSummary(form);
      if (feedback) feedback.textContent = "Промените са запазени.";
    } catch (error) {
      if (feedback) {
        feedback.textContent = error.message;
        feedback.classList.add("error");
      }
    } finally {
      if (saveButton) saveButton.disabled = false;
    }
  });
}

function initializePanelToggles() {
  document.querySelectorAll("[data-toggle-panel]").forEach((button) => button.addEventListener("click", () => {
    const panel = document.getElementById(button.dataset.togglePanel);
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) {
      panel.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block:"center"});
      panel.querySelector("input,select")?.focus({preventScroll:true});
    }
  }));
  document.querySelectorAll("[data-cancel-panel]").forEach((button) => button.addEventListener("click", () => {
    const panel = button.closest("form");
    if (panel) {
      panel.reset();
      panel.hidden = true;
    }
  }));
}

function initializeServices() {
  const list = document.querySelector("#service-list");
  const form = document.querySelector("#service-form-wrap");
  if (!list || !form) return;
  const serviceOptions = form.querySelector("#service-options");
  const categorySelect = form.elements.category;
  const regionSelect = form.elements.region;
  const citySelect = form.elements.city;
  const heading = form.querySelector("h3");
  const submit = form.querySelector('button[type="submit"]');
  const addCategoryToggle = form.querySelector("#add-dashboard-category-toggle");
  const categoryProposalFields = form.querySelector("#dashboard-category-proposal");
  if (addCategoryToggle && categoryProposalFields) {
    addCategoryToggle.addEventListener("click", () => {
      const opening = categoryProposalFields.hidden;
      categoryProposalFields.hidden = !opening;
      addCategoryToggle.setAttribute("aria-expanded", String(opening));
      if (opening) categoryProposalFields.querySelector("input")?.focus();
    });
  }
  const servicesByCategory = {
    "Боядисване":["Боядисване на стени","Шпакловка","Декоративни мазилки"],
    "Електро услуги":["Ремонт на електроинсталации","Монтаж на осветление","Смяна на контакти"],
    "ВиК услуги":["Смяна на тръби","Монтаж на санитария","Отпушване на канали"],
    "Монтажи":["Сглобяване на мебели","Монтаж на врати","Монтаж на кухни"],
    "Строителство":["Зидария","Изливане на бетон","Изграждане на основи"],
    "Ремонти":["Лепене на плочки","Поставяне на ламинат","Монтаж на гипсокартон"],
    "Дограма и остъкляване":["Монтаж на PVC дограма","Остъкляване на тераси","Монтаж на комарници"],
    "Почистване":["Почистване след ремонт","Основно почистване","Почистване на прозорци"]
  };
  const proposedSubcategoriesByCategory = new Map();
  const saveDashboardCategoryProposal = form.querySelector("#save-dashboard-category-proposal");
  if (saveDashboardCategoryProposal) {
    saveDashboardCategoryProposal.addEventListener("click", () => {
      const categoryInput = form.elements.proposedCategory;
      const serviceInput = form.elements.proposedSubcategory;
      const category = categoryInput.value.trim();
      const service = serviceInput.value.trim();
      if (!category || !service) {
        showToast("Въведи име на категория и поне една услуга.");
        (!category ? categoryInput : serviceInput).focus();
        return;
      }
      if (![...categorySelect.options].some(option => option.value.toLocaleLowerCase("bg") === category.toLocaleLowerCase("bg")))
        categorySelect.add(new Option(`${category} · Очаква одобрение`, category));
      const names = proposedSubcategoriesByCategory.get(category) || [];
      if (!names.some(name => name.toLocaleLowerCase("bg") === service.toLocaleLowerCase("bg")))
        proposedSubcategoriesByCategory.set(category, [...names, service]);
      categorySelect.value = category;
      renderServiceOptions();
      categoryProposalFields.hidden = true;
      addCategoryToggle.setAttribute("aria-expanded","false");
      showToast("Категорията и услугата са запазени като предложения.");
    });
  }
  fetch("/api/service-categories")
    .then(response => response.ok ? response.json() : [])
    .then(categories => {
      categories.forEach((category) => {
        servicesByCategory[category.name] = category.subcategories;
        if (![...categorySelect.options].some(option => option.value === category.name))
          categorySelect.add(new Option(category.name, category.name));
      });
    })
    .catch(() => {});
  let citiesByRegion = {};
  let serviceListings = [];
  function updateServiceSelectionValidity() {
    const options = [...serviceOptions.querySelectorAll('input[name="services"]')];
    options.forEach((input) => input.setCustomValidity(""));
    if (options.length && !options.some((input) => input.checked)) {
      options[0].setCustomValidity("Избери поне една услуга от категорията.");
    }
  }
  function renderServiceOptions(selectedServices = []) {
    serviceOptions.replaceChildren();
    const category = categorySelect.value;
    (servicesByCategory[category] || []).forEach((service) => {
      const label = document.createElement("label");
      label.className = "choice-option";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "services";
      input.value = service;
      input.checked = selectedServices.includes(service);
      label.append(input, document.createTextNode(service));
      serviceOptions.append(label);
    });
    (proposedSubcategoriesByCategory.get(category) || []).forEach((service) => {
      const label = document.createElement("label");
      label.className = "choice-option";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "services";
      input.value = service;
      input.checked = true;
      label.append(input, document.createTextNode(`${service} · Очаква одобрение`));
      serviceOptions.append(label);
    });
    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "add-subcategory-button";
    addButton.innerHTML = '<span aria-hidden="true">+</span> Добави';
    const proposal = document.createElement("span");
    proposal.style.cssText = "display:none;flex:1 1 100%;gap:7px";
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 100;
    input.placeholder = "Нова подкатегория";
    input.setAttribute("aria-label", `Нова подкатегория за ${category}`);
    const save = document.createElement("button");
    save.type = "button";
    save.className = "button button-primary button-small";
    save.textContent = "Запази";
    addButton.addEventListener("click", () => {
      proposal.style.display = proposal.style.display === "none" ? "flex" : "none";
      if (proposal.style.display !== "none") input.focus();
    });
    save.addEventListener("click", () => {
      const name = input.value.trim();
      if (!name) return;
      const existing = proposedSubcategoriesByCategory.get(category) || [];
      if (!existing.some((item) => item.toLocaleLowerCase("bg") === name.toLocaleLowerCase("bg")))
        proposedSubcategoriesByCategory.set(category, [...existing, name]);
      renderServiceOptions();
    });
    proposal.append(input, save);
    serviceOptions.append(addButton, proposal);
    updateServiceSelectionValidity();
  }
  categorySelect.addEventListener("change", () => renderServiceOptions());
  serviceOptions.addEventListener("change", () => {
    const checked = [...serviceOptions.querySelectorAll('input:checked')];
    if (checked.length > 3) checked.at(-1).checked = false;
    updateServiceSelectionValidity();
  });
  regionSelect.addEventListener("change", () => {
    citySelect.replaceChildren(new Option("Избери град",""));
    citySelect.disabled = !regionSelect.value;
    (citiesByRegion[regionSelect.value] || []).forEach((city) => citySelect.add(new Option(city,city)));
  });
  fetch("locations.json")
    .then((response) => response.ok ? response.json() : Promise.reject(new Error("Градовете не се заредиха")))
    .then((locations) => { citiesByRegion = locations; })
    .catch(() => { citySelect.disabled = false; });
  form.addEventListener("reset", () => {
      delete form.dataset.editingListingId;
      heading.textContent = "Добави услуга";
      submit.textContent = "Запази услуга";
      categorySelect.disabled = false;
    serviceOptions.replaceChildren();
    updateServiceSelectionValidity();
    citySelect.replaceChildren(new Option("Избери област първо",""));
    citySelect.disabled = true;
    if (categoryProposalFields) categoryProposalFields.hidden = true;
    if (addCategoryToggle) addCategoryToggle.setAttribute("aria-expanded","false");
  });
  async function loadServices() {
    list.replaceChildren(createTextElement("p", "empty-copy", "Зареждане на услугите…"));
    try {
      const listings = await apiRequest("/api/account/listings", {headers:apiHeaders()});
      serviceListings = listings;
      list.replaceChildren();
      if (!listings.length) list.append(createTextElement("p", "empty-copy", "Все още няма публикувани услуги."));
      listings.forEach((listing) => {
        const card = document.createElement("article");
        card.className = "managed-service";
        const category = listing.serviceCategory || Object.keys(servicesByCategory)
          .find(key => servicesByCategory[key].includes(listing.service));
        const image = professionalWorkspace.serviceMark(category);
        const copy = document.createElement("div");
        const title = listing.title?.trim() || listing.service;
        const city = createTextElement("small", "service-location", listing.city);
        city.prepend(professionalWorkspace.icon("M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0"));
        copy.append(createTextElement("h3", "", title));
        if (listing.service && listing.service !== title) copy.append(createTextElement("span","service-tag",listing.service));
        if (listing.description) copy.append(createTextElement("p", "", listing.description));
        if (listing.city) copy.append(city);
        const actions = document.createElement("div");
        actions.className = "managed-service-actions";
        const edit = createTextElement("button", "text-button", "Редактирай");
        edit.type = "button";
        edit.dataset.editService = listing.id;
        edit.prepend(professionalWorkspace.icon("M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1ZM14 6l4 4"));
        const remove = createTextElement("button", "text-button", "Премахни");
        remove.type = "button";
        remove.dataset.removeService = listing.id;
        remove.prepend(professionalWorkspace.icon("M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"));
        actions.append(edit, remove);
        card.append(image, copy, actions);
        list.append(card);
      });
      updateServiceCount(listings.length);
      document.dispatchEvent(new CustomEvent("professional-listings-updated", {detail:listings}));
    } catch (error) {
      list.replaceChildren(createTextElement("p", "empty-copy", error.message));
    }
  }
  list.addEventListener("click", async (event) => {
    const editButton = event.target.closest("[data-edit-service]");
    if (editButton) {
      const listing = serviceListings.find((entry) => entry.id === editButton.dataset.editService);
      if (!listing) return;
      const category = Object.keys(servicesByCategory)
        .find((candidate) => servicesByCategory[candidate].includes(listing.service));
      if (!category) {
        showToast("Тази услуга не може да бъде редактирана от формата.");
        return;
      }

      form.dataset.editingListingId = listing.id;
      heading.textContent = "Редактирай услуга";
      submit.textContent = "Запази промените";
      categorySelect.value = category;
      categorySelect.disabled = true;
      renderServiceOptions([listing.service]);

      const separator = listing.city.lastIndexOf(" · ");
      const location = separator >= 0 ? listing.city.slice(0, separator) : listing.city;
      const inferredRegion = Object.keys(citiesByRegion)
        .find((region) => citiesByRegion[region].includes(location.split(",")[0].trim()));
      const region = separator >= 0 ? listing.city.slice(separator + 3) : inferredRegion || "";
      const places = location.split(",").map((place) => place.trim()).filter(Boolean);
      regionSelect.value = region;
      regionSelect.dispatchEvent(new Event("change"));
      if (places[0] && ![...citySelect.options].some((option) => option.value === places[0]))
        citySelect.add(new Option(places[0], places[0]));
      citySelect.value = places[0] || "";
      citySelect.disabled = false;
      form.elements.additionalCities.value = places.slice(1).join(", ");
      form.elements.description.value = listing.description;

      try {
        const account = await apiRequest("/api/account", {headers:apiHeaders()});
        form.elements.experience.value = account.user.experience ?? "";
      } catch (error) {
        showToast(error.message);
        form.reset();
        form.hidden = true;
        return;
      }

      form.hidden = false;
      form.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block:"start"});
      serviceOptions.querySelector("input:checked")?.focus({preventScroll:true});
      return;
    }
    const removeButton = event.target.closest("[data-remove-service]");
    if (!removeButton) return;
    removeButton.disabled = true;
    try {
      await apiRequest(`/api/account/listings/${encodeURIComponent(removeButton.dataset.removeService)}`, {
        method:"DELETE",
        headers:apiHeaders()
      });
      await loadServices();
      showToast("Услугата е премахната.");
    } catch (error) {
      showToast(error.message);
      removeButton.disabled = false;
    }
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    updateServiceSelectionValidity();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    if (!String(data.get("category") || "").trim() && !String(data.get("proposedCategory") || "").trim()) {
      showToast("Избери категория или предложи нова.");
      return;
    }
    if (String(data.get("proposedCategory") || "").trim() && !String(data.get("proposedSubcategory") || "").trim()) {
      showToast("При нова категория добави поне една услуга.");
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      let selectedServices = [...form.querySelectorAll('input[name="services"]:checked')].map((input) => input.value);
      const category = String(data.get("category") || "").trim();
      const proposedCount = proposedSubcategoriesByCategory.get(category)?.length || 0;
      const proposedCategory = String(data.get("proposedCategory") || "").trim();
      const proposedSubcategory = String(data.get("proposedSubcategory") || "").trim();
      if (proposedCategory && proposedSubcategory && !selectedServices.includes(proposedSubcategory))
        selectedServices = [...selectedServices, proposedSubcategory];
      if (!selectedServices.length && proposedCount === 0) {
        showToast("Избери поне една услуга от категорията.");
        submit.disabled = false;
        return;
      }
      if (selectedServices.length > 3) {
        showToast("Можеш да избереш най-много 3 услуги.");
        submit.disabled = false;
        return;
      }
      const editingListingId = form.dataset.editingListingId;
      const region = String(data.get("region") || "").trim();
      const city = String(data.get("city") || "").trim();
      const additionalCities = String(data.get("additionalCities") || "").trim();
      if (!region || !city) {
        showToast("Избери област и град.");
        submit.disabled = false;
        return;
      }
      const description = String(data.get("description") || "").trim();
      const experience = Number(data.get("experience"));
      const location = [city, ...additionalCities.split(",").map((place) => place.trim()).filter(Boolean)].join(", ");
      const listingData = (service) => ({
        service,
        title:service,
        city:`${location} · ${region}`,
        description,
        category:String(data.get("category") || "").trim(),
        proposedCategory:String(data.get("proposedCategory") || "").trim(),
        proposedSubcategory:String(data.get("proposedSubcategory") || "").trim(),
        proposedSubcategories:[
          ...(proposedSubcategoriesByCategory.get(String(data.get("category") || "").trim()) || []),
          ...(String(data.get("proposedSubcategory") || "").trim() ? [String(data.get("proposedSubcategory") || "").trim()] : [])
        ]
      });

      if (editingListingId) {
        const currentListing = serviceListings.find((entry) => entry.id === editingListingId);
        if (!currentListing) throw new Error("Услугата за редактиране вече не е налична. Презареди страницата.");
        const otherListings = serviceListings.filter((entry) => entry.id !== editingListingId);
        const otherServices = new Set(otherListings.map((entry) => entry.service));
        const serviceToUpdate = selectedServices.includes(currentListing.service)
          ? currentListing.service
          : selectedServices.find((service) => !otherServices.has(service));
        if (!serviceToUpdate) {
          showToast("Остави текущата услуга избрана или избери услуга, която още не е добавена.");
          submit.disabled = false;
          return;
        }

        await apiRequest(`/api/account/listings/${encodeURIComponent(editingListingId)}`, {
          method:"PUT",
          headers:{...apiHeaders(), "Content-Type":"application/json"},
          body:JSON.stringify(listingData(serviceToUpdate))
        });
        for (const service of selectedServices.filter((candidate) =>
          candidate !== serviceToUpdate && !otherServices.has(candidate))) {
          await apiRequest("/api/account/listings", {
            method:"POST",
            headers:{...apiHeaders(), "Content-Type":"application/json"},
            body:JSON.stringify(listingData(service))
          });
        }
      } else {
        for (const service of selectedServices) {
          await apiRequest("/api/account/listings", {
            method:"POST",
            headers:{...apiHeaders(), "Content-Type":"application/json"},
            body:JSON.stringify(listingData(service))
          });
        }
      }

      const account = await apiRequest("/api/account", {headers:apiHeaders()});
      await apiRequest("/api/account", {
        method:"PUT",
        headers:{...apiHeaders(), "Content-Type":"application/json"},
        body:JSON.stringify({
          name:account.user.name,
          email:account.user.email,
          phone:account.user.phone || "",
          city,
          profileDescription:description,
          experience
        })
      });
      form.reset();
      serviceOptions.replaceChildren();
      citySelect.replaceChildren(new Option("Избери област първо",""));
      citySelect.disabled = true;
      form.hidden = true;
      await loadServices();
      showToast(editingListingId
        ? "Избраните услуги са запазени."
        : selectedServices.length === 1 ? "Услугата е публикувана." : "Избраните услуги са публикувани.");
    } catch (error) {
      showToast(error.message);
    } finally {
      submit.disabled = false;
    }
  });
  void loadServices();
}

function initializePortfolio() {
  const form = document.querySelector("#project-form-wrap");
  const grid = document.querySelector("#portfolio-grid");
  if (!form || !grid) return;
  let portfolioProjects = [];
  let availableListings = [];
  let availableServices = [];
  const heading = form.querySelector("h3");
  const submit = form.querySelector('button[type="submit"]');
  const categoryField = form.elements.category;
  const imageField = form.elements.image;
  function readProjectImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("Изображението не може да бъде прочетено."));
      });
      reader.addEventListener("error", () => reject(new Error("Изображението не може да бъде прочетено.")));
      reader.readAsDataURL(file);
    });
  }
  function renderProjectServiceOptions(listings, selectedCategory = "") {
    availableListings = listings;
    availableServices = [...new Set(listings
      .map((listing) => String(listing.service || "").trim())
      .filter(Boolean))].sort((a, b) => a.localeCompare(b, "bg"));
    const options = [new Option(availableServices.length ? "Избери услуга" : "Първо добави услуга", "")];
    availableServices.forEach((service) => options.push(new Option(service, service)));
    const editingProject = portfolioProjects.find((project) => project.id === form.dataset.editingPortfolioId);
    if (editingProject?.category && !availableServices.includes(editingProject.category)) {
      options.push(new Option(editingProject.category, editingProject.category));
    }
    categoryField.replaceChildren(...options);
    if (selectedCategory && [...categoryField.options].some((option) => option.value === selectedCategory)) {
      categoryField.value = selectedCategory;
    }
  }
  async function refreshProjectServices(selectedCategory = categoryField.value) {
    const listings = await apiRequest("/api/account/listings", {headers:apiHeaders()});
    renderProjectServiceOptions(listings, selectedCategory);
  }
  renderProjectServiceOptions([]);
  document.addEventListener("professional-listings-updated", (event) => {
    renderProjectServiceOptions(event.detail, categoryField.value);
  });
  void refreshProjectServices().catch((error) => {
    categoryField.replaceChildren(new Option("Услугите не се заредиха", ""));
    showToast(error.message);
  });
  form.addEventListener("reset", () => {
    delete form.dataset.editingPortfolioId;
    heading.textContent = "Добави проект в портфолиото";
    submit.textContent = "Добави проект";
    renderProjectServiceOptions(availableListings);
  });
  async function loadPortfolio() {
    grid.replaceChildren(createTextElement("p", "empty-copy", "Зареждане на проектите…"));
    try {
      portfolioProjects = await apiRequest("/api/account/portfolio", {headers:apiHeaders()});
      document.querySelector("#project-total").textContent = portfolioProjects.length === 1 ? "1 проект" : portfolioProjects.length + " проекта";
      grid.replaceChildren();
      if (!portfolioProjects.length) grid.append(createTextElement("p", "empty-copy", "Все още няма добавени проекти в портфолиото."));
      portfolioProjects.forEach((project) => {
        const card = document.createElement("article");
        card.className = "portfolio-card";
        const image = project.image
          ? Object.assign(document.createElement("img"), {src:project.image, alt:project.title})
          : professionalWorkspace.serviceMark(project.serviceCategory || project.category);
        const copy = document.createElement("div");
        const budget = project.budget == null
          ? "Не е посочен"
          : `${Number(project.budget).toLocaleString("bg-BG", {maximumFractionDigits:2})} €`;
        const durationDays = Number(project.durationDays);
        const duration = Number.isInteger(durationDays) && durationDays > 0
          ? `${durationDays} ${durationDays === 1 ? "ден" : "дни"}`
          : "Не е посочена";
        copy.append(
          createTextElement("span", "service-tag", project.category),
          createTextElement("h3", "", project.title),
          createTextElement("p", "", project.description),
          createTextElement("p", "portfolio-project-detail", `Бюджет: ${budget}`),
          createTextElement("p", "portfolio-project-detail", `Продължителност: ${duration}`),
          createTextElement("small", "", new Date(project.createdAt).toLocaleDateString("bg-BG"))
        );
        const actions = document.createElement("div");
        actions.className = "portfolio-card-actions";
        const edit = createTextElement("button", "text-button", "Редактирай");
        edit.type = "button";
        edit.dataset.editPortfolio = project.id;
        const remove = createTextElement("button", "text-button", "Премахни");
        remove.type = "button";
        remove.dataset.removePortfolio = project.id;
        actions.append(edit, remove);
        copy.append(actions);
        card.append(image, copy);
        grid.append(card);
      });
    } catch (error) {
      grid.replaceChildren(createTextElement("p", "empty-copy", error.message));
    }
  }
  grid.addEventListener("click", async (event) => {
    const editButton = event.target.closest("[data-edit-portfolio]");
    if (editButton) {
      const project = portfolioProjects.find((entry) => entry.id === editButton.dataset.editPortfolio);
      if (!project) return;
      form.dataset.editingPortfolioId = project.id;
      heading.textContent = "Редактирай проект";
      submit.textContent = "Запази промените";
      form.querySelector('[name="title"]').value = project.title;
      renderProjectServiceOptions(availableListings, project.category);
      form.querySelector('[name="description"]').value = project.description;
      form.querySelector('[name="budget"]').value = project.budget ?? "";
      form.querySelector('[name="durationDays"]').value = project.durationDays ?? "";
      form.hidden = false;
      form.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block:"center"});
      form.querySelector('[name="title"]').focus({preventScroll:true});
      return;
    }
    const removeButton = event.target.closest("[data-remove-portfolio]");
    if (!removeButton) return;
    removeButton.disabled = true;
    try {
      await apiRequest(`/api/account/portfolio/${encodeURIComponent(removeButton.dataset.removePortfolio)}`, {
        method:"DELETE",
        headers:apiHeaders()
      });
      await loadPortfolio();
      showToast("Проектът е премахнат от портфолиото.");
    } catch (error) {
      showToast(error.message);
      removeButton.disabled = false;
    }
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    submit.disabled = true;
    const editingId = form.dataset.editingPortfolioId;
    const category = String(data.get("category") || "").trim();
    const imageFile = imageField.files[0] || null;
    try {
      if (imageFile &&
          (!["image/jpeg","image/png","image/webp"].includes(imageFile.type) ||
           imageFile.size === 0 || imageFile.size > 2 * 1024 * 1024)) {
        showToast("Изображението трябва да е JPG, PNG или WebP и да е до 2 MB.");
        return;
      }
      await refreshProjectServices(category);
      const currentProject = portfolioProjects.find((project) => project.id === editingId);
      const isExistingCategory = Boolean(editingId && currentProject?.category === category);
      if (!availableServices.includes(category) && !isExistingCategory) {
        showToast(availableServices.length
          ? "Избери услуга, която вече си добавил."
          : "Добави услуга, преди да добавиш проект.");
        return;
      }
      const projectRequest = {
        title:data.get("title"),
        category,
        description:data.get("description"),
        budget:Number(data.get("budget")),
        durationDays:Number(data.get("durationDays"))
      };
      if (imageFile) projectRequest.image = await readProjectImage(imageFile);
      await apiRequest(editingId
        ? `/api/account/portfolio/${encodeURIComponent(editingId)}`
        : "/api/account/portfolio", {
        method:editingId ? "PUT" : "POST",
        headers:{...apiHeaders(), "Content-Type":"application/json"},
        body:JSON.stringify(projectRequest)
      });
      form.reset();
      form.hidden = true;
      await loadPortfolio();
      showToast(editingId ? "Промените по проекта са запазени." : "Проектът е добавен в портфолиото.");
    } catch (error) {
      showToast(error.message);
    } finally {
      submit.disabled = false;
    }
  });
  void loadPortfolio();
}

function initializeIncomingRequests() {
  const list = document.querySelector("#incoming-requests");
  if (!list) return;
  const refreshButton = document.querySelector("#incoming-requests-refresh");
  const calendarTemplate = document.querySelector("#availability-calendar-template");
  const paths = {
    city:"M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    date:"M3 5h18v16H3z M7 3v4m10-4v4M3 10h18M7 15h3m4 0h3",
    phone:"M4 3h4l2 5-3 2q2 5 7 7l2-3 5 2v4q0 2-4 1C9 19 5 15 3 7Q2 3 4 3Z",
    send:"m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3",
    offer:"M3 4h18v16H3zM7 9h10M7 14h6"
  };
  function icon(key) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", paths[key]);
    svg.append(path);
    return svg;
  }
  let loading = false;

  async function loadRequests(background = false) {
    if (loading) return;
    loading = true;
    if (refreshButton) refreshButton.disabled = true;
    list.replaceChildren(createTextElement("p", "empty-copy", "Зареждане на запитванията…"));
    try {
      const response = await apiRequest("/api/account/incoming-requests", {
        headers: background ? {...apiHeaders(), "X-Background":"1"} : apiHeaders()
      });
      const requests = response.requests;
      const busyDates = response.busyDates;
      professionalWorkspace.showRecent(requests);
      list.replaceChildren();
      document.querySelectorAll("[data-incoming-request-count]").forEach((count) => {
        count.textContent = String(requests.length);
      });
      if (!requests.length) {
        list.append(createTextElement("p", "empty-copy", "Все още няма получени запитвания."));
        return;
      }
      requests.forEach((request) => {
        const card = document.createElement("article");
        card.className = "request-card incoming-request";
        card.dataset.queue = professionalWorkspace.queueFor(request.status);
        card.dataset.requestId = request.id;
        const heading = document.createElement("div");
        heading.className = "request-card-heading";
        const copy = document.createElement("div");
        const client = request.name || "Клиент";
        const initials = client.trim().split(/\s+/).slice(0,2).map(word => word.charAt(0)).join("").toUpperCase();
        const avatar = createTextElement("span", "inquiry-avatar", initials);
        avatar.setAttribute("aria-hidden","true");
        copy.className = "inquiry-client";
        copy.append(avatar, createTextElement("h3", "", request.service || "Проект"),
          createTextElement("span", "inquiry-name", client));
        const badgeClass = request.status === "Приключено" ? "status-complete"
          : request.status === "Изпратено" ? "status-sent"
            : request.status === "Отказано" ? "status-rejected"
              : "status-progress";
        const statusText = request.status === "Изпратено" ? "За отговор"
          : request.status === "Предложение от майстора" ? "Изпратена оферта" : request.status;
        heading.append(copy, createTextElement("span", `status ${badgeClass}`, statusText));
        const date = new Date(request.createdAt).toLocaleDateString("bg-BG");
        const details = createTextElement("div", "inquiry-details", "");
        for (const [key,value] of [["city",request.city],["date",date],["phone",request.phone]]) {
          if (!value) continue;
          const item = createTextElement(key === "phone" ? "a" : "span", "", value);
          if (key === "phone") item.href = "tel:" + value.replace(/[^+0-9]/g, "");
          if (key === "date") item.title = "Дата на запитването";
          item.prepend(icon(key));
          details.append(item);
        }
        const description = createTextElement("p", "request-description", request.description);
        const meta = document.createElement("div");
        meta.className = "request-meta";
        const hasAcceptedOffer = request.proposedPeriod && request.offeredPrice != null &&
          ["Прието", "В процес на обсъждане", "Приключено"].includes(request.status);
        const displayedPeriod = hasAcceptedOffer ? request.proposedPeriod : request.preferredPeriod;
        const periodLabel = hasAcceptedOffer ? "Предложен период" : "Предпочитан период";
        const period = createTextElement("div", "inquiry-period", "");
        period.append(icon("date"),createTextElement("span","",periodLabel),
          createTextElement("strong","",displayedPeriod ? formatScheduleDate(displayedPeriod) : "Няма посочен период"));
        meta.append(period);
        if (hasAcceptedOffer) {
          const agreedPrice = Number(request.offeredPrice).toLocaleString("bg-BG", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          });
          meta.append(createTextElement("span", "request-offer-summary", `Примерна цена: ${agreedPrice} €`));
        }

        const actions = document.createElement("div");
        actions.className = "request-actions";
        const sendStatus = async (status, button) => {
          button.disabled = true;
          try {
            await apiRequest(`/api/account/incoming-requests/${encodeURIComponent(request.id)}`, {
              method:"PATCH",
              headers:{...apiHeaders(), "Content-Type":"application/json"},
              body:JSON.stringify({status})
            });
            await loadRequests();
            showToast(status === "Прието" ? "Запитването е прието."
              : status === "Отказано" ? "Запитването е отказано."
                : "Запитването е маркирано като приключено.");
          } catch (error) {
            button.disabled = false;
            showToast(error.message);
          }
        };
        const addStatusButton = (status, label, style) => {
          const button = createTextElement("button", style, label);
          button.type = "button";
          button.addEventListener("click", () => void sendStatus(status, button));
          actions.append(button);
        };

        if (request.status === "Изпратено" || request.status === "Предложение от майстора") {
          const hasOffer = request.status === "Предложение от майстора";
          if (hasOffer && request.proposedPeriod && request.offeredPrice != null) {
            const offeredPrice = Number(request.offeredPrice).toLocaleString("bg-BG", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            });
            meta.append(createTextElement(
              "span",
              "request-offer-summary",
              `Текущо предложение: ${formatScheduleDate(request.proposedPeriod)} · ${offeredPrice} €`
            ));
          }
          if (!hasOffer) {
            addStatusButton("Прието", "Потвърди интерес", "button button-primary button-small");
            addStatusButton("Отказано", "Откажи", "button button-outline button-small");
          } else {
            addStatusButton("Отказано", "Откажи заявката", "button button-outline button-small");
          }
          const offerToggle = createTextElement(
            "button",
            "button button-primary button-small",
            hasOffer ? "Редактирай предложението" : "Предложи цена и период"
          );
          offerToggle.type = "button";
          offerToggle.classList.add("offer-toggle");
          offerToggle.prepend(icon("offer"));
          offerToggle.setAttribute("aria-expanded", "false");
          actions.append(offerToggle);
          meta.append(actions);

          const offerForm = document.createElement("form");
          offerForm.className = "inline-form panel request-offer-form";
          offerForm.id = "offer-" + request.id;
          offerToggle.setAttribute("aria-controls", offerForm.id);
          offerForm.hidden = true;
          const title = createTextElement("h3", "", hasOffer ? "Редактирай офертата" : "Твоята оферта");
          const priceLabel = document.createElement("label");
          priceLabel.className = "offer-price";
          priceLabel.append(document.createTextNode("Цена на услугата"));
          const priceInput = document.createElement("input");
          priceInput.type = "number";
          priceInput.name = "offeredPrice";
          priceInput.min = "0.01";
          priceInput.max = "100000000";
          priceInput.step = "0.01";
          priceInput.required = true;
          priceInput.placeholder = "0,00";
          priceInput.inputMode = "decimal";
          if (request.offeredPrice != null) priceInput.value = String(request.offeredPrice);
          const currency = createTextElement("span", "offer-currency", "€");
          priceLabel.append(priceInput,currency);
          const periodLabel = document.createElement("label");
          periodLabel.className = "offer-period";
          periodLabel.append(document.createTextNode("Предложен период"));
          const periodDisplay = document.createElement("input");
          periodDisplay.className = "availability-calendar-date";
          periodDisplay.name = "preferredPeriodDisplay";
          periodDisplay.readOnly = true;
          periodDisplay.placeholder = "Избери дати от календара";
          periodLabel.append(periodDisplay);
          const periodInput = document.createElement("input");
          periodInput.name = "preferredPeriod";
          periodInput.type = "hidden";
          const feedback = createTextElement("p", "form-feedback", "");
          feedback.setAttribute("aria-live", "polite");
          const submit = createTextElement("button", "button button-primary button-small", "Изпрати примерна оферта");
          submit.type = "submit";
          submit.append(icon("send"));
          const cancel = createTextElement("button", "text-button", "Затвори");
          cancel.type = "button";
          cancel.addEventListener("click", () => {
            offerForm.hidden = true;
            offerToggle.setAttribute("aria-expanded", "false");
            offerToggle.focus();
          });
          offerToggle.addEventListener("click", () => {
            offerForm.hidden = !offerForm.hidden;
            offerToggle.setAttribute("aria-expanded", String(!offerForm.hidden));
            if (!offerForm.hidden) {
              priceInput.focus({preventScroll:true});
              offerForm.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
            }
          });
          offerForm.append(title, priceLabel, periodLabel, periodInput);
          if (calendarTemplate) offerForm.append(calendarTemplate.content.cloneNode(true));
          const controls = createTextElement("div","offer-controls","");
          controls.append(feedback,submit,cancel);
          offerForm.append(controls);
          const offerCalendar = createAvailabilityCalendar(offerForm);
          if (offerCalendar) offerCalendar.setUnavailableDates(busyDates);
          offerForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            feedback.textContent = "";
            if (!periodInput.value) {
              feedback.textContent = "Избери начало и край на свободен период от календара.";
              return;
            }
            submit.disabled = true;
            try {
              await apiRequest(`/api/account/incoming-requests/${encodeURIComponent(request.id)}`, {
                method:"PATCH",
                headers:{...apiHeaders(), "Content-Type":"application/json"},
                body:JSON.stringify({
                  status:"Предложение от майстора",
                  proposedPeriod:periodInput.value,
                  offeredPrice:Number(priceInput.value)
                })
              });
              await loadRequests();
              showToast("Предложението е изпратено на клиента.");
            } catch (error) {
              feedback.textContent = error.message;
              submit.disabled = false;
            }
          });
          card.append(heading, details, description, meta, offerForm);
        } else if (request.status === "Прието" || request.status === "В процес на обсъждане") {
          addStatusButton("Приключено", "Маркирай като приключено", "button button-primary button-small");
          meta.append(actions);
          card.append(heading, details, description, meta);
        } else {
          card.append(heading, details, description, meta);
        }
        list.append(card);
      });
      professionalWorkspace.applyFilter();
    } catch (error) {
      document.querySelector("#recent-list").textContent = error.message;
      list.replaceChildren(createTextElement("p", "empty-copy", error.message));
    } finally {
      loading = false;
      if (refreshButton) refreshButton.disabled = false;
    }
  }
  refreshButton?.addEventListener("click", () => void loadRequests());
  window.setInterval(() => {
    if (document.visibilityState === "visible" && !list.querySelector(".request-offer-form:not([hidden])"))
      void loadRequests(true);
  }, 30000);
  void loadRequests();
}

function initializeReviewReplies() {
  document.querySelectorAll(".reply-form").forEach((form) => form.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = form.elements.reply;
    const feedback = form.querySelector(".form-feedback");
    if (!input.value.trim()) {
      input.focus();
      if (feedback) feedback.textContent = "Напиши отговор преди публикуване.";
      return;
    }
    const reply = createTextElement("p", "review-reply", `Твоят отговор: ${input.value.trim()}`);
    form.before(reply);
    form.remove();
    showToast("Отговорът е добавен локално за демонстрация.");
  }));
  document.querySelectorAll("[data-review-reply]").forEach((button) => button.addEventListener("click", () => {
    const replyForm = document.querySelector(".reply-form");
    if (replyForm) {
      replyForm.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block:"center"});
      replyForm.elements.reply.focus({preventScroll:true});
    }
  }));
}

async function initializeProfessionalReviews() {
  const list = document.querySelector("#professional-reviews-list");
  if (!list) return;
  try {
    const result = await apiRequest("/api/account/reviews", {headers:apiHeaders()});
    const average = document.querySelector("[data-average-review]");
    const count = document.querySelector("[data-review-count]");
    const real = result.reviews.filter(review => !review.isDemo);
    const panel = document.querySelector("#score-panel");
    const bars = document.querySelector("#score-bars");
    const order = document.querySelector("#review-order");
    const total = document.querySelector("#review-total");
    total.textContent = "Все още няма оценки";
    if (real.length && result.average != null) {
      average.textContent = result.average.toLocaleString("bg-BG", {minimumFractionDigits:1, maximumFractionDigits:1});
      count.textContent = `${real.length} ${real.length === 1 ? "отзив" : "отзива"}`;
      total.textContent = `${average.textContent} / 5 · ${count.textContent}`;
      panel.querySelector(".score-stars").style.setProperty("--filled", result.average * 20 + "%");
      for (let score = 5; score >= 1; score--) {
        const number = real.filter(review => review.rating === score).length;
        const row = createTextElement("div","score-row","");
        const track = document.createElement("span");
        track.style.setProperty("--filled", number / real.length * 100 + "%");
        row.append(createTextElement("b","",score + " ★"),track,createTextElement("span","",number));
        bars.append(row);
      }
      if (real.length < result.reviews.length) bars.append(createTextElement("small","","Примерните отзиви не участват в оценката."));
      panel.hidden = false;
    }
    list.replaceChildren();
    if (!result.reviews.length) {
      document.querySelector(".feedback-layout").hidden = true;
      document.querySelector("#feedback-empty").hidden = false;
      return;
    }
    const cards = result.reviews.map((review) => {
      const card = document.createElement("article");
      card.className = "review-card";
      const heading = document.createElement("div");
      heading.className = "review-heading";
      const initials = review.author.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toLocaleUpperCase("bg-BG");
      const avatar = createTextElement("span","review-avatar review-avatar-placeholder",initials);
      avatar.setAttribute("aria-hidden", "true");
      if (review.authorPhoto) {
        const image = new Image();
        image.alt = "";
        image.loading = "lazy";
        image.onerror = () => { avatar.textContent = initials; };
        image.src = review.authorPhoto;
        avatar.replaceChildren(image);
      }
      const identity = document.createElement("div");
      identity.className = "review-identity";
      identity.append(
        createTextElement("strong", "", review.author),
        createTextElement("span", "", new Date(review.createdAt).toLocaleDateString("bg-BG", {dateStyle:"long"}))
      );
      heading.append(avatar, identity);
      const rating = createTextElement("span", "score-stars", "★★★★★");
      rating.style.setProperty("--filled", review.rating * 20 + "%");
      rating.setAttribute("role","img");
      rating.setAttribute("aria-label", `Оценка ${review.rating} от 5`);
      card.append(heading, rating, createTextElement("p", "", review.comment));
      const context = [review.service, review.city, review.isDemo && "Примерен отзив", (review.workConfirmed || review.demoWorkConfirmed) && "Потвърдена услуга"].filter(Boolean);
      if (context.length) card.append(createTextElement("footer","review-context",context.join(" · ")));
      return {card, rating:review.rating, date:Date.parse(review.createdAt)};
    });
    function sortReviews() {
      const direction = order.value === "high" ? -1 : order.value === "low" ? 1 : 0;
      cards.sort((a,b) => direction * (a.rating - b.rating) || b.date - a.date);
      list.replaceChildren(...cards.map(entry => entry.card));
    }
    order.hidden = cards.length < 2;
    order.addEventListener("change",sortReviews);
    sortReviews();
  } catch (error) {
    list.replaceChildren(createTextElement("p", "empty-copy", error.message));
  }
}

const dashboardUser = getMatchingUser();
const dashboardSession = StroiSession.user();
const storedUser = localStorage.getItem("stroihub_user") || sessionStorage.getItem("stroihub_user");
let parsedUser = null;
if (storedUser) {
  try {
    parsedUser = JSON.parse(storedUser);
  } catch {
    parsedUser = null;
  }
}
if (dashboardSession && parsedUser && !dashboardUser) {
  const correctDashboard = parsedUser.role === "professional" || parsedUser.role === "company"
    ? "professional-dashboard.html"
    : parsedUser.role === "client"
      ? "client-dashboard.html"
      : "login.html";
  if (correctDashboard === "login.html") {
    localStorage.removeItem("stroihub_user");
    sessionStorage.removeItem("stroihub_user");
  }
  window.location.replace(correctDashboard);
} else {
  isPreviewMode = !dashboardSession || !dashboardUser;
  if (isPreviewMode) initializePreviewMode();
  initializeProfile();
  initializeSectionNavigation();
  if (!isPreviewMode) initializeLogout();

  if (isProfessionalDashboard) {
    if (!isPreviewMode) {
      initializeProfessionalProfile();
      initializePanelToggles();
      initializeServices();
      initializePortfolio();
      initializeIncomingRequests();
      initializeReviewReplies();
      void initializeProfessionalReviews();
      updateServiceCount();
    }
  } else {
    if (!isPreviewMode) void initializeFavorites();
    const directoryReady = initializeClientSearch();
    if (!isPreviewMode) {
      initializeClientProfile();
      initializeClientRequests();
      initializeClientReviewForm();
      void loadClientRequests();
    }
    const professionalId = new URLSearchParams(window.location.search).get("professionalId");
    if (professionalId) {
      void directoryReady.then(() => {
        const professional = professionals.find((entry) => entry.id === professionalId);
        if (professional) openRequestDialog(professional);
        else showToast("Този специалист вече няма активна обява.");
      });
    }
  }
}
