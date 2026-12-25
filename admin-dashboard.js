const signedIn = StroiSession.user();
const storedUser = localStorage.getItem("stroihub_user") || sessionStorage.getItem("stroihub_user");
let user = null;
try { user = storedUser ? JSON.parse(storedUser) : null; } catch { user = null; }

function getHeaders() {
  return {"X-StroiHub":"1","Content-Type":"application/json"};
}

async function apiRequest(url, options = {}) {
  const response = await StroiSession.request(url, {...options, headers: getHeaders()});
  if (response.status === 401) location.replace("login.html");
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Заявката не беше изпълнена.");
  return result;
}

function setFeedback(message) {
  document.querySelector("#admin-feedback").textContent = message;
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value ?? "";
  return element.innerHTML.replaceAll('"', "&quot;");
}

async function loadSummary() {
  const summary = await apiRequest("/api/admin/summary");
  document.querySelectorAll("[data-summary]").forEach((element) => {
    element.textContent = summary[element.dataset.summary] ?? 0;
  });
}

async function loadUsers() {
  const users = await apiRequest("/api/admin/users");
  const roleCounts = users.reduce((counts, item) => {
    counts[item.role] = (counts[item.role] || 0) + 1;
    return counts;
  }, {});
  roleCounts.professional = (roleCounts.professional || 0) + (roleCounts.company || 0);
  const total = users.length || 1;
  const percent = role => 100 * (roleCounts[role] || 0) / total;
  const ring = document.querySelector(".ring");
  ring.style.setProperty("--clients", percent("client") + "%");
  ring.style.setProperty("--trades", (percent("client") + percent("professional")) + "%");
  ring.classList.toggle("populated", users.length > 0);
  document.querySelectorAll("[data-role-row]").forEach(row => {
    const role = row.dataset.roleRow;
    row.querySelector("dd").innerHTML = (roleCounts[role] || 0) + " <span>" + Math.round(percent(role)) + "%</span>";
  });

  document.querySelector("#admin-recent-users").innerHTML = users.slice(0, 5).map((item) => {
    const initials = escapeHtml((item.name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase());
    const name = escapeHtml(item.name || item.email || "Без име");
    const profile = item.role === "admin" ? `<strong>${name}</strong>`
      : `<button class="profile-link" type="button" data-view-user="${escapeHtml(item.id)}">${name}</button>`;
    return `<div class="admin-recent-user"><span class="admin-recent-avatar">${initials}</span><div>${profile}<small>${escapeHtml(item.email)}</small></div><span class="admin-role ${escapeHtml(item.role)}">${escapeHtml(item.role === "professional" ? "Специалист" : item.role === "company" ? "Фирма" : item.role === "client" ? "Клиент" : "Админ")}</span></div>`;
  }).join("") || '<div class="empty-copy">Няма потребители.</div>';

  document.querySelector("#admin-users").innerHTML = users.map((item) => `
    <tr>
      <td>${escapeHtml(item.name)}${item.similarNames?.length ? `<br><small>Сходни: ${escapeHtml(item.similarNames.join(", "))}</small>` : ""}</td>
      <td>${escapeHtml(item.email)}</td>
      <td><span class="admin-role ${escapeHtml(item.role)}">${escapeHtml(item.role === "professional" ? "Специалист" : item.role === "company" ? "Фирма" : item.role === "client" ? "Клиент" : item.role === "admin" ? "Админ" : item.role)}</span></td>
      <td>${escapeHtml(item.city)}</td>
      <td>${item.role === "admin" ? "—" : `<div class="admin-actions"><button class="admin-action admin-action-secondary" type="button" data-view-user="${escapeHtml(item.id)}">Виж</button><button class="admin-action" type="button" data-edit-user="${escapeHtml(item.id)}">Редактирай</button><button class="admin-danger" type="button" data-delete-user="${escapeHtml(item.id)}">Изтрий</button></div>`}</td>
    </tr>`).join("") || '<tr><td colspan="5">Няма потребители.</td></tr>';
}

async function loadListings() {
  const listings = await apiRequest("/api/admin/listings");
  document.querySelector("#admin-listings").innerHTML = listings.map((item) => `
    <tr>
      <td>${escapeHtml(item.title || item.service)}</td>
      <td>${escapeHtml(item.owner)}</td>
      <td>${escapeHtml(item.city)}</td>
      <td class="admin-description">${escapeHtml(item.description)}</td>
      <td><div class="admin-actions"><button class="admin-action admin-action-secondary" type="button" data-view-listing="${escapeHtml(item.id)}">Виж</button><button class="admin-action" type="button" data-edit-listing="${escapeHtml(item.id)}">Редактирай</button><button class="admin-danger" type="button" data-delete-listing="${escapeHtml(item.id)}">Изтрий</button></div></td>
    </tr>`).join("") || '<tr><td colspan="5">Няма обяви.</td></tr>';
}

const projectStatuses = [
  ["sent", "Изпратено"], ["accepted", "Прието"], ["declined", "Отказано"],
  ["discussion", "В процес на обсъждане"], ["completed", "Приключено"],
  ["proposal", "Предложение от майстора"]
];

async function loadProjects() {
  const projects = await apiRequest("/api/admin/projects");
  document.querySelector("#admin-projects").innerHTML = projects.map((item) => `
    <tr>
      <td>${escapeHtml(item.client)}</td>
      <td>${escapeHtml(item.service)}</td>
      <td>${escapeHtml(item.city)}</td>
      <td>
        <select class="admin-status" data-project-status="${escapeHtml(item.id)}"
                aria-label="Статус на проект за ${escapeHtml(item.service)} — ${escapeHtml(item.client)}">
          ${projectStatuses.filter(([key,label]) => key !== "proposal" || item.status === label)
            .map(([key,label]) => `<option data-state="${key}"${key === "proposal" ? " disabled" : ""}${label === item.status ? " selected" : ""}>${label}</option>`).join("")}
        </select>
      </td>
      <td>${escapeHtml(item.professional)}</td>
    </tr>`).join("") || '<tr><td colspan="5">Няма проекти.</td></tr>';
}

function filterRows(section) {
  const term = section.querySelector("input").value.trim().toLowerCase();
  const labels = [...section.querySelectorAll("th")].map(th => th.textContent);
  const rows = [...section.querySelectorAll("tbody tr")].filter(row => row.cells.length > 1);
  let count = 0;
  for (const row of rows) {
    const text = [...row.cells].map((cell, index) => {
      cell.dataset.label = labels[index];
      if (cell.querySelector("button")) return "";
      return cell.querySelector("select")?.value ?? cell.textContent;
    }).join(" ").toLowerCase();
    row.hidden = !text.includes(term);
    if (!row.hidden) count++;
  }
  section.querySelector("output").textContent = count + " от " + rows.length;
  section.querySelector(".no-results").hidden = !rows.length || count > 0;
}
document.querySelectorAll(".admin-section").forEach(section => {
  section.querySelector("input").addEventListener("input", () => filterRows(section));
});

const refreshButton = document.querySelector("#refresh");
async function loadMessages() {
  const messages = await apiRequest("/api/admin/messages");
  const list = document.querySelector("#messages-list");
  list.replaceChildren();
  const open = new Set(messages.filter(item => !item.topic.startsWith("Разгледано · ")));
  document.querySelector("#inbox-count").textContent = "· Нови " + open.size;
  for (const item of messages) {
    const article = document.createElement("article");
    const title = document.createElement("strong");
    title.textContent = item.topic + " · " + new Date(item.createdAt).toLocaleString("bg-BG");
    const body = document.createElement("p");
    body.textContent = [item.name + " · " + item.email, item.message, "№ " + item.id].join("\n");
    article.append(title,body);
    const resolve = open.has(item);
    const button = document.createElement("button");
    button.textContent = resolve ? "Отбележи като разгледано" : "Изтрий окончателно";
    button.onclick = async () => {
      if (!resolve && !confirm("Да изтрия ли окончателно разгледаното съобщение?")) return;
      try {
        const path = "/api/admin/messages/" + encodeURIComponent(item.id);
        await apiRequest(resolve ? path + "/resolve" : path, {method:resolve ? "PATCH" : "DELETE"});
        await loadMessages();
      } catch (error) { setFeedback(error.message); }
    };
    article.append(button);
    list.append(article);
  }
  if (!messages.length) list.textContent = "Няма входящи съобщения.";
}

async function loadCategoryProposals() {
  const proposals = await apiRequest("/api/admin/category-proposals");
  document.querySelector("#admin-category-proposals").innerHTML = proposals.map((item) => {
    const status = item.status === "pending" ? "Очаква одобрение"
      : item.status === "approved" ? "Одобрено" : "Отхвърлено";
    const actions = item.status === "pending"
      ? `<div class="admin-actions">
          <button class="admin-action" type="button" data-edit-category-proposal="${escapeHtml(item.id)}">Редактирай</button>
          <button class="admin-action admin-action-secondary" type="button" data-approve-category-proposal="${escapeHtml(item.id)}">Одобри</button>
          <button class="admin-danger" type="button" data-reject-category-proposal="${escapeHtml(item.id)}">Отхвърли</button>
        </div>`
      : "—";
    return `<tr>
      <td>${item.type === "category" ? "Категория" : "Подкатегория"}</td>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.parentCategory || "—")}</td>
      <td>${escapeHtml(item.submittedBy)}</td>
      <td>${escapeHtml(status)}</td>
      <td>${actions}</td>
    </tr>`;
  }).join("") || '<tr><td colspan="6">Няма предложения.</td></tr>';
}

document.querySelector("#admin-category-proposals").addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-edit-category-proposal]");
  const approve = event.target.closest("[data-approve-category-proposal]");
  const reject = event.target.closest("[data-reject-category-proposal]");
  try {
    if (edit) {
      const id = edit.dataset.editCategoryProposal;
      const row = edit.closest("tr");
      const currentName = row.children[1].textContent.trim();
      const currentParent = row.children[2].textContent.trim();
      const name = prompt("Коригирай имената на предложението:", currentName);
      if (name === null) return;
      let parentCategory = currentParent === "—" ? "" : currentParent;
      if (row.children[0].textContent.trim() === "Подкатегория")
        parentCategory = prompt("Коригирай родителската категория:", parentCategory) ?? parentCategory;
      await apiRequest(`/api/admin/category-proposals/${encodeURIComponent(id)}`, {
        method:"PUT",
        body:JSON.stringify({name:name.trim(), parentCategory})
      });
    } else if (approve) {
      await apiRequest(`/api/admin/category-proposals/${encodeURIComponent(approve.dataset.approveCategoryProposal)}/approve`, {method:"POST"});
    } else if (reject) {
      if (!confirm("Да отхвърля ли предложението?")) return;
      await apiRequest(`/api/admin/category-proposals/${encodeURIComponent(reject.dataset.rejectCategoryProposal)}/reject`, {method:"POST"});
    } else {
      return;
    }
    await loadCategoryProposals();
    setFeedback("Категориалното предложение беше обновено.");
  } catch (error) {
    setFeedback(error.message);
  }
});

