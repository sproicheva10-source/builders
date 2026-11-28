const serviceIcons = {
  "ВиК услуги": "plumbing_services.jpg",
  "Електро услуги": "electrical_services.jpg",
  "Боядисване": "painting.jpg",
  "Строителство": "construction.jpg",
  "Ремонти": "repairs.jpg",
  "Монтажи": "montage.jpg",
  "Дограма и остъкляване": "glazing.jpg",
  "Почистване": "cleaning.jpg"
};

function getServiceIconMarkup(service) {
  const icon = serviceIcons[service] || serviceIcons["Строителство"];
  return `<img src="images/services/${icon}" alt="" aria-hidden="true">`;
}

document.querySelectorAll("[data-service-icon]").forEach((icon) => {
  icon.innerHTML = getServiceIconMarkup(icon.dataset.serviceIcon);
});
