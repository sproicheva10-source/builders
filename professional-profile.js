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
const profileWork = document.querySelector(".profile-work");
const cover = document.querySelector(".profile-cover");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
cover.addEventListener("pointermove", event => {
  if (reduceMotion.matches || event.pointerType !== "mouse") return;
  const bounds = cover.getBoundingClientRect();
  cover.style.setProperty("--pan", ((event.clientX - bounds.left) / bounds.width - .5) * 12 + "px");
});
cover.addEventListener("pointerleave", () => cover.style.removeProperty("--pan"));

function showTradeDetail(service) {
  const details = [
    [/ламинат|подов|паркет|настил|плочк/i, "M650 170L787 187 1050 170M680 169L712 178M735 175L758 183M830 181L854 178M888 178L910 175M945 174L972 171"],
    [/стък|дограм|прозор/i, "M798 101V63L925 59V98ZM821 62V100M847 62V100M872 61V99M898 60V98"],
    [/покрив|изолац/i, "M665 34L808 18 1033 39 785 48ZM701 38L843 21M744 43L895 26"],
    [/електро|освет|контакт/i, "M805 119V133L797 140H813L805 133M848 117V131L840 138H856L848 131M894 116V130L886 137H902L894 130"],
    [/бояди|мазил|фасад/i, "M650 161V103L784 117V180M949 113L965 112V166L949 167Z"]
  ];
  const match = details.find(([pattern]) => pattern.test(service));
  if (match) document.querySelector("#trade-detail").setAttribute("d", match[1]);
}
const viewButtons = document.querySelectorAll(".profile-tabs button");
function selectView(view) {
  profileWork.dataset.view = view;
  for (const button of viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
}
for (const button of viewButtons) {
  button.addEventListener("click", () => selectView(button.dataset.view));
}
document.querySelector("#profile-score").addEventListener("click", () => selectView("reviews"));
document.querySelector("#share-profile").addEventListener("click", async () => {
  const url = new URL(location.href);
  url.hash = "";
  try {
    if (navigator.share) {
      await navigator.share({title:document.title,url:url.href});
    } else {
      await navigator.clipboard.writeText(url.href);
      showProfileToast("Връзката към профила е копирана.");
    }
  } catch (error) {
    if (error.name !== "AbortError") window.prompt("Копирай връзката към профила", url.href);
  }
});

const directoryLink = document.querySelector(".directory-link");
if (getStoredProfileUser()?.role === "client" && (StroiSession.user())) {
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
  const signedIn = StroiSession.user();
  const storedUser = localStorage.getItem("stroihub_user") || sessionStorage.getItem("stroihub_user");
  let user = null;
  try {
    user = storedUser ? JSON.parse(storedUser) : null;
  } catch {
    user = null;
  }
  const action = document.createElement("a");
  if (signedIn && user) {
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
  const signedIn = StroiSession.user();
  if (!signedIn) throw new Error("Влез в профила си, за да запазваш любими специалисти.");
  return {"X-StroiHub":"1"};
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
  const order = document.querySelector("#public-review-order");
  order.hidden = reviews.length < 2;
  const score = document.querySelector("#profile-score");
  score.hidden = !reviews.length;
  const ratings = realReviews.length ? realReviews : reviews;
  profileReviewsSummary.hidden = !ratings.length;
  if (ratings.length) {
    const average = ratings.reduce((sum, review) => sum + review.rating, 0) / ratings.length;
    score.textContent = average.toLocaleString("bg-BG",{minimumFractionDigits:1,maximumFractionDigits:1}) + " (" + ratings.length + ")";
    score.setAttribute("aria-label", "Оценка " + average.toFixed(1) + " от 5, отзиви: " + ratings.length);
    profileReviewsSummary.querySelector("strong").textContent = average.toLocaleString("bg-BG",{minimumFractionDigits:1,maximumFractionDigits:1});
    profileReviewsSummary.querySelector(".public-stars").style.setProperty("--filled", average * 20 + "%");
    profileReviewsSummary.querySelector(".public-count").textContent = (ratings.length === 1 ? "1 отзив" : ratings.length + " отзива");
    const distribution = profileReviewsSummary.querySelector(".public-distribution");
    distribution.replaceChildren();
    for (let grade = 5; grade >= 1; grade--) {
      const count = ratings.filter(review => review.rating === grade).length;
      const row = document.createElement("div");
      const bar = document.createElement("span");
      bar.style.setProperty("--filled", count / ratings.length * 100 + "%");
      row.append(grade + " ★", bar, String(count));
      distribution.append(row);
    }
  }
  if (!reviews.length) {
    profileReviewsList.append(
      Object.assign(document.createElement("p"), {
        className:"empty-state public-profile-empty-reviews",
        textContent:"Все още няма отзиви. След приключена заявка можеш да споделиш мнението си за работата на майстора."
      })
    );
    profileReviewsSection.hidden = false;
    return;
  }
  const cards = reviews.map((review) => {
    const card = document.createElement("article");
    card.className = "review-card public-profile-review-card";
    const heading = document.createElement("div");
    heading.className = "public-review-top";
    const rating = document.createElement("span");
    rating.className = "public-stars";
    rating.textContent = "★★★★★";
    rating.style.setProperty("--filled", review.rating * 20 + "%");
    rating.setAttribute("role","img");
    rating.setAttribute("aria-label", `Оценка ${review.rating} от 5`);
    const date = document.createElement("span");
    date.className = "review-date";
    date.textContent = formatReviewDate(review.createdAt);
    date.title = new Date(review.createdAt).toLocaleDateString("bg-BG",{dateStyle:"long"});

    const comment = document.createElement("p");
    comment.textContent = review.comment;
    const photo = getReviewerPhotoUrl(review);
    const avatar = photo ? document.createElement("img") : showInitials();
    function showInitials() {
      const placeholder = document.createElement("span");
      placeholder.className = "review-avatar review-avatar-placeholder";
      placeholder.textContent = review.author.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toLocaleUpperCase("bg-BG");
      placeholder.setAttribute("aria-hidden", "true");
      return placeholder;
    }
    if (photo) {
      avatar.className = "review-avatar";
      avatar.loading = "lazy";
      avatar.onerror = () => avatar.replaceWith(showInitials());
      avatar.src = photo;
      avatar.alt = "";
    }
    const identity = document.createElement("div");
    identity.className = "public-review-identity";
    const author = document.createElement("strong");
    author.textContent = review.author;
    const verification = document.createElement("span");
    if (!review.isDemo) {
      verification.className = "review-verified";
      verification.textContent = review.workConfirmed ? "Клиентът потвърди изпълнението" : "Клиент по приключена заявка";
    } else {
      verification.textContent = review.demoWorkConfirmed ? "Потвърдена услуга" : "Примерен отзив";
    }
    identity.append(author, verification);
    const reviewer = document.createElement("div");
    reviewer.className = "public-review-author";
    reviewer.append(avatar, identity);
    const details = document.createElement("div");
    details.className = "review-details";
    details.append(rating, date);
    heading.append(reviewer, details);
    card.append(heading, comment);
    const project = [review.service, review.city].filter(Boolean).join(" · ");
    if (project) {
      card.append(
        Object.assign(document.createElement("small"), {className:"review-project",textContent:project})
      );
    }
    const report = document.createElement("a");
    report.className = "report-link";
    report.textContent = "Докладвай отзива";
    report.href = "report.html?" + new URLSearchParams({
      review:"1", target:"Профил " + profileId + " · Отзив от " + review.author + " · " + review.createdAt
    });
    card.append(report);
    return {card, review};
  });
  function sortCards() {
    const direction = order.value === "high" ? -1 : order.value === "low" ? 1 : 0;
    cards.sort((a,b) => direction * (a.review.rating - b.review.rating) || Date.parse(b.review.createdAt) - Date.parse(a.review.createdAt));
    profileReviewsList.replaceChildren(...cards.map(item => item.card));
  }
  order.onchange = sortCards;
  sortCards();
  profileReviewsSection.hidden = false;
}

async function loadEligibleReviewProjects() {
  const signedIn = StroiSession.user();
  if (!signedIn || getStoredProfileUser()?.role !== "client") return;
  try {
    const response = await StroiSession.request(`/api/account/reviews/eligible/${encodeURIComponent(profileId)}`, {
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
  const signedIn = StroiSession.user();
  const user = getStoredProfileUser();
  if (!signedIn || !user) {
    sessionStorage.setItem("stroihub_login_return", location.pathname + location.search);
    location.href = "login.html";
    return;
  }
  if (user.role !== "client") {
    profileReviewFeedback.textContent = "Само клиентски профил може да остави отзив за майстор.";
    reviewComposeSection.hidden = false;
    reviewComposeSection.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block:"center"});
    return;
  }

  try {
    const response = await StroiSession.request(`/api/account/reviews/eligible/${encodeURIComponent(profileId)}`, {
      headers:profileAuthHeaders()
    });
    const projects = await response.json().catch(() => []);
    if (!response.ok) throw new Error(projects.message || "Завършените услуги не бяха заредени.");
    if (!projects.length) {
      profileReviewFeedback.textContent = "Отзив може да се добави след приключена услуга, свързана с твоята заявка.";
      reviewComposeSection.hidden = false;
      reviewComposeSection.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block:"center"});
      return;
    }
    const selector = profileReviewForm.elements.projectId;
    selector.replaceChildren(new Option("Избери приключена услуга", ""));
    projects.forEach((project) => {
      selector.add(new Option(`${project.service || "Услуга"} · ${project.city || "населено място"}`, project.id));
    });
    profileReviewFeedback.textContent = "";
    reviewComposeSection.hidden = false;
    reviewComposeSection.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block:"center"});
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
    const response = await StroiSession.request("/api/account/reviews", {
      method:"POST",
      headers:{...profileAuthHeaders(),"Content-Type":"application/json"},
      body:JSON.stringify({
        projectId:formData.get("projectId"),
        rating:Number(formData.get("rating")),
        workConfirmed:formData.has("workConfirmed"),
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
    location.replace("/professional-profile");
    return;
  }
  try {
    const response = await fetch(`/api/professionals/${encodeURIComponent(profileId)}`);
    const profile = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(profile.message || "Профилът не е намерен.");
    document.title = `${profile.name} — StroiHub`;
    document.querySelector("#profile-name").textContent = profile.name;
    document.querySelector("#report-person").href = "report.html?" + new URLSearchParams({target:"Профил " + profile.name + " · " + profile.id});
    const profileImage = document.querySelector("#profile-image");
    const firstListing = profile.listings[0];
    const isCompany = profile.role === "company";
    if (isCompany) {
      document.body.classList.add("public-company");
      const badge = document.createElement("span");
      badge.className = "company-badge";
      badge.textContent = "Фирма";
      document.querySelector("#profile-name").before(badge);
      const about = document.querySelector("#profile-about");
      about.querySelector("h2").textContent = "За фирмата";
      about.append(document.querySelector("#company-info"), document.querySelector("#report-person"));
      document.querySelector("#company-info").hidden = false;
      document.querySelector("#company-eik").textContent = profile.companyEik || "не е посочен";
    }
    if (profile.plan) {
      const plan = document.createElement("span");
      plan.className = "public-plan";
      plan.textContent = profile.plan;
      plan.title = "Абонаментен план";
      document.querySelector("#profile-name").before(plan);
    }
    const hasUploadedProfilePhoto = Boolean(profile.profilePhoto);
    profileImage.alt = hasUploadedProfilePhoto
      ? `Снимка на ${profile.name}`
      : isCompany ? "" : "Илюстративен портрет, не е реална снимка на специалиста.";
    const profileCity = profile.city || firstListing?.city || "";
    profileLocationText.textContent = `${profileCity}${profile.region && profile.region !== profileCity ? `, обл. ${profile.region}` : ""}`;
    const services = [...new Set([
      ...(Array.isArray(profile.services) ? profile.services : []),
      ...profile.listings.map((listing) => listing.service)
    ].filter(Boolean))];
    const specialty = services[0] || profile.primaryCategory || "";
    document.querySelector("#profile-specialty").textContent = specialty;
    if (!isCompany) showTradeDetail(specialty);
    if (profile.isDemo) {
      const note = document.createElement("small");
      note.textContent = "Примерен профил с илюстративни оценки и потвърждения.";
      document.querySelector(".profile-meta").after(note);
    }
    profileFacts.textContent = profile.experience == null ? "" : `${profile.experience} г. опит`;
    document.querySelector("#profile-description").textContent = profile.description || firstListing?.description || "";
    const additionalCategories = (profile.categories || []).filter((category) => category !== profile.primaryCategory);
    const profileDetails = [
      services.length > 1 ? `Още услуги: ${services.slice(1).join(", ")}` : "",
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
    document.querySelector("#profile-about").hidden = !isCompany && !profileDetailsElement.textContent && !document.querySelector("#profile-description").textContent;
    profileImage.src = profile.profilePhoto
      || (isCompany ? "images/company.svg" : getGeneratedProfessionalPhotoUrl(requestedServiceCategory || firstListing?.serviceCategory || profile.primaryCategory, profile.id || profileId));
    addWorkConfirmation(document.querySelector(".profile-meta"), profile.reviews, () => selectView("reviews"));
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
      if (listing.description === document.querySelector("#profile-description").textContent) {
        copy.querySelector("p").classList.add("repeated-description");
      }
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
      const signedIn = StroiSession.user();
      const user = getStoredProfileUser();
      if (signedIn && user?.role !== "client") {
        showProfileToast("Изпращането на заявки е достъпно за клиентски профили.");
        return;
      }
      if (!signedIn) {
        location.href = `login.html?returnTo=${encodeURIComponent(`client-dashboard.html?professionalId=${profile.id}`)}`;
        return;
      }
      location.href = `client-dashboard.html?professionalId=${encodeURIComponent(profile.id)}`;
    });
    const favorite = document.querySelector("#favorite-profile");
    function updateFavorite(saved) {
      favorite.classList.toggle("saved",saved);
      favorite.title = saved ? "Премахни от любими" : "Добави в любими";
      favorite.querySelector("span").textContent = favorite.title;
    }
    updateFavorite(false);
    favorite.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const headers = profileAuthHeaders();
        const response = await StroiSession.request("/api/account/favorites", {headers});
        const favorites = await response.json().catch(() => []);
        if (!response.ok) throw new Error(favorites.message || "Любимите профили не бяха заредени.");
        const updated = favorites.includes(profile.id)
          ? favorites.filter((id) => id !== profile.id)
          : [...favorites, profile.id];
        const saveResponse = await StroiSession.request("/api/account/favorites", {
          method:"PUT",
          headers:{...headers,"Content-Type":"application/json"},
          body:JSON.stringify({professionalIds:updated})
        });
        const saved = await saveResponse.json().catch(() => ({}));
        if (!saveResponse.ok) throw new Error(saved.message || "Промяната не беше запазена.");
        updateFavorite(saved.includes(profile.id));
        showProfileToast(saved.includes(profile.id) ? "Профилът е добавен в любимите." : "Профилът е премахнат от любимите.");
      } catch (error) {
        showProfileToast(error.message);
      } finally {
        button.disabled = false;
      }
    });
    if (StroiSession.user()) {
      const favoriteResponse = await StroiSession.request("/api/account/favorites", {headers:profileAuthHeaders()});
      if (favoriteResponse.ok) {
        const favorites = await favoriteResponse.json();
        updateFavorite(favorites.includes(profile.id));
      }
    }
  } catch (error) {
    profileStatus.textContent = error.message;
    profileStatus.classList.add("error");
  }
}

updateProfileHeader();
void loadProfessionalProfile();