async function refreshAll() {
  refreshButton.disabled = true;
  try {
    await Promise.all([loadSummary(), loadUsers(), loadListings(), loadProjects(), loadCategoryProposals(), loadMessages()]);
    document.querySelectorAll(".admin-section").forEach(filterRows);
    const time = new Date().toLocaleTimeString("bg-BG", {hour:"2-digit",minute:"2-digit"});
    document.querySelector("#sync-time").textContent = "Обновено в " + time;
  } finally {
    refreshButton.disabled = false;
  }
}
refreshButton.addEventListener("click", () => {
  setFeedback("");
  refreshAll().catch(error => setFeedback(error.message));
});

const foldNav = document.querySelector("#fold-nav");
foldNav.addEventListener("click", () => {
  const folded = document.body.classList.toggle("folded");
  foldNav.setAttribute("aria-expanded", String(!folded));
  foldNav.setAttribute("aria-label", folded ? "Разгъни менюто" : "Свий менюто");
});
async function showRevenue() {
  const panel = document.querySelector("#revenue-report");
  const euro = cents => (cents/100).toLocaleString("bg-BG",{minimumFractionDigits:2}) + " €";
  panel.textContent = "Зареждане…";
  try {
    const response = await StroiSession.request("/api/admin/revenue");
    if (!response.ok) throw new Error();
    const report = await response.json();
    panel.innerHTML = `<h2>Общо за всички примерни поръчки · ${euro(report.total)}</h2>
      <p>Активни планове · ${report.active} &nbsp; Промотирани профили · ${report.promoted}</p>`;
    for (const item of report.items) {
      const row = document.createElement("div");
      const amount = document.createElement("strong");
      amount.textContent = euro(item.cents);
      row.append((item.promotion ? "Промотиране · " : "") + item.name + " × " + item.count, amount);
      panel.append(row);
    }
  } catch { panel.textContent = "Отчетът не е достъпен. Опитай отново."; }
}
document.querySelectorAll("[data-admin-tab]").forEach((tab) => {
  tab.title = tab.getAttribute("aria-label");
  tab.addEventListener("click", () => {
    document.querySelectorAll("[data-admin-tab]").forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");
    if (tab.dataset.adminTab === "revenue") void showRevenue();
    document.querySelector("[aria-current]")?.removeAttribute("aria-current");
    tab.setAttribute("aria-current","page");

    document.querySelector("#admin-feedback").textContent = "";
    window.scrollTo(0,0);
    document.querySelectorAll("[data-admin-section]").forEach((section) => {
      section.hidden = section.dataset.adminSection !== tab.dataset.adminTab;
    });
  });
});

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    const tab = document.querySelector('[data-admin-tab="' + button.dataset.open + '"]');
    tab.click();
    tab.focus({preventScroll:true});
  });
});

