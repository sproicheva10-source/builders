const profileId = new URLSearchParams(location.search).get("id");
const requestedServiceCategory = new URLSearchParams(location.search).get("serviceCategory");
const profileStatus = document.querySelector("#profile-feedback");
const profileSection = document.querySelector("#professional-profile");
const profileReviewsSection = document.querySelector("#profile-reviews");
const profileReviewsSummary = document.querySelector("#profile-reviews-summary");
const profileReviewsList = document.querySelector("#profile-reviews-list");
const profileFacts = document.querySelector("#profile-facts");
const profileLocationText = document.querySelector("#profile-location-text");
const reviewComposeSection = document.querySelector("#review-compose");
const profileReviewForm = document.querySelector("#profile-review-form");
const profileReviewFeedback = document.querySelector("#profile-review-feedback");
const listingSection = document.querySelector("#profile-services");
const profileListings = document.querySelector("#profile-listings");
const portfolioSection = document.querySelector("#profile-portfolio");
const portfolioList = document.querySelector("#profile-portfolio-list");
const portfolioCaption = document.querySelector("#profile-portfolio-caption");
const profileToast = document.querySelector("#dashboard-toast");
const profileHeaderUser = document.querySelector("#profile-header-user");
const leaveReviewButton = document.querySelector("#leave-review");

const directoryLink = document.querySelector(".directory-link");
if (getStoredProfileUser()?.role === "client" && (sessionStorage.getItem("stroihub_token") || localStorage.getItem("stroihub_token"))) {
  directoryLink.href = "client-dashboard.html#specialists";
}

const projectPreview = document.querySelector("#project-preview");
function openProjectPhoto(image, title) {
  const fullImage = projectPreview.querySelector("img");
  fullImage.src = image.src;
  fullImage.alt = image.alt;
  projectPreview.querySelector("#preview-title").textContent = title;
  projectPreview.showModal();
}
projectPreview.addEventListener("click", event => {
  if (event.target === projectPreview) projectPreview.close();
});

