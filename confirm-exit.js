function confirmExit(profileName = null) {
  if (document.querySelector("#exit-prompt")) return Promise.resolve(false);
  const preview = profileName !== null;
  const dialog = document.createElement("dialog");
  dialog.id = "exit-prompt";
  dialog.setAttribute("aria-labelledby", "exit-title");
  dialog.setAttribute("aria-describedby", "exit-message");
  dialog.innerHTML = `
    <div class="exit-art" aria-hidden="true">
      <svg viewBox="0 0 64 64">
        ${preview
          ? '<rect x="6" y="12" width="52" height="40" rx="6"/><path d="M37 27h13m-13 9h8"/><g stroke="#ffca42"><circle cx="22" cy="27" r="6"/><path d="M12 43c1-11 19-11 20 0"/></g>'
          : '<path d="M5 29 30 8l19 16M11 25v29h21M22 54V31h10"/><path class="exit-arrow" stroke="#ffca42" d="M32 41h26m-10-10 10 10-10 10"/>'}
      </svg>
    </div>
    <h2 id="exit-title">${preview ? "Да затвориш прегледа?" : "Да излезеш от профила?"}</h2>
    <p id="exit-message"></p>
    <div class="exit-actions">
      <button type="button" value="cancel" autofocus>${preview ? "Назад" : "Оставам"}</button>
      <button type="button" value="confirm">${preview ? "Затвори" : "Изход"}</button>
    </div>`;
  dialog.querySelector("p").textContent = preview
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