document.querySelector("#admin-details-dialog").addEventListener("close", () => document.querySelector("main").prepend(document.querySelector("#admin-feedback")));

const detailIcons = {
  email: "M3 5h18v14H3z M3 6l9 7 9-7",
  phone: "M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2Z",
  city: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  owner: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0",
  description: "M5 3h10l4 4v14H5Z M9 9h3m-3 4h6m-6 4h6",
  listing: "M3 3h9l9 9-9 9-9-9Z M8 8h.1"
};
function detailIcon(key) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${detailIcons[key]}"/></svg>`;
}

function showPreview(item, isUser) {
  const roles = {client:"Клиент", professional:"Специалист", company:"Фирма", admin:"Администратор"};
  const title = isUser ? item.name || "Без име" : item.title || "Обява";
  const subtitle = isUser ? roles[item.role] || item.role : item.service;
  const mark = isUser
    ? escapeHtml(title.trim().split(/\s+/).slice(0,2).map(word => word[0]).join("").toUpperCase())
    : detailIcon("listing");
  const fields = isUser
    ? [["email","Имейл"],["phone","Телефон"],["city","Град"]]
    : [["owner","Специалист"],["city","Град"],["description","Описание"]];
  const rows = fields.map(([key,label]) => `<div class="detail-row">
    <dt>${detailIcon(key)}${label}</dt>
    <dd>${escapeHtml(item[key]?.trim() || "Няма данни")}</dd>
  </div>`).join("");
  openDetails(isUser ? "Потребителски профил" : "Детайли за обявата", `
    <div class="detail-identity">
      <span class="detail-mark" aria-hidden="true">${mark}</span>
      <div><h3>${escapeHtml(title)}</h3><span>${escapeHtml(subtitle)}</span></div>
    </div>
    <dl class="admin-details-grid">${rows}</dl>`, null, isUser);
}