function getRepairTaskIconDataUrl(service, category) {
  const task = `${service || ""} ${category || ""}`.toLocaleLowerCase("bg");
  const palette = {background:"#eef8fc", foreground:"#0786c7"};
  let glyph;
  if (/плочк|фаянс|теракот/.test(task)) {
    glyph = '<rect x="34" y="34" width="60" height="60" rx="4"/><path d="M64 34v60M34 64h60"/>';
  } else if (/ламинат|паркет/.test(task)) {
    glyph = '<path d="M34 40h60M34 62h60M34 84h60M58 40v22M76 62v22M48 84v10"/>';
  } else if (/гипсокартон/.test(task)) {
    glyph = '<rect x="40" y="28" width="48" height="72" rx="3"/><path d="M64 28v72M52 45h.1M52 64h.1M76 45h.1M76 64h.1"/>';
  } else if (/боядис|мазилк|шпаклов/.test(task)) {
    glyph = '<path d="M36 36h48v18H36zM84 45h10v20H68v12M68 77v23M58 100h20"/>';
  } else if (/контакт|ключ/.test(task)) {
    glyph = '<rect x="40" y="34" width="48" height="60" rx="8"/><path d="M55 52v13M73 52v13M64 72v8"/>';
  } else if (/електро|освет|инсталац/.test(task)) {
    glyph = '<path d="M70 28 44 66h20l-7 34 29-45H65z"/>';
  } else if (/вик|тръб|водопровод|санитар|мивк|сифон|канал|смесител/.test(task)) {
    glyph = '<path d="M42 38v22a20 20 0 0 0 20 20h12a14 14 0 0 0 14-14V48M34 38h18M42 38V28M88 48h14M102 42v12"/>';
  } else if (/почиств/.test(task)) {
    glyph = '<path d="m48 30 36 36M44 26l10-10 12 12-10 10zM78 62l18 18-12 12-18-18M43 98l26-27"/>';
  } else if (/дограма|остък|прозор|комарник/.test(task)) {
    glyph = '<rect x="34" y="30" width="60" height="68" rx="3"/><path d="M64 30v68M34 64h60"/>';
  } else if (/мебел|сглоб|врат|кухн|монтаж/.test(task)) {
    glyph = '<rect x="34" y="34" width="60" height="62" rx="4"/><path d="M64 34v62M34 56h60M54 46h.1M74 46h.1M54 76h.1M74 76h.1"/>';
  } else if (/зидар|бетон|основ|строител|преград/.test(task)) {
    glyph = '<path d="M34 36h60v60H34zM34 56h60M34 76h60M54 36v20M76 56v20M54 76v20"/>';
  } else {
    glyph = '<path d="m42 41 45 45M37 36l11-11 16 16-11 11zM82 81l12 12M82 39 43 78M77 34l11 11-11 11-11-11zM42 78l-8 8"/>';
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <defs>
      <filter id="iconDepth" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" flood-color="#075985" flood-opacity=".24"/>
      </filter>
    </defs>
    <circle cx="64" cy="64" r="54" fill="${palette.background}"/>
    <g filter="url(#iconDepth)" fill="none" stroke="${palette.foreground}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function isGenericProjectImage(image) {
  return !image || /^\/?images\/services\//i.test(image) || image === "images/platform-overview.jpg";
}

function updateProfileHeader() {
  const token = localStorage.getItem("stroihub_token") || sessionStorage.getItem("stroihub_token");
  const storedUser = localStorage.getItem("stroihub_user") || sessionStorage.getItem("stroihub_user");
  let user = null;
  try {
    user = storedUser ? JSON.parse(storedUser) : null;
  } catch {
    user = null;
  }
  const action = document.createElement("a");
  if (token && user) {
    action.className = "button button-outline button-small";
    action.href = user.role === "professional" || user.role === "company"
      ? "professional-dashboard.html"
      : "client-dashboard.html";
    action.textContent = "Моят профил";
    if (user.profilePhoto) {
      const image = document.createElement("img");
      image.className = "profile-header-photo";
      image.src = user.profilePhoto;
      image.alt = "";
      action.prepend(image);
    }
    profileHeaderUser.replaceChildren(action);
    return;
  }
  action.className = "auth-button login-button";
  action.href = "login.html";
  action.textContent = "Вход";
  const register = document.createElement("a");
  register.className = "auth-button register-button";
  register.href = "signup.html";
  register.textContent = "Регистрирай се";
  profileHeaderUser.replaceChildren(action, register);
}

function showProfileToast(message) {
  profileToast.textContent = message;
  profileToast.classList.add("show");
  window.setTimeout(() => profileToast.classList.remove("show"), 3200);
}

function profileAuthHeaders() {
  const token = localStorage.getItem("stroihub_token") || sessionStorage.getItem("stroihub_token");
  if (!token) throw new Error("Влез в профила си, за да запазваш любими специалисти.");
  return {Authorization:`Bearer ${token}`};
}

function getStoredProfileUser() {
  const storedUser = localStorage.getItem("stroihub_user") || sessionStorage.getItem("stroihub_user");
  try {
    return storedUser ? JSON.parse(storedUser) : null;
  } catch {
    return null;
  }
}

const relativeReviewDate = new Intl.RelativeTimeFormat("bg", {numeric:"auto"});

function formatReviewDate(value) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "";
  const days = Math.max(0, Math.floor((Date.now() - timestamp) / 86400000));
  if (days < 7) return relativeReviewDate.format(-days, "day");
  if (days < 30) return relativeReviewDate.format(-Math.max(1, Math.round(days / 7)), "week");
  if (days < 365) return relativeReviewDate.format(-Math.max(1, Math.round(days / 30)), "month");
  return relativeReviewDate.format(-Math.max(1, Math.round(days / 365)), "year");
}

