function getGeneratedProfessionalPhotoUrl(serviceCategory, identity = "") {
  const photo = fileName => `images/profiles/${encodeURIComponent(fileName)}`;
  const photosByCategory = {
    "Боядисване": ["Иван Петров.png", "Димитър Колев.png", "Милен Стоянов.png"].map(photo),
    "ВиК услуги": ["Георги Димитров.png", "Стефан Василев.png", "Васил Николов.jpg"].map(photo),
    "Дограма и остъкляване": [
      "Мартин Георгиев.jpg",
      "Стоян Христов.jpg",
      "Владимир Радев.jpg"
    ].map(photo),
    "Електро услуги": ["Николай Иванов.png", "Росен Маринов.jpg", "Калин Петров.png"].map(photo),
    "Монтажи": [
      "Александър Николов.png",
      "Йордан Георгиев.jpg",
      "Борислав Иванов.png"
    ].map(photo),
    "Почистване": [
      "Христо Михайлов.jpg",
      "Елена Иванова.jpg",
      "Мария Георгиева.jpg"
    ].map(photo),
    "Ремонти": [
      "Даниел Петров.jpg",
      "Тодор Димитров.jpg",
      "Красимир Ангелов.jpg"
    ].map(photo),
    "Строителство": [
      "Петър Стоянов.jpg",
      "Георги Тодоров.png",
      "Атанас Великов.jpg"
    ].map(photo)
  };
  const photos = Object.prototype.hasOwnProperty.call(photosByCategory, serviceCategory)
    ? photosByCategory[serviceCategory]
    : photosByCategory["Строителство"];
  const identityKey = String(identity);
  let hash = 2166136261;
  for (let index = 0; index < identityKey.length; index += 1) {
    hash ^= identityKey.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return photos[(hash >>> 0) % photos.length];
}

// Keep the same portrait for each fictional reviewer across pages and sort orders.
const demoReviewerNames = [
  "Галина Маринова", "Христина Колева", "Нина Костова", "Росица Михайлова", "Теодора Иванова", "Снежана Тодорова",
  "Дарина Йорданова", "Ирина Вълчева", "Ваня Димитрова", "Калина Ангелова", "Мира Василева", "Силвия Димова",
  "Десислава Николова", "Марина Атанасова", "Елена Петрова", "Ралица Тодорова", "Надя Павлова", "Анна Христова",
  "Кирил Симеонов", "Веселин Стоянов", "Емил Христов", "Асен Петков", "Иван Недев", "Любо Георгиев",
  "Румен Николов", "Димо Русев", "Борис Колев", "Виктор Илиев", "Андрей Петров", "Петър Илиев",
  "Мартин Георгиев", "Никола Маринов", "Явор Попов", "Пламен Стоянов"
];

function getReviewerPhotoUrl(review) {
  if (review.authorPhoto || !review.isDemo) return review.authorPhoto;
  const index = demoReviewerNames.indexOf(review.author);
  return index < 0 ? "" : `images/reviewers/${index}.jpg`;
}
