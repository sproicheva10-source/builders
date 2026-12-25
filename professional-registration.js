const registrationForm = document.querySelector(".professional-registration-form");
const categoryContainer = document.querySelector("#registration-categories");
const serviceContainer = document.querySelector("#registration-services");
const categoryError = document.querySelector("#category-error");
const serviceError = document.querySelector("#service-error");
const imageError = document.querySelector("#image-error");
const registrationPanels = [...document.querySelectorAll("[data-step-panel]")];
const stepIndicators = [...document.querySelectorAll("[data-step-indicator]")];
const backButton = document.querySelector("[data-registration-back]");
const nextButton = document.querySelector("[data-registration-next]");
const submitButton = document.querySelector("[data-registration-submit]");
const addCategoryToggle = document.querySelector("#add-category-toggle");
const categoryProposalFields = document.querySelector("#registration-category-proposal");
if (addCategoryToggle && categoryProposalFields) {
  addCategoryToggle.addEventListener("click", () => {
    const opening = categoryProposalFields.hidden;
    categoryProposalFields.hidden = !opening;
    addCategoryToggle.setAttribute("aria-expanded", String(opening));
    if (opening) categoryProposalFields.querySelector("input")?.focus();
  });
}
const saveCategoryProposal = document.querySelector("#save-category-proposal");
if (saveCategoryProposal) {
  saveCategoryProposal.addEventListener("click", () => {
    const categoryInput = registrationForm.elements.proposedCategory;
    const serviceInput = registrationForm.elements.proposedSubcategory;
    const category = categoryInput.value.trim();
    const service = serviceInput.value.trim();
    if (!category || !service) {
      categoryError.textContent = "Въведи име на категория и поне една услуга.";
      (!category ? categoryInput : serviceInput).focus();
      return;
    }
    const existing = [...categoryContainer.querySelectorAll('input[name="categories"]')]
      .some(input => input.value.toLocaleLowerCase("bg") === category.toLocaleLowerCase("bg"));
    if (!existing) {
      const label = document.createElement("label");
      label.className = "category-option pending-category";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.name = "categories";
      checkbox.value = category;
      checkbox.checked = true;
      const primary = document.createElement("input");
      primary.type = "radio";
      primary.name = "primaryCategory";
      primary.value = category;
      primary.checked = !categoryContainer.querySelector('input[name="primaryCategory"]:checked');
      primary.setAttribute("aria-label", `Задай ${category} като основна категория`);
      checkbox.addEventListener("change", () => renderServices());
      primary.addEventListener("change", () => {
        if (primary.checked && !checkbox.checked) {
          checkbox.checked = true;
          renderServices();
        }
      });
      const text = document.createElement("span");
      text.textContent = `${category} · Очаква одобрение`;
      const primaryLabel = document.createElement("span");
      primaryLabel.className = "primary-category-label";
      primaryLabel.append(primary, document.createTextNode(" Основна"));
      label.append(checkbox, text, primaryLabel);
      categoryContainer.insertBefore(label, addCategoryToggle);
    } else {
      const checkbox = [...categoryContainer.querySelectorAll('input[name="categories"]')]
        .find(input => input.value.toLocaleLowerCase("bg") === category.toLocaleLowerCase("bg"));
      if (checkbox) checkbox.checked = true;
    }
    const names = proposedSubcategories.get(category) || [];
    if (!names.some(name => name.toLocaleLowerCase("bg") === service.toLocaleLowerCase("bg")))
      proposedSubcategories.set(category, [...names, service]);
    categoryError.textContent = "";
    categoryProposalFields.hidden = true;
    addCategoryToggle.setAttribute("aria-expanded","false");
    renderServices();
  });
}
if (new URLSearchParams(location.search).get("role") === "company") {
  registrationForm.dataset.role = "company";
  registrationForm.querySelector('[name="workPreference"]').closest("fieldset").remove();
  registrationForm.elements.profileDescription.placeholder = "Представи дейността, опита и завършените проекти на фирмата.";
  document.title = document.querySelector("h1").textContent = "Регистрация на фирма";
  document.querySelector("h1 + p").textContent = "Представи фирмата си пред клиенти, които търсят изпълнител.";
  stepIndicators[0].lastChild.textContent = " Фирмени данни";
  document.querySelector("#personal-heading").textContent = "Фирмени данни";
  registrationForm.elements.lastName.closest("label").remove();
  registrationForm.elements.firstName.closest("label").replaceWith(document.querySelector("#company-fields").content.cloneNode(true));
  registrationForm.elements.profileDescription.previousElementSibling.firstChild.textContent = "Кратко представяне на фирмата ";
  registrationForm.elements.profilePhoto.parentElement.firstChild.textContent = "Лого на фирмата";
  registrationForm.querySelector(".registration-consents").insertAdjacentHTML("afterbegin",
    '<label class="checkbox-row"><input required type="checkbox" name="representsCompany" /><span>Имам право да представлявам фирмата в StroiHub. <span class="required-mark">*</span></span></label>');
}

