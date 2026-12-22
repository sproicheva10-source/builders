// Count completed requests, not unique reviewers or qualifications.
function addWorkConfirmation(container, reviews, openReviews) {
  const real = (reviews || []).filter(r => !r.isDemo);
  const demo = !real.length;
  const count = demo ? (reviews || []).filter(r => r.isDemo && r.demoWorkConfirmed).length
    : real.filter(r => r.workConfirmed).length;
  if (!count) return;
  const badge = document.createElement(openReviews ? "a" : "span");
  badge.className = "confirmed-work";
  badge.textContent = count === 1 ? "1 потвърдена услуга" : count + " потвърдени услуги";
  badge.title = demo ? "Пример за потвърдена услуга в примерен профил." : "Клиентът по всяка от тези заявки е потвърдил изпълнението в отзива си.";
  if (openReviews) {
    badge.href = "#profile-reviews";
    badge.addEventListener("click", openReviews);
  }
  container.append(badge);
}