function renderProfileReviews(reviews) {
  profileReviewsList.replaceChildren();
  const realReviews = reviews.filter((review) => !review.isDemo);
  const demoCount = reviews.length - realReviews.length;
  profileReviewsSummary.replaceChildren();
  if (realReviews.length) {
    const average = realReviews.reduce((sum, review) => sum + review.rating, 0) / realReviews.length;
    profileReviewsSummary.append(
      Object.assign(document.createElement("strong"), {textContent:`Оценка ${average.toFixed(1)} / 5`}),
      Object.assign(document.createElement("span"), {textContent:`(${realReviews.length} ${realReviews.length === 1 ? "отзив" : "отзива"})`})
    );
  } else if (demoCount) {
    profileReviewsSummary.append(
      Object.assign(document.createElement("span"), {className:"review-summary-note",textContent:"Отзиви от клиенти"})
    );
  } else {
    profileReviewsSummary.append(
      Object.assign(document.createElement("span"), {className:"review-summary-note",textContent:"Все още няма отзиви"})
    );
  }
  if (!reviews.length) {
    profileReviewsList.append(
      Object.assign(document.createElement("p"), {
        className:"empty-state public-profile-empty-reviews",
        textContent:"Все още няма публикувани отзиви."
      })
    );
    profileReviewsSection.hidden = false;
    return;
  }
  reviews.forEach((review) => {
    const card = document.createElement("article");
    card.className = "review-card public-profile-review-card";
    const heading = document.createElement("div");
    heading.className = "public-review-top";
    const rating = document.createElement("span");
    rating.className = "review-rating";
    rating.textContent = `Оценка ${review.rating} / 5`;
    rating.setAttribute("aria-label", `Оценка ${review.rating} от 5`);
    const date = document.createElement("span");
    date.className = "review-date";
    date.textContent = formatReviewDate(review.createdAt);
    heading.append(rating, date);

    const comment = document.createElement("p");
    comment.textContent = review.comment;
    const avatar = review.authorPhoto
      ? document.createElement("img")
      : document.createElement("span");
    avatar.className = "review-avatar";
    if (review.authorPhoto) {
      avatar.src = review.authorPhoto;
      avatar.alt = `Профилна снимка на ${review.author}`;
    } else {
      avatar.classList.add("review-avatar-placeholder");
      avatar.textContent = review.author.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("bg-BG");
      avatar.setAttribute("aria-label", `Профил на ${review.author}`);
    }
    const identity = document.createElement("div");
    identity.className = "public-review-identity";
    const author = document.createElement("strong");
    author.textContent = review.author;
    const verification = document.createElement("span");
    if (!review.isDemo) {
      verification.className = "review-verified";
      verification.textContent = "Проверен клиент";
    }
    identity.append(author, verification);
    const project = [review.service, review.city].filter(Boolean).join(" · ");
    if (project) {
      identity.append(
        Object.assign(document.createElement("small"), {className:"review-project",textContent:project})
      );
    }
    const reviewer = document.createElement("div");
    reviewer.className = "public-review-author";
    reviewer.append(avatar, identity);
    card.append(heading, comment, reviewer);
    profileReviewsList.append(card);
  });
  profileReviewsSection.hidden = false;
}

async function loadEligibleReviewProjects() {
  const token = localStorage.getItem("stroihub_token") || sessionStorage.getItem("stroihub_token");
  if (!token || getStoredProfileUser()?.role !== "client") return;
  try {
    const response = await fetch(`/api/account/reviews/eligible/${encodeURIComponent(profileId)}`, {
      headers:profileAuthHeaders()
    });
    const projects = await response.json().catch(() => []);
    if (!response.ok) throw new Error(projects.message || "Завършените услуги не бяха заредени.");
    if (!projects.length) return;
    const selector = profileReviewForm.elements.projectId;
    projects.forEach((project) => {
      selector.add(new Option(`${project.service || "Услуга"} · ${project.city || "населено място"}`, project.id));
    });
    reviewComposeSection.hidden = false;
  } catch (error) {
    profileReviewFeedback.textContent = error.message;
    reviewComposeSection.hidden = false;
  }
}