const serviceGroups = {
  "Строителство":["Зидария","Бетонови работи","Монтаж на основи"],
  "Къртене и извозване":["Къртене на стени","Къртене на баня","Извозване на отпадъци"],
  "Покриви":["Ремонт на покриви","Улуци и водосточни системи","Хидроизолация на покрив"],
  "ВиК услуги":["Смяна на тръби","Монтаж на санитария","Отпушване на канали"],
  "Електроуслуги":["Ремонт на електроинсталации","Монтаж на осветление","Монтаж на контакти"],
  "Отопление и климатизация":["Монтаж на климатици","Монтаж на радиатори","Ремонт на отопление"],
  "Гипсокартон":["Монтаж на гипсокартонени стени","Монтаж на тавани","Шумоизолационни конструкции"],
  "Шпакловка и боядисване":["Боядисване на стени","Шпакловка","Грундиране и подготовка"],
  "Плочки и настилки":["Лепене на плочки","Монтаж на ламинат","Монтаж на паркет"],
  "Изолации":["Топлоизолация","Хидроизолация","Термоизолация на фасади"],
  "Дограма и врати":["Монтаж на PVC дограма","Монтаж на входни врати","Монтаж на комарници"],
  "Мебели и монтаж":["Сглобяване на мебели","Монтаж на кухни","Монтаж на вградени елементи"],
  "Почистване":["Почистване след ремонт","Основно почистване","Почистване на прозорци"],
  "Двор и градина":["Озеленяване","Косене и подрязване","Поддържане на двор"],
  "Сигурност и видеонаблюдение":["Монтаж на камери","Монтаж на СОТ","Контрол на достъпа"],
  "Металообработване и заваряване":["Заваряване","Монтаж на огради","Метални конструкции"],
  "Ремонт на уреди":["Ремонт на перални","Ремонт на хладилници","Ремонт на фурни"],
  "Външни конструкции":["Монтаж на навеси","Изграждане на тераси","Монтаж на огради"],
  "Изкопни работи":["Изкопни канали","Изкопи за основи","Нивелиране на терен"],
  "Дезинфекция":["Дезинфекция на помещения","Дезинсекция","Дезинфекция след ремонт"]
};
let currentStep = 0;
const proposedSubcategories = new Map();

function setStep(step) {
  currentStep = step;
  registrationPanels.forEach((panel, index) => {
    panel.hidden = index !== step;
  });
  stepIndicators.forEach((indicator, index) => {
    indicator.classList.toggle("active", index === step);
    indicator.classList.toggle("complete", index < step);
    if (index === step) indicator.setAttribute("aria-current", "step");
    else indicator.removeAttribute("aria-current");
  });
  backButton.hidden = step === 0;
  nextButton.hidden = step === registrationPanels.length - 1;
  submitButton.hidden = step !== registrationPanels.length - 1;
  const status = registrationForm.querySelector(".auth-page-status");
  status.textContent = "";
  status.classList.remove("error");
  registrationPanels[step].querySelector("input,select,textarea,button")?.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
}

function selectedCategories() {
  return [...categoryContainer.querySelectorAll('input[name="categories"]:checked')].map((input) => input.value);
}