function openDetails(title, html, saveOptions = null, isProfile = false) {
  const dialog = document.querySelector("#admin-details-dialog");
  dialog.classList.toggle("preview", !saveOptions);
  dialog.toggleAttribute("data-profile-preview", isProfile);
  document.querySelector("#admin-details-title").textContent = title;
  document.querySelector("#admin-details-content").innerHTML = html;
  const saveButton = document.querySelector("#admin-details-save");
  saveButton.hidden = !saveOptions;
  saveButton.dataset.url = saveOptions?.url || "";
  saveButton.dataset.method = saveOptions?.method || "PUT";
  document.querySelector("#admin-details-form").append(document.querySelector("#admin-feedback"));
  setFeedback("");
  dialog.showModal();
  dialog.scrollTop = 0;
}

async function getCollectionItem(url) {
  const items = await apiRequest(url);
  return items;
}

document.addEventListener("click", async (event) => {
  const viewUser = event.target.closest("[data-view-user]");
  const editUser = event.target.closest("[data-edit-user]");
  const viewListing = event.target.closest("[data-view-listing]");
  const editListing = event.target.closest("[data-edit-listing]");
  const deleteUser = event.target.closest("[data-delete-user]");
  const deleteListing = event.target.closest("[data-delete-listing]");
  if (viewUser || editUser || viewListing || editListing) {
    try {
      if (viewUser || editUser) {
        const item = (await getCollectionItem("/api/admin/users")).find((entry) => entry.id === (viewUser || editUser).dataset[viewUser ? "viewUser" : "editUser"]);
        if (!item) throw new Error("Потребителят не е намерен.");
        if (viewUser) {
          showPreview(item, true);
        } else {
          await openDetails("Редактиране на потребител", `<div class="admin-edit-grid"><label>Име<input name="name" value="${escapeHtml(item.name)}"></label><label>Имейл<input name="email" type="email" value="${escapeHtml(item.email)}"></label><label>Телефон<input name="phone" value="${escapeHtml(item.phone)}"></label><label>Град<input name="city" value="${escapeHtml(item.city)}"></label></div>`, {url:`/api/admin/users/${encodeURIComponent(item.id)}`, method:"PUT"});
        }
      } else {
        const item = (await getCollectionItem("/api/admin/listings")).find((entry) => entry.id === (viewListing || editListing).dataset[viewListing ? "viewListing" : "editListing"]);
        if (!item) throw new Error("Обявата не е намерена.");
        if (viewListing) {
          showPreview(item, false);
        } else {
          await openDetails("Редактиране на обява", `<div class="admin-edit-grid"><label>Услуга<input name="service" value="${escapeHtml(item.service)}"></label><label>Заглавие<input name="title" value="${escapeHtml(item.title)}"></label><label>Град<input name="city" value="${escapeHtml(item.city)}"></label><label>Описание<textarea name="description">${escapeHtml(item.description)}</textarea></label></div>`, {url:`/api/admin/listings/${encodeURIComponent(item.id)}`, method:"PUT"});
        }
      }
    } catch (error) { setFeedback(error.message); }
    return;
  }
  if (!deleteUser && !deleteListing) return;
  if (!confirm(deleteUser ? "Изтрий този потребител и свързаните му данни?" : "Изтрий тази обява?")) return;
  try {
    if (deleteUser) await apiRequest(`/api/admin/users/${encodeURIComponent(deleteUser.dataset.deleteUser)}`, {method:"DELETE"});
    if (deleteListing) await apiRequest(`/api/admin/listings/${encodeURIComponent(deleteListing.dataset.deleteListing)}`, {method:"DELETE"});
    setFeedback("Промяната е запазена.");
    await refreshAll();
  } catch (error) { setFeedback(error.message); }
});

