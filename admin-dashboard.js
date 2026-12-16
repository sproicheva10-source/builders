const token = localStorage.getItem("stroihub_token") || sessionStorage.getItem("stroihub_token");
const storedUser = localStorage.getItem("stroihub_user") || sessionStorage.getItem("stroihub_user");
let user = null;
try { user = storedUser ? JSON.parse(storedUser) : null; } catch { user = null; }

function getHeaders() {
  return {"Authorization":`Bearer ${token}`,"Content-Type":"application/json"};
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {...options, headers: getHeaders()});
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
  ["client","professional","admin"].forEach((role) => {
    const row = document.querySelector(`[data-role-row="${role}"]`);
    if (!row) return;
    const count = roleCounts[role] || 0;
    row.querySelector("strong").textContent = count + " · " + Math.round(100 * count / Math.max(users.length, 1)) + "%";
    row.querySelector("i").style.width = `${count / Math.max(users.length, 1) * 100}%`;
  });

  document.querySelector("#admin-recent-users").innerHTML = users.slice(0, 5).map((item) => {
    const initials = escapeHtml((item.name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase());
    return `<div class="admin-recent-user"><span class="admin-recent-avatar">${initials}</span><div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.email)}</small></div><span class="admin-role ${escapeHtml(item.role)}">${escapeHtml(item.role === "professional" ? "Специалист" : item.role === "company" ? "Фирма" : item.role === "client" ? "Клиент" : "Админ")}</span></div>`;
  }).join("") || '<div class="empty-copy">Няма потребители.</div>';

  document.querySelector("#admin-users").innerHTML = users.map((item) => `
    <tr>
      <td>${escapeHtml(item.name)}</td>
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

async function loadProjects() {
  const projects = await apiRequest("/api/admin/projects");
  document.querySelector("#admin-projects").innerHTML = projects.map((item) => `
    <tr>
      <td>${escapeHtml(item.client)}</td>
      <td>${escapeHtml(item.service)}</td>
      <td>${escapeHtml(item.city)}</td>
      <td>
        <select class="admin-status" data-project-status="${escapeHtml(item.id)}">
          ${["Изпратено","Прието","Отказано","В процес на обсъждане","Приключено",...(item.status === "Предложение от майстора" ? ["Предложение от майстора"] : [])].map((status) => `<option${status === "Предложение от майстора" ? " disabled" : ""}${status === item.status ? " selected" : ""}>${status}</option>`).join("")}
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

async function refreshAll() {
  await Promise.all([loadSummary(), loadUsers(), loadListings(), loadProjects()]);
  document.querySelectorAll(".admin-section").forEach(filterRows);
}

document.querySelectorAll("[data-admin-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("[data-admin-tab]").forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");
    document.querySelector("[aria-current]")?.removeAttribute("aria-current");
    tab.setAttribute("aria-current","page");
    document.querySelector("#overview").hidden = tab.dataset.adminTab !== "overview";
    document.querySelector("#admin-feedback").textContent = "";
    window.scrollTo(0,0);
    document.querySelectorAll("[data-admin-section]").forEach((section) => {
      section.hidden = section.dataset.adminSection !== tab.dataset.adminTab;
    });
  });
});

document.querySelector("[data-open-users]")?.addEventListener("click", () => {
  document.querySelector('[data-admin-tab="users"]')?.click();
});

document.querySelector("#admin-details-dialog").addEventListener("close", () => document.querySelector("main").prepend(document.querySelector("#admin-feedback")));

async function openDetails(title, html, saveOptions = null) {
  const dialog = document.querySelector("#admin-details-dialog");
  document.querySelector("#admin-details-title").textContent = title;
  document.querySelector("#admin-details-content").innerHTML = html;
  const saveButton = document.querySelector("#admin-details-save");
  saveButton.hidden = !saveOptions;
  saveButton.dataset.url = saveOptions?.url || "";
  saveButton.dataset.method = saveOptions?.method || "PUT";
  document.querySelector("#admin-details-form").append(document.querySelector("#admin-feedback"));
  setFeedback("");
  dialog.showModal();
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
          await openDetails("Потребител", `<dl class="admin-details-grid"><dt>Име</dt><dd>${escapeHtml(item.name)}</dd><dt>Имейл</dt><dd>${escapeHtml(item.email)}</dd><dt>Роля</dt><dd>${escapeHtml(item.role)}</dd><dt>Телефон</dt><dd>${escapeHtml(item.phone)}</dd><dt>Град</dt><dd>${escapeHtml(item.city)}</dd></dl>`);
        } else {
          await openDetails("Редактиране на потребител", `<div class="admin-edit-grid"><label>Име<input name="name" value="${escapeHtml(item.name)}"></label><label>Имейл<input name="email" type="email" value="${escapeHtml(item.email)}"></label><label>Телефон<input name="phone" value="${escapeHtml(item.phone)}"></label><label>Град<input name="city" value="${escapeHtml(item.city)}"></label></div>`, {url:`/api/admin/users/${encodeURIComponent(item.id)}`, method:"PUT"});
        }
      } else {
        const item = (await getCollectionItem("/api/admin/listings")).find((entry) => entry.id === (viewListing || editListing).dataset[viewListing ? "viewListing" : "editListing"]);
        if (!item) throw new Error("Обявата не е намерена.");
        if (viewListing) {
          await openDetails("Обява", `<dl class="admin-details-grid"><dt>Услуга</dt><dd>${escapeHtml(item.service)}</dd><dt>Заглавие</dt><dd>${escapeHtml(item.title)}</dd><dt>Специалист</dt><dd>${escapeHtml(item.owner)}</dd><dt>Град</dt><dd>${escapeHtml(item.city)}</dd><dt>Описание</dt><dd>${escapeHtml(item.description)}</dd></dl>`);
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
  try {
    await apiRequest(`/api/admin/projects/${encodeURIComponent(select.dataset.projectStatus)}/status`, {
      method:"PUT",
      body:JSON.stringify({status:select.value})
    });
    filterRows(select.closest(".admin-section"));
    setFeedback("Статусът е обновен.");
  } catch (error) { setFeedback(error.message); }
});

document.querySelector("#admin-details-form").addEventListener("submit", async (event) => {
  const submitter = event.submitter;
  if (!submitter || submitter.value !== "save") return;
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

document.querySelector("[data-admin-logout]").addEventListener("click", () => {
  fetch("/api/auth/logout", {method:"POST", headers:getHeaders(), keepalive:true}).catch(() => {});
  localStorage.removeItem("stroihub_token");
  localStorage.removeItem("stroihub_user");
  sessionStorage.removeItem("stroihub_token");
  sessionStorage.removeItem("stroihub_user");
  location.replace("login.html");
});

if (!token || !user || user.role !== "admin") {
  location.replace("login.html");
} else {
  document.querySelector("[data-user-name]").textContent = user.name || "Администратор";
  refreshAll().catch((error) => setFeedback(error.message));
}
