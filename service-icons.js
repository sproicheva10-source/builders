const serviceIcons = {
  "ВиК услуги": '<path d="M4 7h10a3 3 0 0 1 3 3v1"/><path d="M7 7V4h5v3M17 11v2a3 3 0 0 1-3 3h-2"/><path d="M10 16v2a3 3 0 0 0 6 0v-2"/><path d="M17 19v.01"/>',
  "Електро услуги": '<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>',
  "Боядисване": '<path d="M4 4h15v6H4zM7 10v3a3 3 0 0 0 3 3h1"/><path d="M11 16v5M9 21h4"/>',
  "Строителство": '<path d="M3 20h18M5 20V10l7-6 7 6v10M9 20v-6h6v6"/><path d="M4 10h16"/>',
  "Ремонти": '<path d="m14.5 6.5 3-3a4 4 0 0 1-5.3 5.3L6 15a2.1 2.1 0 0 0 3 3l6.2-6.2a4 4 0 0 1 5.3-5.3l-3 3"/><path d="m4 20 3-3"/>',
  "Монтажи": '<path d="M4 21V5h10v16M14 9h6v12M7 8h4M7 12h4M7 16h4M17 13h.01M17 17h.01"/><path d="m17 3 4 4M19 2l-3 3"/>',
  "Дограма и остъкляване": '<path d="M3 3h18v18H3zM12 3v18M3 12h18"/><path d="M6 6h3M15 6h3M6 15h3M15 15h3"/>',
  "Почистване": '<path d="m5 4 14 14M8 3l-3 3M21 16l-3 3M4 14l6 6M14 4l6 6"/><path d="m17 3 1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z"/>'
};

function getServiceIconMarkup(service) {
  const icon = serviceIcons[service] || serviceIcons["Строителство"];
  return `<svg class="service-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icon}</svg>`;
}

document.querySelectorAll("[data-service-icon]").forEach((icon) => {
  icon.innerHTML = getServiceIconMarkup(icon.dataset.serviceIcon);
});
