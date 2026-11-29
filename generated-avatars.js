function getGeneratedProfessionalPhotoUrl(serviceCategory, identity = "") {
  const photosByCategory = {
    "Боядисване": ["images/generated-professionals/painter.jpg"],
    "ВиК услуги": ["images/generated-professionals/plumber.jpg"],
    "Дограма и остъкляване": [
      "images/generated-professionals/window-installer.jpg",
      "images/generated-professionals/window-installer-balcony.jpg",
      "images/generated-professionals/window-installer-drill.jpg"
    ],
    "Електро услуги": ["images/generated-professionals/construction-worker.jpg"],
    "Монтажи": [
      "images/generated-professionals/door-installer.jpg",
      "images/generated-professionals/window-installer-drill.jpg"
    ],
    "Почистване": [
      "images/generated-professionals/cleaning-man.jpg",
      "images/generated-professionals/cleaning-woman.jpg"
    ],
    "Ремонти": [
      "images/generated-professionals/tiler.jpg",
      "images/generated-professionals/drywall-installer.jpg",
      "images/generated-professionals/door-installer.jpg"
    ],
    "Строителство": [
      "images/generated-professionals/construction-worker.jpg",
      "images/generated-professionals/tiler.jpg",
      "images/generated-professionals/drywall-installer.jpg"
    ]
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