function renderServices() {
  const categories = selectedCategories();
  const selectedServices = new Set([...serviceContainer.querySelectorAll('input[name="services"]:checked')].map((input) => input.value));
  const currentPrimary = categoryContainer.querySelector('input[name="primaryCategory"]:checked')?.value;
  serviceContainer.replaceChildren();
  categories.forEach((category) => {
    const group = document.createElement("fieldset");
    group.className = "registration-choice-group service-category";
    const legend = document.createElement("legend");
    legend.textContent = category;
    group.append(legend);
    (serviceGroups[category] || []).forEach((service) => {
      const label = document.createElement("label");
      label.className = "choice-option";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.name = "services";
      checkbox.value = service;
      checkbox.checked = selectedServices.has(service);
      label.append(checkbox, document.createTextNode(` ${service}`));
      group.append(label);
    });
    (proposedSubcategories.get(category) || []).forEach((service) => {
      const label = document.createElement("label");
      label.className = "choice-option";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.name = "services";
      checkbox.value = service;
      checkbox.checked = true;
      label.append(checkbox, document.createTextNode(` ${service} · Очаква одобрение`));
      group.append(label);
    });
    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "add-subcategory-button";
    addButton.innerHTML = '<span aria-hidden="true">+</span> Добави';
    const proposal = document.createElement("div");
    proposal.className = "subcategory-proposal";
    proposal.hidden = true;
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 100;
    input.placeholder = "Нова подкатегория";
    input.setAttribute("aria-label", `Нова подкатегория за ${category}`);
    const save = document.createElement("button");
    save.type = "button";
    save.textContent = "Запази";
    addButton.addEventListener("click", () => {
      proposal.hidden = !proposal.hidden;
      addButton.setAttribute("aria-expanded", String(!proposal.hidden));
      if (!proposal.hidden) input.focus();
    });
    save.addEventListener("click", () => {
      const name = input.value.trim();
      if (!name) {
        input.focus();
        return;
      }
      const existing = proposedSubcategories.get(category) || [];
      if (!existing.some((item) => item.toLocaleLowerCase("bg") === name.toLocaleLowerCase("bg"))) {
        proposedSubcategories.set(category, [...existing, name]);
      }
      input.value = "";
      proposal.hidden = true;
      addButton.setAttribute("aria-expanded","false");
      renderServices();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        save.click();
      }
    });
    proposal.append(input, save);
    group.append(addButton, proposal);
    serviceContainer.append(group);
  });
  if (currentPrimary && categories.includes(currentPrimary)) return;
  const firstCategory = categories[0];
  if (firstCategory) {
    categoryContainer.querySelectorAll('input[name="primaryCategory"]').forEach((input) => {
      input.checked = input.value === firstCategory;
    });
  }
}

function renderCategoryOption(category) {
  if ([...categoryContainer.querySelectorAll('input[name="categories"]')].some(input => input.value === category)) return;
  const label = document.createElement("label");
  label.className = "category-option";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.name = "categories";
  checkbox.value = category;
  const primary = document.createElement("input");
  primary.type = "radio";
  primary.name = "primaryCategory";
  primary.value = category;
  primary.setAttribute("aria-label", `Задай ${category} като основна категория`);
  primary.addEventListener("change", () => {
    if (primary.checked && !checkbox.checked) {
      checkbox.checked = true;
      renderServices();
    }
  });
  checkbox.addEventListener("change", () => {
    if (checkbox.checked && !categoryContainer.querySelector('input[name="primaryCategory"]:checked')) {
      primary.checked = true;
    } else if (!checkbox.checked && primary.checked) {
      primary.checked = false;
    }
    renderServices();
  });
  const checkboxText = document.createElement("span");
  checkboxText.textContent = category;
  const primaryLabel = document.createElement("span");
  primaryLabel.className = "primary-category-label";
  primaryLabel.append(primary, document.createTextNode(" Основна"));
  label.append(checkbox, checkboxText, primaryLabel);
  categoryContainer.append(label);
}

function moveAddCategoryButtonToEnd() {
  const addButton = categoryContainer.querySelector("#add-category-toggle");
  if (addButton) categoryContainer.append(addButton);
}

Object.keys(serviceGroups).forEach(renderCategoryOption);
fetch("/api/service-categories")
  .then(response => response.ok ? response.json() : [])
  .then(categories => {
    categories.forEach((category) => {
      serviceGroups[category.name] = category.subcategories;
      renderCategoryOption(category.name);
    });
    moveAddCategoryButtonToEnd();
  })
  .catch(() => {});