leaveReviewButton?.addEventListener("click", async () => {
  const token = localStorage.getItem("stroihub_token") || sessionStorage.getItem("stroihub_token");
  const user = getStoredProfileUser();
  if (!token || !user) {
    sessionStorage.setItem("stroihub_login_return", location.pathname + location.search);
    location.href = "login.html";
    return;
  }
  if (user.role !== "client") {
    profileReviewFeedback.textContent = "Само клиентски профил може да остави отзив за майстор.";
    reviewComposeSection.hidden = false;
    reviewComposeSection.scrollIntoView({behavior:"smooth", block:"center"});
    return;
  }

  try {
    const response = await fetch(`/api/account/reviews/eligible/${encodeURIComponent(profileId)}`, {
      headers:profileAuthHeaders()
    });
    const projects = await response.json().catch(() => []);
    if (!response.ok) throw new Error(projects.message || "Завършените услуги не бяха заредени.");
    if (!projects.length) {
      profileReviewFeedback.textContent = "Отзив може да се добави след приключена услуга, свързана с твоята заявка.";
      reviewComposeSection.hidden = false;
      reviewComposeSection.scrollIntoView({behavior:"smooth", block:"center"});
      return;
    }
    const selector = profileReviewForm.elements.projectId;
    selector.replaceChildren(new Option("Избери приключена услуга", ""));
    projects.forEach((project) => {
      selector.add(new Option(`${project.service || "Услуга"} · ${project.city || "населено място"}`, project.id));
    });
    profileReviewFeedback.textContent = "";
    reviewComposeSection.hidden = false;
    reviewComposeSection.scrollIntoView({behavior:"smooth", block:"center"});
  } catch (error) {
    profileReviewFeedback.textContent = error.message;
    reviewComposeSection.hidden = false;
  }
});

profileReviewForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = profileReviewForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  profileReviewFeedback.textContent = "";
  const formData = new FormData(profileReviewForm);
  try {
    const response = await fetch("/api/account/reviews", {
      method:"POST",
      headers:{...profileAuthHeaders(),"Content-Type":"application/json"},
      body:JSON.stringify({
        projectId:formData.get("projectId"),
        rating:Number(formData.get("rating")),
        comment:formData.get("comment")
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || "Мнението не беше публикувано.");
    location.reload();
  } catch (error) {
    profileReviewFeedback.textContent = error.message;
    submit.disabled = false;
  }
});

async function loadProfessionalProfile() {
  if (!profileId) {
    profileStatus.textContent = "Липсва идентификатор на профила.";
    profileStatus.classList.add("error");
    return;
  }
  try {
    const response = await fetch(`/api/professionals/${encodeURIComponent(profileId)}`);
    const profile = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(profile.message || "Профилът не е намерен.");
    document.title = `${profile.name} — StroiHub`;
    document.querySelector("#profile-name").textContent = profile.name;
    const profileImage = document.querySelector("#profile-image");
    const firstListing = profile.listings[0];
    const hasUploadedProfilePhoto = Boolean(profile.profilePhoto);
    profileImage.alt = hasUploadedProfilePhoto
      ? `Снимка на ${profile.name}`
      : "Илюстративен портрет, не е реална снимка на специалиста.";
    const profileCity = profile.city || firstListing?.city || "";
    profileLocationText.textContent = `${profileCity}${profile.region && profile.region !== profileCity ? `, обл. ${profile.region}` : ""}`;
    const services = [...new Set([
      ...(Array.isArray(profile.services) ? profile.services : []),
      ...profile.listings.map((listing) => listing.service)
    ].filter(Boolean))];
    const profileFactValues = [
      {text:profile.experience !== null && profile.experience !== undefined ? `${profile.experience} г. опит` : ""},
      {text:profile.primaryCategory || "", primary:true},
      ...services.map((service) => ({text:service}))
    ].filter((fact) => fact.text);
    profileFacts.replaceChildren(...profileFactValues.map((fact) =>
      Object.assign(document.createElement("span"), {
        className:`profile-fact${fact.primary ? " profile-fact-primary" : ""}`,
        textContent:fact.text
      })
    ));
    document.querySelector("#profile-description").textContent = profile.description || firstListing?.description || "";
    const additionalCategories = (profile.categories || []).filter((category) => category !== profile.primaryCategory);
    const profileDetails = [
      profile.workPreference ? `Предпочита да работи ${profile.workPreference.toLowerCase()}` : "",
      additionalCategories.length ? `Категории: ${additionalCategories.join(", ")}` : "",
      profile.additionalCities ? `Работи и в: ${profile.additionalCities}` : ""
    ].filter(Boolean);
    const profileDetailsElement = document.querySelector("#profile-details");
    profileDetailsElement.textContent = profileDetails.join(" · ");
    if (/^https?:\/\/\S+$/i.test(profile.professionalLink || "")) {
      if (profileDetailsElement.textContent) profileDetailsElement.append(" · ");
      const link = document.createElement("a");
      link.href = profile.professionalLink;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Професионална страница";
      profileDetailsElement.append(link);
    }
    profileImage.src = profile.profilePhoto
      || getGeneratedProfessionalPhotoUrl(requestedServiceCategory || firstListing?.serviceCategory || profile.primaryCategory, profile.id || profileId);
    renderProfileReviews(Array.isArray(profile.reviews) ? profile.reviews : []);
    profileListings.replaceChildren();
    portfolioList.replaceChildren();
    profile.listings.forEach((listing) => {
      const card = document.createElement("article");
      card.className = "professional-card";
      const image = document.createElement("img");
      image.className = "professional-image service-category-image";
      image.src = getRepairTaskIconDataUrl(listing.service, listing.serviceCategory);
      image.alt = `Икона за услугата: ${listing.service}`;
      const copy = document.createElement("div");
      copy.className = "professional-card-body";
      copy.append(
        Object.assign(document.createElement("span"), {className:"service-tag",textContent:listing.service}),
        Object.assign(document.createElement("h3"), {textContent:listing.title || listing.service}),
        Object.assign(document.createElement("p"), {textContent:listing.description}),
        Object.assign(document.createElement("small"), {textContent:listing.city})
      );
      card.append(image, copy);
      if (listing.service === listing.title || !listing.title) copy.querySelector(".service-tag").remove();
      profileListings.append(card);
    });
    if (!profile.listings.length) {
      profileListings.append(
        Object.assign(document.createElement("p"), {
          className:"empty-state public-profile-services-empty",
          textContent:"Все още няма добавени услуги."
        })
      );
    }
    (profile.portfolio || []).forEach((project) => {
      const card = document.createElement("article");
      card.className = "portfolio-card public-profile-gallery-card public-profile-project-card";
      const useTaskIcon = isGenericProjectImage(project.image);
      const imageFrame = document.createElement(useTaskIcon ? "div" : "button");
      imageFrame.className = `gallery-image-frame${useTaskIcon ? " project-image-placeholder" : ""}`;
      const image = document.createElement("img");
      image.src = useTaskIcon
        ? getRepairTaskIconDataUrl(project.title || project.category, project.serviceCategory || project.category)
        : project.image;
      image.alt = project.title
        ? `${useTaskIcon ? "Икона" : "Изображение"} за проект: ${project.title}`
        : "Илюстрация на проект";
      image.loading = "lazy";
      imageFrame.append(image);
      const copy = document.createElement("div");
      copy.className = "public-profile-gallery-copy";
      if (!useTaskIcon) {
        imageFrame.type = "button";
        imageFrame.setAttribute("aria-label", "Увеличи снимката на " + project.title);
        imageFrame.addEventListener("click", () => openProjectPhoto(image, project.title));
      }
      const budget = project.budget == null
        ? "Не е посочен"
        : `${Number(project.budget).toLocaleString("bg-BG", {maximumFractionDigits:2})} €`;
      const durationDays = Number(project.durationDays);
      const duration = Number.isInteger(durationDays) && durationDays > 0
        ? `${durationDays} ${durationDays === 1 ? "ден" : "дни"}`
        : "Не е посочена";
      const projectMeta = document.createElement("div");
      projectMeta.className = "public-profile-project-meta";
      projectMeta.append(
        Object.assign(document.createElement("p"), {textContent:`Бюджет: ${budget}`}),
        Object.assign(document.createElement("p"), {textContent:`Продължителност: ${duration}`})
      );
      copy.append(
        Object.assign(document.createElement("span"), {className:"service-tag",textContent:project.category}),
        Object.assign(document.createElement("h3"), {textContent:project.title}),
        Object.assign(document.createElement("p"), {textContent:project.description}),
        projectMeta
      );
      card.append(imageFrame, copy);
      portfolioList.append(card);
    });
    (profile.portfolioPhotos || []).forEach((photo, index) => {
      const canOpenPhoto = /^data:image\/(?:jpeg|png|webp);base64,/i.test(photo) || /^\/images\//i.test(photo);
      const card = document.createElement(canOpenPhoto ? "a" : "article");
      card.className = "portfolio-card public-profile-gallery-card public-profile-photo-card";
      if (canOpenPhoto) {
        card.addEventListener("click", event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          openProjectPhoto(image, image.alt);
        });
        card.href = photo;
        card.target = "_blank";
        card.rel = "noopener noreferrer";
        card.setAttribute("aria-label", `Отвори снимка на завършен проект ${index + 1}`);
      }
      const imageFrame = document.createElement("div");
      imageFrame.className = "gallery-image-frame";
      const image = document.createElement("img");
      image.src = photo;
      image.alt = `Завършен проект ${index + 1}`;
      image.loading = "lazy";
      imageFrame.append(image);
      if (canOpenPhoto) {
        imageFrame.append(
          Object.assign(document.createElement("span"), {className:"gallery-view-more",textContent:"Виж повече"})
        );
      }
      const copy = document.createElement("div");
      copy.className = "public-profile-gallery-copy";
      copy.append(
        Object.assign(document.createElement("h3"), {textContent:`Завършен проект ${index + 1}`}),
        Object.assign(document.createElement("small"), {textContent:profile.city || "Портфолио"})
      );
      card.append(imageFrame, copy);
      portfolioList.append(card);
    });
    profileSection.hidden = false;
    listingSection.hidden = false;
    const portfolioCount = (profile.portfolio || []).length + (profile.portfolioPhotos || []).length;
    portfolioCaption.textContent = portfolioCount
      ? String(portfolioCount)
      : "";
    if (!portfolioCount) {
      portfolioList.append(
        Object.assign(document.createElement("p"), {
          className:"empty-state public-profile-gallery-empty",
          textContent:"Все още няма снимки и описания на реализирани проекти."
        })
      );
    }
    portfolioSection.hidden = false;
    profileStatus.textContent = "";
    await loadEligibleReviewProjects();
    document.querySelector("#send-request").addEventListener("click", () => {
      const token = localStorage.getItem("stroihub_token") || sessionStorage.getItem("stroihub_token");
      const user = getStoredProfileUser();
      if (token && user?.role !== "client") {
        showProfileToast("Изпращането на заявки е достъпно за клиентски профили.");
        return;
      }
      if (!token) {
        location.href = `login.html?returnTo=${encodeURIComponent(`client-dashboard.html?professionalId=${profile.id}`)}`;
        return;
      }
      location.href = `client-dashboard.html?professionalId=${encodeURIComponent(profile.id)}`;
    });
    document.querySelector("#favorite-profile").addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const headers = profileAuthHeaders();
        const response = await fetch("/api/account/favorites", {headers});
        const favorites = await response.json().catch(() => []);
        if (!response.ok) throw new Error(favorites.message || "Любимите профили не бяха заредени.");
        const updated = favorites.includes(profile.id)
          ? favorites.filter((id) => id !== profile.id)
          : [...favorites, profile.id];
        const saveResponse = await fetch("/api/account/favorites", {
          method:"PUT",
          headers:{...headers,"Content-Type":"application/json"},
          body:JSON.stringify({professionalIds:updated})
        });
        const saved = await saveResponse.json().catch(() => ({}));
        if (!saveResponse.ok) throw new Error(saved.message || "Промяната не беше запазена.");
        button.querySelector("span").textContent = saved.includes(profile.id) ? "Премахни от любими" : "Добави в любими";
        showProfileToast(saved.includes(profile.id) ? "Профилът е добавен в любимите." : "Профилът е премахнат от любимите.");
      } catch (error) {
        showProfileToast(error.message);
      } finally {
        button.disabled = false;
      }
    });
    if (localStorage.getItem("stroihub_token") || sessionStorage.getItem("stroihub_token")) {
      const favoriteResponse = await fetch("/api/account/favorites", {headers:profileAuthHeaders()});
      if (favoriteResponse.ok) {
        const favorites = await favoriteResponse.json();
        document.querySelector("#favorite-profile span").textContent = favorites.includes(profile.id)
          ? "Премахни от любими"
          : "Добави в любими";
      }
    }
  } catch (error) {
    profileStatus.textContent = error.message;
    profileStatus.classList.add("error");
  }
}

updateProfileHeader();
void loadProfessionalProfile();
