function confirmExit(profileName = null) {
  return showAccountConfirmation(profileName, false);
}

function confirmAccountDeletion() {
  return showAccountConfirmation(null, true);
}

function showAccountConfirmation(profileName, deleting) {
  if (document.querySelector("#exit-prompt")) return Promise.resolve(false);
  const preview = profileName !== null;
  const dialog = document.createElement("dialog");
  dialog.id = "exit-prompt";
  if (deleting) dialog.classList.add("delete-prompt");
  dialog.setAttribute("aria-labelledby", "exit-title");
  dialog.setAttribute("aria-describedby", "exit-message");
  dialog.innerHTML = `
    <div class="exit-art" aria-hidden="true">
      <svg viewBox="0 0 64 64">
        ${deleting
          ? '<path d="M10 16h44M24 16v-6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6M15 16l3 36a5 5 0 0 0 5 5h18a5 5 0 0 0 5-5l3-36"/><path stroke="#ffca42" d="M32 27v12m0 7v1"/>'
          : preview
          ? '<rect x="6" y="12" width="52" height="40" rx="6"/><path d="M37 27h13m-13 9h8"/><g stroke="#ffca42"><circle cx="22" cy="27" r="6"/><path d="M12 43c1-11 19-11 20 0"/></g>'
          : '<path d="M5 29 30 8l19 16M11 25v29h21M22 54V31h10"/><path class="exit-arrow" stroke="#ffca42" d="M32 41h26m-10-10 10 10-10 10"/>'}
      </svg>
    </div>
    <h2 id="exit-title">${deleting ? "Да изтриеш профила си?" : preview ? "Да затвориш прегледа?" : "Да излезеш от профила?"}</h2>
    <p id="exit-message"></p>
    <div class="exit-actions">
      <button type="button" value="cancel" autofocus>${deleting ? "Отказ" : preview ? "Назад" : "Оставам"}</button>
      <button type="button" value="confirm">${deleting ? "Изтрий профила" : preview ? "Затвори" : "Изход"}</button>
    </div>`;
  dialog.querySelector("p").textContent = deleting
    ? "Ще изтрием профила ти и свързаните с него заявки, отзиви, обяви и портфолио. Това действие е необратимо."
    : preview
    ? `Ще затвориш профила на ${profileName} и ще се върнеш в панела.`
    : "За да отвориш профила си отново, ще трябва да влезеш в StroiHub.";
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    }, {once:true});
    dialog.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) dialog.close("cancel");
    });
    dialog.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (button) dialog.close(button.value);
      else if (event.target === dialog) {
        const {left,right,top,bottom} = dialog.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
          dialog.close("cancel");
      }
    });
    dialog.showModal();
  });
}
