(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  const plan = document.querySelector(".faq-plan");
  if (plan && plan.animate) {
    const details = plan.querySelector(".plan-details");
    const lines = plan.querySelectorAll(".plan-lines path");
    let armed = true;
    function drawHouse() {
      armed = false;
      plan.getAnimations({subtree:true}).forEach(animation => animation.cancel());
      lines.forEach((line, index) => line.animate([
        {strokeDashoffset:1,strokeWidth:4},
        {strokeDashoffset:0,strokeWidth:3,offset:.85},
        {strokeDashoffset:0,strokeWidth:2}
      ], {duration:1500, delay:index*650, easing:"ease-in-out", fill:"backwards"}));
      details.animate([
        {clipPath:"inset(76% 0 0 0)"},
        {clipPath:"inset(0% 0 0 0)"}
      ], {duration:3200, delay:450, fill:"backwards"});
    }
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) armed = true;
          if (armed && entry.intersectionRatio >= .65 && !reduced.matches) drawHouse();
        }
      }, {threshold:[0,.65], rootMargin:"-74px 0px 0px"});
      observer.observe(plan);
    }
  }

  // Measure the actual link widths so the underline also follows translated labels.
  for (const nav of document.querySelectorAll(".main-nav,.profile-tabs")) {
    let preview;
    function positionLine() {
      const active = preview || nav.querySelector('[aria-current="location"],[aria-pressed="true"],.active');
      if (!active || reduced.matches || !active.offsetWidth || getComputedStyle(nav).flexDirection !== "row") {
        nav.classList.remove("sliding-nav");
        return;
      }
      nav.classList.add("sliding-nav");
      nav.style.setProperty("--line-left", active.offsetLeft + "px");
      nav.style.setProperty("--line-width", active.offsetWidth + "px");
      nav.style.setProperty("--line-bottom", (nav.clientHeight - active.offsetTop - active.offsetHeight) + "px");
    }
    if (nav.matches(".main-nav")) {
      function resetPreview() {
        if (!preview) return;
        preview = null;
        positionLine();
      }
      for (const link of nav.children) {
        link.addEventListener("pointerenter", event => {
          if (event.pointerType !== "mouse" || reduced.matches) return;
          preview = link;
          positionLine();
        });
      }
      nav.addEventListener("pointerleave", resetPreview);
      nav.addEventListener("click", resetPreview);
      window.addEventListener("scroll", resetPreview, {passive:true});
    }
    new MutationObserver(positionLine).observe(nav, {
      subtree:true, attributes:true, attributeFilter:["aria-current","aria-pressed"]
    });
    const sizes = new ResizeObserver(positionLine);
    sizes.observe(nav);
    for (const link of nav.children) sizes.observe(link);
    reduced.addEventListener("change",positionLine);
    positionLine();
  }

  // Only animate the content area, leaving navigation and keyboard focus in place.
  for (const root of document.querySelectorAll("#workspace,.profile-work")) {
    const content = root.querySelector(".dashboard-main") || root;
    let view = root.dataset.view;
    let animation;
    new MutationObserver(() => {
      if (root.dataset.view === view) return;
      view = root.dataset.view;
      animation?.cancel();
      if (reduced.matches || document.hidden) return;
      animation = content.animate(
        [{opacity:.45,translate:"0 6px"},{opacity:1,translate:"0 0"}],
        {duration:220,easing:"ease-out"}
      );
    }).observe(root,{attributes:true,attributeFilter:["data-view"]});
  }
})();
