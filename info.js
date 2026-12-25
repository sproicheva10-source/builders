const links = [...document.querySelectorAll(".info-nav a")];
const sections = [...document.querySelectorAll(".info-section")];
links.forEach((link) => link.addEventListener("click", () => {
  links.forEach((item) => item.classList.remove("active"));
  link.classList.add("active");
}));
const observer = new IntersectionObserver((entries) => {
  const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
  if (!visible) return;
  links.forEach((link) => link.classList.toggle("active", link.hash === "#" + visible.target.id));
}, {rootMargin:"-20% 0px -65%",threshold:[0, .2, .5]});
sections.forEach((section) => observer.observe(section));