moveAddCategoryButtonToEnd();

function validateStep(step) {
  const panel = registrationPanels[step];
  let valid = true;
  validateRegistrationFields(registrationForm);
  if (step === 0 &&
      registrationForm.elements.password.value !== registrationForm.elements.confirmPassword.value) {
    const status = registrationForm.querySelector(".auth-page-status");
    status.textContent = "Паролите не съвпадат.";
    status.classList.add("error");
    registrationForm.elements.confirmPassword.focus();
    return false;
  }
  if (step === 1) {
    const categories = selectedCategories();
    const services = registrationForm.querySelectorAll('input[name="services"]:checked');
    const proposedCategory = registrationForm.elements.proposedCategory.value.trim();
    const proposedSubcategory = registrationForm.elements.proposedSubcategory.value.trim();
    const proposedSubcategoryCount = [...proposedSubcategories.values()].reduce((count, names) => count + names.length, 0);
    categoryError.textContent = categories.length || proposedCategory ? "" : "Избери поне една категория или предложи нова.";
    serviceError.textContent = services.length || proposedSubcategoryCount || proposedSubcategory ? "" : "Избери поне една конкретна услуга или предложи нова подкатегория.";
    const proposalServicesValid = !proposedCategory || !!proposedSubcategory;
    valid = (categories.length > 0 || proposedCategory) &&
      (!!categoryContainer.querySelector('input[name="primaryCategory"]:checked') || !!proposedCategory) &&
      proposalServicesValid &&
      (services.length > 0 || proposedSubcategoryCount > 0 || proposedSubcategory);
  }
  if (step === 2) {
    const profilePhoto = registrationForm.elements.profilePhoto.files[0];
    const invalidProfilePhoto = profilePhoto &&
      (!["image/jpeg","image/png","image/webp"].includes(profilePhoto.type) || profilePhoto.size > 2 * 1024 * 1024);
    imageError.textContent = invalidProfilePhoto
      ? "Профилната снимка трябва да е JPG, PNG или WebP и да е до 2 MB."
      : "";
    valid = !invalidProfilePhoto;
  }
  const invalid = [...panel.querySelectorAll("input,select,textarea")].find((control) =>
    control.willValidate && !control.checkValidity());
  if (invalid) {
    invalid.reportValidity();
    valid = false;
  }
  return valid;
}

nextButton.addEventListener("click", () => {
  if (validateStep(currentStep)) setStep(currentStep + 1);
});
backButton.addEventListener("click", () => setStep(currentStep - 1));
stepIndicators.forEach((indicator) => {
  indicator.addEventListener("click", () => {
    const targetStep = Number(indicator.dataset.stepIndicator);
    if (targetStep < currentStep) setStep(targetStep);
  });
});
registrationForm.addEventListener("submit", (event) => {
  const proposedCategory = registrationForm.elements.proposedCategory.value.trim();
  const proposedSubcategory = registrationForm.elements.proposedSubcategory.value.trim();
  if (proposedCategory && !selectedCategories().includes(proposedCategory)) {
    const category = document.createElement("input");
    category.type = "hidden";
    category.name = "categories";
    category.value = proposedCategory;
    registrationForm.append(category);
    const primary = document.createElement("input");
    primary.type = "hidden";
    primary.name = "primaryCategory";
    primary.value = proposedCategory;
    registrationForm.append(primary);
  }
  if (proposedSubcategory) {
    const service = document.createElement("input");
    service.type = "hidden";
    service.name = "services";
    service.value = proposedSubcategory;
    registrationForm.append(service);
  }
  [...proposedSubcategories.entries()].forEach(([category, names]) => {
    names.forEach((name) => {
      const parent = document.createElement("input");
      parent.type = "hidden";
      parent.name = "proposedSubcategoryCategory";
      parent.value = category;
      registrationForm.append(parent);
      const service = document.createElement("input");
      service.type = "hidden";
      service.name = "proposedSubcategory";
      service.value = name;
      registrationForm.append(service);
    });
  });
  if (currentStep !== registrationPanels.length - 1) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (validateStep(currentStep)) setStep(currentStep + 1);
    return;
  }
  if (!validateStep(currentStep)) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

setStep(0);
