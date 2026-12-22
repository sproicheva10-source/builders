export function showCompany(panel, motion) {
  const repeat = (count, draw) => Array.from({length:count}, (_, i) => draw(i)).join("");
  panel.dataset.role = "company";
  panel.innerHTML = `
    <svg viewBox="0 0 800 720" role="img" aria-labelledby="company-title" xmlns="http://www.w3.org/2000/svg">
      <title id="company-title"></title>
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stop-color="#2172a3"/><stop offset="1" stop-color="#b1e6f4"/>
        </linearGradient>
        <linearGradient id="glass" x2=".8" y2="1">
          <stop stop-color="#146393"/><stop offset="1" stop-color="#49b4c6"/>
        </linearGradient>
        <clipPath id="city"><circle cx="400" cy="369" r="308"/></clipPath>
        <g id="tree"><rect x="-5" y="-62" width="10" height="62" fill="#184765"/>
          <path fill="#11888b" d="M0-123C-27-123-55-26 0-26S27-123 0-123"/>
          <path fill="#47c1ae" d="M0-123C-27-123-55-26 0-26Z"/>
        </g>
      </defs>
      <circle cx="400" cy="369" r="322" stroke="#8bd3ed" stroke-dasharray="2 8" stroke-width="2" opacity=".6" fill="none"/>
      <g clip-path="url(#city)">
        <circle cx="400" cy="369" r="308" fill="url(#sky)"/>
        <circle cx="604" cy="226" r="47" fill="#ffdf81"/>
        <g class="clouds" fill="#e1f7ff" opacity=".75">
          <path d="M68 291q5-23 36-22a38 38 0 0 1 74 1q26-1 35 21Z"/>
          <path d="M557 265q6-19 35-19a32 32 0 0 1 62 0q28-2 34 19Z"/>
        </g>
        ${[162,211,136,250,176,223,150,197,245,166].map((h,i)=>`
          <g transform="translate(${62+i*71} ${590-h})" fill="#387da5" opacity=".46">
            <rect width="68" height="${h}"/>
            ${repeat(5,j=>`<path stroke="#bce0ed" stroke-width="6" stroke-dasharray="9 9" d="M12 ${21+j*21}h48"/>`)}
          </g>`).join("")}
        <path fill="#4a8aaa" d="M0 586h800v100H0z"/>
        <ellipse cx="413" cy="601" rx="270" ry="15" fill="#235977"/>
      </g>
      <!-- Tower, counterweight and trussed jib -->
      <g stroke-linejoin="round">
        <path d="M179 587V131h47v456Z" stroke="#e38b19" stroke-width="10" fill="none"/>
        <path d="M177 589V132h41v457M177 532h42" stroke="#ffd053" stroke-width="9" fill="none"/>
        ${repeat(10,i=>`<path d="M177 ${135+i*45}l41 45h-41l41-45" stroke="#ffbf29" stroke-width="5" fill="none"/>`)}
        <path d="M89 116 198 47 392 116M198 47l376 69" stroke="#a9d8e6" stroke-width="4" fill="none"/>
        <path d="M177 114 198 42 220 114Z" fill="none" stroke="#ffca42" stroke-width="9"/>
        <circle cx="198" cy="40" r="7" fill="#ff8058"/>
        <path d="M72 115h580v29H72Z" fill="none" stroke="#ffcf4c" stroke-width="8"/>
        ${repeat(16,i=>`<path d="M${73+i*36} 142l18-26 18 26" stroke="#ef9e1b" stroke-width="5" fill="none"/>`)}
        <rect x="68" y="146" width="70" height="45" rx="4" fill="#22506d"/>
        <path d="M77 155h51m-51 12h51m-51 12h51" stroke="#648da7" stroke-width="5"/>
        <path d="M207 145h46l15 38v28h-61Z" fill="#ffbd26"/>
        <path d="M216 154h31l11 30h-42Z" fill="#164369"/>
        <path d="M221 158h20l-20 21Z" fill="#6fc5dc"/>
        <rect x="151" y="570" width="98" height="27" rx="5" fill="#244368"/>
      </g>
      <!-- Glass offices and recessed lobby -->
      <rect x="287" y="345" width="356" height="243" fill="#f3f6eb"/>
      <rect x="545" y="345" width="98" height="243" fill="#9dc7d4"/>
      ${repeat(3,row=>`<g transform="translate(0 ${364+row*57})">
        ${repeat(5,col=>`<rect class="pane" x="${302+col*47}" width="40" height="43" rx="2" fill="url(#glass)"/>`)}
        <path fill="#d3f8ff" opacity=".27" d="M302 0h40l-40 43Zm94 0h40l-40 43Z"/>
        <path fill="#194b70" d="M556 0h32v43h-32zm41 0h32v43h-32z"/>
      </g>`)}
      <rect x="277" y="338" width="375" height="16" rx="3" fill="#fffdf3"/>
      <path d="M545 338h107v16H545z" fill="#759eb8"/>
      <path fill="#164369" d="M301 537h228v52H301zm255 0h73v52h-73z"/>
      <rect x="364" y="524" width="102" height="65" fill="#6bbfd1"/>
      <path d="M415 527v60m-40-60v60m80-60v60" stroke="#204e6b" stroke-width="5"/>
      <rect x="344" y="518" width="142" height="14" rx="3" fill="#ffbf28"/>
      <path d="M271 590h390" stroke="#d4e5e9" stroke-width="14" stroke-linecap="round"/>
      <use href="#tree" x="262" y="597"/><use href="#tree" x="652" y="598"/>
      <use href="#tree" transform="translate(697 599) scale(.66)"/>
      <g class="trolley">
        <rect x="440" y="132" width="50" height="19" rx="4" fill="#102f4c"/>
        <path class="cables" d="M458 149v39m14-39v39" stroke="#143650" stroke-width="4"/>
        <g class="load">
          <path d="M326 255 465 190 604 255" stroke="#163c59" stroke-width="5" fill="none"/>
          <rect x="451" y="177" width="28" height="23" rx="6" fill="#ffbe24"/>
          <circle cx="465" cy="188" r="6" fill="#143752"/>
          <rect x="277" y="254" width="375" height="84" rx="13" fill="#153858"/>
          <rect x="277" y="248" width="375" height="84" rx="13" fill="#fffdf6"/>
          <rect x="289" y="260" width="60" height="60" rx="13" fill="#ffca42"/>
          <g class="trade-icon" transform="translate(300 271) scale(1.58)" stroke="#0a2946" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"></g>
          <text x="498" y="301" text-anchor="middle" fill="#0b2947" font-family="DM Sans, Arial, sans-serif" font-weight="700"></text>
        </g>
      </g>
    </svg>`;

  const form = document.querySelector(".professional-registration-form");
  const animations = [];
  let previous;
  function refresh() {
    const category = form.elements.primaryCategory.value;
    if (previous === category) return;
    previous = category;
    animations.splice(0).forEach(animation => animation.cancel());
    const label = category || "Фирма";
    const title = "Кран поставя табела върху фирмена сграда · " + label;
    panel.setAttribute("aria-label", title);
    panel.querySelector("title").textContent = title;
    const text = panel.querySelector("text");
    text.textContent = label;
    text.setAttribute("font-size", Math.min(37, 470 / label.length));
    panel.querySelector(".trade-icon").innerHTML = category ? serviceIcons[category] :
      '<path d="M2 21h20M4 21V3h11v18m0-12h5v12M8 7h3m-3 4h3m-3 4h3m-2 6v-3"/>';
    if (motion.matches) return;
    const animate = (selector, frames, duration, delay=0) => {
      const node = panel.querySelector(selector);
      animations.push(node.animate(frames, {duration,delay,fill:"backwards",easing:"ease-in-out"}));
    };
    animate(".trolley", [{transform:"translateX(-64px)"},{transform:"translateX(0)"}], 850);
    animate(".load", [{transform:"translateY(-28px)"},{transform:"translateY(0)"}], 900, 760);
    panel.querySelector(".cables").style.transformOrigin = "465px 149px";
    animate(".cables", [{transform:"scaleY(.28)"},{transform:"scaleY(1)"}], 900, 760);
    animate(".clouds", [{transform:"translateX(-38px)"},{transform:"translateX(0)"}], 4100);
    panel.querySelectorAll(".pane").forEach((pane, i) => {
      if (i % 3 === 1) animations.push(pane.animate(
        [{fill:"#ffe69b"},{fill:"#ffcc52"},{fill:"#2c91aa"}],
        {duration:1050,delay:1530+i*65,easing:"ease-out"}
      ));
    });
  }
  form.querySelector("#registration-categories").addEventListener("change", refresh);
  motion.addEventListener("change", () => { previous = undefined; refresh(); });
  refresh();
}