document.addEventListener("change", async (event) => {
  const select = event.target.closest("[data-project-status]");
  if (!select) return;
  const previous = select.querySelector("option[selected]") || select.options[0];
  select.disabled = true;
  try {
    await apiRequest(`/api/admin/projects/${encodeURIComponent(select.dataset.projectStatus)}/status`, {
      method:"PUT",
      body:JSON.stringify({status:select.value})
    });
    previous.defaultSelected = false;
    select.selectedOptions[0].defaultSelected = true;
    filterRows(select.closest(".admin-section"));
    setFeedback("Статусът е обновен.");
  } catch (error) {
    select.value = previous.value;
    setFeedback(error.message);
  } finally {
    select.disabled = false;
  }
});

async function confirmProfileClose(event) {
  const dialog = document.querySelector("#admin-details-dialog[data-profile-preview]");
  if (!dialog) return;
  event.preventDefault();
  if (await confirmExit(dialog.querySelector("h3").textContent)) dialog.close();
}

document.querySelector("#admin-details-dialog").addEventListener("cancel", confirmProfileClose);
document.querySelector("#admin-details-dialog").addEventListener("keydown", event => {
  const dialog = event.currentTarget;
  if (event.key !== "Escape" || !dialog.hasAttribute("data-profile-preview")) return;
  event.preventDefault();
  if (!event.repeat) dialog.querySelector(".admin-dialog-close").click();
});
document.querySelector("#admin-details-form").addEventListener("submit", async (event) => {
  const submitter = event.submitter;
  if (!submitter || submitter.value !== "save") return confirmProfileClose(event);
  event.preventDefault();
  const saveButton = document.querySelector("#admin-details-save");
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    await apiRequest(saveButton.dataset.url, {method:saveButton.dataset.method, body:JSON.stringify(values)});
    setFeedback("Промяната е запазена.");
    document.querySelector("#admin-details-dialog").close();
    await refreshAll();
  } catch (error) {
    setFeedback(error.message);
  }
});

document.querySelector("[data-admin-logout]").addEventListener("click", async () => {
  if (!await confirmExit()) return;
  try {
    const response = await StroiSession.request("/api/auth/logout", {method:"POST"});
    if (!response.ok) throw new Error();
  } catch {
    setFeedback("Изходът не беше завършен. Опитай отново.");
    return;
  }
  localStorage.removeItem("stroihub_user");
  sessionStorage.removeItem("stroihub_user");
  location.replace("login.html");
});

if (!signedIn || !user || user.role !== "admin") {
  location.replace("login.html");
} else {
  const displayName = user.name?.trim() || "Администратор";
  document.querySelector("[data-user-initials]").textContent = displayName.split(/\s+/).slice(0,2).map(word => word[0]).join("").toUpperCase();
  document.querySelector("[data-user-name]").textContent = displayName;
  document.querySelector(".header-user-copy small").hidden = displayName === "Администратор";
  refreshAll().catch((error) => setFeedback(error.message));
}
