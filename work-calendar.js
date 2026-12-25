const workCalendar = (() => {
  const root = document.querySelector("#calendar");
  const get = selector => root.querySelector(selector);
  const status = get("#work-status");
  const endpoint = "/api/account/calendar";
  const demoKey = "stroihub_calendar_preview";
  const pad = n => String(n).padStart(2, "0");
  const iso = date => [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join("-");
  const date = value => new Date(value+"T12:00:00");
  const next = value => {
    const d = date(value);
    d.setDate(d.getDate()+1);
    return iso(d);
  };
  const display = value => date(value).toLocaleDateString("bg-BG",{day:"numeric",month:"long",year:"numeric"});
  function period(a,b) {
    if (a === b) return display(a);
    if (a.slice(0,7) === b.slice(0,7)) return date(a).getDate()+" – "+display(b);
    return display(a)+" – "+display(b);
  }
  let data, month, first, last, preview, pending = false;
  const weekdays = ["Нд","Пн","Вт","Ср","Чт","Пт","Сб"];
  function sample() {
    const today = iso(new Date());
    const latest = new Date();
    latest.setMonth(latest.getMonth()+13,0);
    let rules = {weekly:[0,6],off:[],working:[]};
    try {
      const saved = JSON.parse(localStorage.getItem(demoKey));
      if (Array.isArray(saved)) rules.off = saved;
      else if (saved) rules = saved;
    } catch {}
    const jobs = [], requests = [];
    const clients = [["Мария Петрова","Боядисване"],["Иван Николов","Ремонт на баня"],["Елена Георгиева","Шпакловка"],["Николай Димов","Монтаж на кухня"]];
    for (let m=0;m<2;m++) {
      const base = date(today.slice(0,8)+"01");
      base.setMonth(base.getMonth()+m);
      const monday = 1+(8-base.getDay())%7;
      clients.forEach(([name,service],i)=>{
        const d = new Date(base);
        d.setDate(monday+7*i);
        const start = iso(d), end = next(start);
        const entry = {name,service,city:"София",start,end};
        if (i<3) jobs.push(entry);
        else if (end>=today) requests.push({...entry,status:"Изпратено"});
      });
    }
    const daysOff = [];
    for (let d=today.slice(0,8)+"01"; d<=iso(latest); d=next(d)) {
      if (jobs.some(j=>j.start<=d && j.end>=d)) continue;
      if (rules.off.includes(d) || (rules.weekly.includes(date(d).getDay()) && !rules.working.includes(d))) daysOff.push(d);
    }
    return {today,latest:iso(latest),daysOff,jobs,requests,rules,weekly:rules.weekly,specialOff:rules.off.filter(d=>daysOff.includes(d))};
  }

  async function open() {
    if (pending) return;
    pending = true;
    first = last = null;
    preview = document.body.classList.contains("demo-preview");
    get("#work-demo").hidden = !preview;
    status.textContent = "Зареждане…";
    try {
      data = preview ? sample() : await apiRequest(endpoint,{headers:apiHeaders()});
      month = data.today.slice(0,7);
      status.textContent = "";
    } catch (error) {
      data = null;
      status.textContent = error.message;
    } finally {
      pending = false;
      render();
    }
  }

  async function syncRequests(requests) {
    if (!data || pending || preview || root.hidden) return;
    const entries = [...data.jobs,...data.requests];
    const relevant = requests.filter(r=>["Изпратено","Предложение от майстора","Прието","В процес на обсъждане"].includes(r.status));
    if (relevant.length === entries.filter(e=>e.id).length &&
        relevant.every(r=>entries.some(e=>e.id===r.id && e.status===r.status))) return;
    const previous = data;
    try {
      const updated = await apiRequest(endpoint,{headers:{...apiHeaders(),"X-Background":"1"}});
      if (previous !== data || pending || root.hidden) return;
      data = updated;
      render();
    } catch (error) { status.textContent = error.message; }
  }

  function weekly() {
    const group = get("#work-weekly");
    group.replaceChildren();
    for (const index of [1,2,3,4,5,6,0]) {
      const day = createTextElement("button","",weekdays[index]);
      day.type = "button";
      day.setAttribute("aria-pressed",String(data.weekly.includes(index)));
      day.disabled = pending;
      day.onclick = async () => {
        const updated = new Set(data.weekly);
        if (!updated.delete(index)) updated.add(index);
        await save(null,[...updated]);
        group.children[(index+6)%7]?.focus({preventScroll:true});
      };
      group.append(day);
    }
  }

  function inbox(active) {
    const list = get("#work-requests");
    list.replaceChildren();
    get("#work-inbox").hidden = !data.requests.length;
    for (const item of data.requests) {
      const row = createTextElement("article","requested","");
      if (active===item) row.classList.add("current");
      const show = createTextElement("button","",period(item.start,item.end));
      show.title = "Покажи периода в календара";
      show.disabled = pending || item.end < data.today.slice(0,8)+"01";
      show.onclick = () => {
        month = item.start < data.today ? data.today.slice(0,7) : item.start.slice(0,7);
        first = last = null;
        status.textContent = item.name+" · "+period(item.start,item.end);
        render(item);
        get("#work-days").scrollIntoView({block:"center"});
      };
      row.append(show,createTextElement("strong","",item.name),
        createTextElement("span","",[item.service,item.city].filter(Boolean).join(" · ")),
        createTextElement("span","",item.status==="Изпратено" ? "Очаква отговор" : "Изпратена оферта"));
      if (!preview) {
        const link = createTextElement("button","","Виж заявката");
        link.onclick = () => professionalWorkspace.showRequest(item.id);
        row.append(link);
      }
      list.append(row);
    }
  }

  function select(value, job) {
    if (pending) return;
    status.textContent = "";
    if (job) {
      first = last = null;
      status.textContent = [job.name,job.service,period(job.start,job.end)].join(" · ");
    } else if (!first || last) {
      first = value;
      last = null;
    } else {
      [first,last] = [first,value].sort();
    }
    render(job);
    get('[data-date="'+value+'"]')?.focus({preventScroll:true});
  }

  function agenda(start,end,active) {
    const events = get("#work-events");
    const entries = data.jobs.slice();
    let rest;
    for (const day of [...data.specialOff].sort()) {
      if (rest && next(rest.end) === day) rest.end = day;
      else {
        rest = {start:day,end:day,off:true};
        entries.push(rest);
      }
    }
    for (const item of entries.sort((a,b)=>a.start.localeCompare(b.start))) {
      if (item.start > end || item.end < start) continue;
      const row = document.createElement("article");
      row.className = item.off ? "off" : "booked";
      if (item === active) row.classList.add("current");
      row.append(createTextElement("small","",period(item.start,item.end)),
        createTextElement("strong","",item.off ? "Почивка" : item.name));
      if (!item.off) row.append(createTextElement("span","",[item.service,item.city,item.status].filter(Boolean).join(" · ")));
      if (item.off && item.end >= data.today) {
        const button = createTextElement("button","","Избери периода");
        button.onclick = () => {
          first = item.start < data.today ? data.today : item.start;
          last = item.end;
          status.textContent = "";
          render();
          get("#work-free").focus();
        };
        row.append(button);
      }
      events.append(row);
    }
    if (!events.children.length) events.textContent = "Няма уговорки или допълнителни почивки през този месец.";
  }

  function render(active) {
    const days = get("#work-days");
    days.replaceChildren();
    get("#work-events").replaceChildren();
    const until = last || first;
    const conflict = first && data.jobs.some(j => j.start <= until && j.end >= first);
    const hasOff = first && data.daysOff.some(d => d >= first && d <= until);
    get("#work-range").textContent = first ? period(first,until) : "Избери ден или период";
    get("#work-off").disabled = pending || !first || conflict;
    get("#work-free").disabled = pending || !hasOff;
    get("#work-clear").disabled = pending || !first;
    if (!data) return;
    weekly();
    inbox(active);
    if (conflict) status.textContent = "В избрания период има уговорка с клиент.";
    const start = month+"-01";
    const d = date(start);
    const end = iso(new Date(d.getFullYear(),d.getMonth()+1,0));
    get("#work-month").textContent = d.toLocaleDateString("bg-BG",{month:"long",year:"numeric"});
    get('[data-shift="-1"]').disabled = month <= data.today.slice(0,7);
    get('[data-shift="1"]').disabled = month >= data.latest.slice(0,7);
    const rest = new Set(data.daysOff);
    for (let value = start; value <= end; value = next(value)) {
      const job = data.jobs.find(j => j.start <= value && j.end >= value);
      const matching = data.requests.filter(r=>r.start<=value && r.end>=value);
      const request = matching.includes(active) ? active : matching[0];
      const note = job ? job.name : request ? request.name : rest.has(value) ? "Почивка" : "";
      const button = createTextElement("button",job ? "booked" : rest.has(value) ? "off" : request ? "requested" : "",String(date(value).getDate()));
      button.type = "button";
      button.dataset.date = value;
      if (request) {
        button.classList.add("has-request");
        if (matching.includes(active)) button.classList.add("active-request");
      }
      if (value === start) button.style.gridColumnStart = (d.getDay()+6)%7+1;
      if (value === data.today) button.setAttribute("aria-current","date");
      if (note) {
        const parts = note.trim().split(/\s+/);
        const short = parts.length > 1 ? parts[0]+" "+parts.at(-1)[0]+"." : note;
        button.append(createTextElement("span","",short));
        button.title = [job?.name,rest.has(value) ? "Почивка" : "",...matching.map(r=>"Заявка от "+r.name)].filter(Boolean).join(" · ");
      }
      button.setAttribute("aria-label",display(value)+" · "+(button.title || "Свободен"));
      button.setAttribute("aria-pressed",String(Boolean(first && value >= first && value <= until)));
      button.disabled = pending || (!job && value < data.today);
      button.onclick = () => {
        select(value,job);
        if (request && !job) {
          inbox(request);
          status.textContent = matching.map(r=>r.name+" · "+period(r.start,r.end)).join(" / ");
        }
      };
      days.append(button);
    }
    agenda(start,end,active);
  }

  async function save(off,weekly) {
    if ((!first && !weekly) || pending) return;
    pending = true;
    const change = weekly ? {weekly} : {start:first,end:last || first,off};
    render();
    status.textContent = "Запазване…";
    try {
      if (preview) {
        const rules = structuredClone(data.rules);
        if (weekly) rules.weekly = weekly;
        else {
          const days = new Set(rules.off), working = new Set(rules.working);
          for (let d=change.start; d<=change.end; d=next(d)) {
            days.delete(d);
            working.delete(d);
            if (off) days.add(d);
            else if (rules.weekly.includes(date(d).getDay())) working.add(d);
          }
          rules.off = [...days];
          rules.working = [...working];
        }
        localStorage.setItem(demoKey,JSON.stringify(rules));
        data = sample();
      } else {
        data = await apiRequest(endpoint,{method:"POST",headers:{...apiHeaders(),"Content-Type":"application/json"},body:JSON.stringify(change)});
        document.querySelector("#incoming-requests-refresh")?.click();
      }
      first = last = null;
      status.textContent = weekly ? "Седмичният график е запазен." : (off ? "Отбелязана почивка за " : "Премахната почивка за ")+period(change.start,change.end);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      pending = false;
      render();
    }
  }

  root.querySelectorAll("[data-shift]").forEach(button => button.onclick = () => {
    if (pending) return;
    if (!data) return open();
    const d = date(month+"-01");
    const step = Number(button.dataset.shift);
    d.setMonth(d.getMonth()+step);
    month = (step ? iso(d) : data.today).slice(0,7);
    status.textContent = "";
    render();
  });
  get("#work-off").onclick = () => save(true);
  get("#work-free").onclick = () => save(false);
  get("#work-clear").onclick = () => {
    first = last = null;
    status.textContent = "";
    render();
  };
  return {open,syncRequests};
})();
