// Run from the project root after dotnet build -c Release. Only uses a disposable local SQLite database.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {spawn} = require("node:child_process");
const {once} = require("node:events");
const {setTimeout: delay} = require("node:timers/promises");

const dll = path.resolve(process.argv[2] || "bin/Release/net8.0/StroiHub.dll");
const temp = fs.mkdtempSync(path.join(os.tmpdir(),"stroihub-test-"));
const password = crypto.randomBytes(24).toString("base64") + "Aa4";
const admin = {email:"admin@stroihub.bg", password};
const client = {email:"test@example.org", password};
async function run(mode, catalog=false, demo=false) {
  const proc = spawn("dotnet",[dll,"--urls","http://127.0.0.1:0"],{
    windowsHide:true,env:{...process.env,ASPNETCORE_ENVIRONMENT:mode,DOTNET_ENVIRONMENT:mode,
      DatabaseProvider:"Sqlite",ConnectionStrings__StroiHub:"Data Source="+path.join(temp,catalog?"catalog.db":"test.db"),
      STROIHUB_SAMPLE_CATALOG:String(catalog),
      STROIHUB_DEMO_LOGIN:String(demo),
      STROIHUB_ADMIN_PASSWORD: mode==="Development" ? password : "",
      STROIHUB_TURNSTILE_SITE_KEY:mode==="Production" ? "test-key" : "",
      STROIHUB_TURNSTILE_SECRET:mode==="Production" ? "test-secret" : ""}
  });
  let origin;
  proc.stdout.on("data",chunk => {origin ||= chunk.toString().match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/)?.[1]});
  proc.stderr.pipe(process.stderr);
  try {
    for(let i=0;!origin && i<300 && proc.exitCode===null;i++) await delay(100);
    assert.ok(origin,"Startup failed");
    async function check(route,status,body,cookie="",marker=true) {
      const headers = {"Content-Type":"application/json"};
      if(cookie) headers.Cookie = cookie;
      if(marker) headers["X-StroiHub"]="1";
      const r=await fetch(origin+route,{headers,method:body?"POST":"GET",body:JSON.stringify(body)});
      assert.equal(r.status,status,route+" returned "+r.status+" expected "+status);
      return r;
    }
    const login="/api/auth/login";
    const register="/api/auth/register";
    const profiles=await (await check("/api/professionals",200)).json();
    if(demo) {
      const loginAs = async (email, password, role, isDemoSession=true) => {
        const response=await check(login,200,{email,password});
        const {user}=await response.json();
        assert.equal(user.role,role);
        assert.equal(user.isDemoSession,isDemoSession);
        return response.headers.get("set-cookie").split(";")[0];
      };
      const master=await loginAs("master@stroihub.bg","Master123!","professional");
      const customer=await loginAs("client@stroihub.bg","Client123!","client");
      await check("/api/account/incoming-requests",200,undefined,master);
      const demoSchedule=await (await check("/api/account/calendar",200,undefined,master)).json();
      assert.ok(demoSchedule.jobs.filter(j=>j.start.startsWith(demoSchedule.today.slice(0,7))).length>=2);
      await check("/api/account/projects",200,undefined,customer);
      await check("/api/admin/users",403,undefined,customer);
      const owner=await loginAs(admin.email,admin.password,"admin",false);
      const listUsers=async cookie=>(await check("/api/admin/users",200,undefined,cookie)).json();
      assert.ok((await listUsers(owner)).some(u=>u.email===client.email));
      if(process.env.STROIHUB_TEST_SAMPLE_PASSWORD) {
        const visitor=await loginAs(admin.email,process.env.STROIHUB_TEST_SAMPLE_PASSWORD,"admin");
        const users=await listUsers(visitor);
        assert.ok(!users.some(u=>u.email===client.email));
        const example=users.find(u=>u.email==="master@stroihub.bg");
        const edit=await fetch(origin+"/api/admin/users/"+example.id,{
          method:"PUT",headers:{"X-StroiHub":"1",Cookie:visitor,"Content-Type":"application/json"},
          body:JSON.stringify({...example,name:"Sample change"})
        });
        assert.equal(edit.status,200);
        assert.ok((await listUsers(visitor)).some(u=>u.name==="Sample change"));
        assert.ok(!(await listUsers(owner)).some(u=>u.name==="Sample change"));
        assert.notEqual((await (await check("/api/account",200,undefined,master)).json()).user.name,"Sample change");
        console.log("Admin sample edits isolated from live accounts and other sessions");
      }
      return;
    }
    if(catalog) {
      assert.equal(profiles.length,24);
      assert.ok(profiles.every(p=>p.isDemo && p.portfolioCount === 1 && [1,2].includes(p.reviews.length)));
      const examples=profiles.flatMap(p=>p.reviews);
      assert.equal(examples.length,36);
      assert.deepEqual([...new Set(examples.map(r=>r.rating))].sort(),[1,2,3,4,5]);
      assert.ok(examples.every(r=>r.isDemo && !r.workConfirmed));
      assert.ok(examples.some(r=>!r.demoWorkConfirmed));
      assert.ok(examples.some(r=>r.demoWorkConfirmed && r.rating===1));
      await check(login,401,{email:"master@stroihub.bg",password:"Master123!"});
      return profiles.map(p=>p.id).sort();
    }
    if(mode==="Production") {
      await check(login,401,{email:"client@stroihub.bg",password:"Client123!"});
      const r=await check(login,200,client);
      assert.match(r.headers.get("set-cookie"),/__Host-stroihub=.*; secure;/i);
      assert.equal((await (await check(login,200,admin)).json()).user.role,"admin");
      for (let i=0;i<2;i++) await check(login,401,{...client,password:"wrong"});
      const captcha=await check(login,403,{...client,password:"wrong"});
      assert.equal((await captcha.json()).siteKey,"test-key");
      await check(login,403,client);
      console.log("Production cookie, demo restriction, restart and CAPTCHA requirement OK");
      return;
    }
    assert.equal(profiles.length,24);
    for(const url of ["/index.html","/auth-session.js","/images/favicon.svg","/locations.json"]) await check(url,200);
    for(const url of ["/appsettings.json","/Program.cs","/tools/security-check.cjs","/data.json"]) await check(url,404);
    await check("/api/account",401);
    await check(login,403,client,"",false);
    const signup={...client,name:"Test User",role:"client",phone:"+359888123456",city:"Варна",region:"Варна",termsAccepted:true,privacyAccepted:true};
    await check(register,400,{...signup,password:"Short1"});
    const created=await check(register,200,signup);
    assert.ok(!("token" in await created.json()));
    const cookie=created.headers.get("set-cookie");
    assert.match(cookie,/httponly/i);
    assert.match(cookie,/samesite=lax/i);
    const sid=cookie.split(";")[0];
    await check("/api/account",200,undefined,sid);
    await check("/api/account/session",204,undefined,sid);
    await check("/plans.html",200);
    await check("/api/account/plan",401);
    await check("/api/account/plan",403,{code:"pro",revision:0},sid);
    await check("/api/admin/revenue",403,undefined,sid);
    for (const page of ["terms","privacy","rules","report","cookies"]) await check("/"+page+".html",200);
    await check("/api/account/export",401);
    const exported = await check("/api/account/export",200,undefined,sid);
    assert.match(exported.headers.get("content-disposition"),/attachment/);
    const copy = await exported.json();
    assert.equal(copy.profile.email,client.email);
    assert.ok(copy.profile.termsAcceptedAt && copy.profile.privacyAcceptedAt);
    assert.doesNotMatch(JSON.stringify(copy),/password|token|@stroihub\.bg/i);
    assert.deepEqual(copy.requests,[]);
    await check("/api/admin/messages",403,undefined,sid);
    const report = {name:"Test",email:client.email,reason:"Отзив",target:"Demo profile",details:"Sample report text",goodFaith:true};
    await check("/api/reports",400,{...report,goodFaith:false});
    const receipt = await (await check("/api/reports",200,report)).json();
    assert.equal(receipt.temporary,false);
    await check("/api/contact",200,{name:"Test",email:client.email,topic:"Demo",message:"Demo message"});
    const testUser = await check(register,200,{...signup,email:"delete-me@example.org"});
    const session = testUser.headers.get("set-cookie").split(";")[0];
    const removed = await fetch(origin+"/api/account",{method:"DELETE",headers:{"X-StroiHub":"1",Cookie:session}});
    assert.equal(removed.status,200);
    await check("/api/account/export",401,undefined,session);
    await check("/api/admin/users",403,undefined,sid);
    await check("/api/auth/logout",403,{},sid,false);
    await check("/api/auth/logout",200,{},sid);
    await check("/api/account",401,undefined,sid);
    await check(login,401,{...admin,password:"wrong"});
    const access=await check(login,200,admin);
    assert.equal((await access.json()).user.role,"admin");
    await check("/api/admin/summary",200,undefined,access.headers.get("set-cookie").split(";")[0]);
    const adminSession = access.headers.get("set-cookie").split(";")[0];
    const planPath = "/api/account/plan";
    const seller = {...signup,role:"professional",email:"seller@example.org",categories:["Строителство"],
      primaryCategory:"Строителство",services:["Зидария"],experience:3,workPreference:"С екип",
      profileDescription:"Демонстрационен профил за тест на абонаменти."};
    const sellerResponse = await check(register,200,seller);
    const sellerId = (await sellerResponse.json()).user.id;
    const sellerSession = sellerResponse.headers.get("set-cookie").split(";")[0];
    const calendar="/api/account/calendar";
    const customer=(await check(login,200,client)).headers.get("set-cookie").split(";")[0];
    const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
    const leave={start:day(4),end:day(6),off:true};
    await check(calendar,401);
    await check(calendar,403,leave,customer);
    await check(calendar,400,{...leave,end:day(2)},sellerSession);
    const readCalendar=async()=> (await check(calendar,200,undefined,sellerSession)).json();
    const defaults=await readCalendar();
    assert.deepEqual(defaults.weekly,[0,6]);
    assert.equal(defaults.jobs.length,0);
    const weekend=defaults.daysOff.find(d=>d>=defaults.today);
    assert.ok(weekend);
    assert.ok(defaults.daysOff.every(d=>[0,6].includes(new Date(d).getUTCDay())));
    await check(calendar,200,{start:weekend,end:weekend,off:false},sellerSession);
    assert.ok(!(await readCalendar()).daysOff.includes(weekend));
    await check(calendar,400,{weekly:[8]},sellerSession);
    await check(calendar,200,{weekly:[2,4]},sellerSession);
    assert.deepEqual((await readCalendar()).weekly,[2,4]);
    await check(calendar,200,{weekly:[]},sellerSession);
    const saved=await (await check(calendar,200,leave,sellerSession)).json();
    assert.deepEqual(saved.daysOff,[day(4),day(5),day(6)]);
    const publicProfile=async()=> (await check("/api/professionals/"+sellerId,200)).json();
    assert.deepEqual((await publicProfile()).busyDates,saved.daysOff);
    const booking={professionalId:sellerId,name:"Calendar User",city:seller.city,service:"Зидария",
      description:"Test calendar booking",preferredPeriod:day(5)+"/"+day(7)};
    await check("/api/projects",409,booking,customer);
    await check(calendar,200,{...leave,start:day(5),off:false},sellerSession);
    const bookingId=(await (await check("/api/projects",200,booking,customer)).json()).id;
    const waiting=await readCalendar();
    assert.equal(waiting.requests[0].id,bookingId);
    assert.equal(waiting.requests[0].start,day(5));
    assert.equal(waiting.requests[0].end,day(7));
    assert.equal(waiting.jobs.length,0);
    assert.deepEqual((await publicProfile()).busyDates,[day(4)]);
    const accepted=await fetch(origin+"/api/account/incoming-requests/"+bookingId,{
      method:"PATCH",headers:{"X-StroiHub":"1",Cookie:sellerSession,"Content-Type":"application/json"},
      body:JSON.stringify({status:"Прието"})
    });
    assert.equal(accepted.status,200);
    await check(calendar,409,leave,sellerSession);
    const schedule=await (await check(calendar,200,undefined,sellerSession)).json();
    assert.equal(schedule.requests.length,0);
    assert.deepEqual(schedule.daysOff,[day(4)]);
    assert.equal(schedule.jobs[0].name,booking.name);
    assert.equal(schedule.jobs[0].end,day(7));
    assert.doesNotMatch(JSON.stringify(await publicProfile()),/Calendar User/);
    const reviewBody={projectId:bookingId,rating:3,comment:"Test completed work",workConfirmed:true};
    await check("/api/account/reviews",409,reviewBody,customer);
    const complete=await fetch(origin+"/api/account/incoming-requests/"+bookingId,{
      method:"PATCH",headers:{"X-StroiHub":"1",Cookie:sellerSession,"Content-Type":"application/json"},
      body:JSON.stringify({status:"Приключено"})
    });
    assert.equal(complete.status,200);
    await check("/api/account/reviews",403,reviewBody,sellerSession);
    await check("/api/account/reviews",201,reviewBody,customer);
    await check("/api/account/reviews",409,reviewBody,customer);
    assert.equal((await publicProfile()).reviews[0].workConfirmed,true);
    console.log("Calendar, days off, bookings and customer confirmation OK");
    const project = {title:"Test",category:"Зидария",description:"Sample",budget:200,durationDays:2};
    for(let i=0;i<5;i++) await check("/api/account/portfolio",200,project,sellerSession);
    await check("/api/account/portfolio",400,project,sellerSession);
    await check(planPath,400,{code:"business",revision:0},sellerSession);
    await check(planPath,200,{code:"week",revision:0},sellerSession);
    await check(planPath,409,{code:"week",revision:0},sellerSession);
    await check(planPath,409,{code:"day",revision:1},sellerSession);
    const active = await (await check(planPath,200,{code:"pro",revision:1,cents:1},sellerSession)).json();
    assert.equal(active.limit,100);
    assert.equal(active.stats.months.length,6);
    assert.equal(Date.parse(active.boostEnd)-Date.parse(active.history[1].start),10*86400000);
    await check(planPath,409,{code:"pro",revision:2},sellerSession);
    await check("/api/account/portfolio",200,project,sellerSession);
    const catalogEntry = (await (await check("/api/professionals",200)).json()).find(p=>p.id===sellerId);
    assert.equal(catalogEntry.plan,"PRO");
    assert.equal(catalogEntry.promoted,true);
    assert.ok(!("demoOrders" in catalogEntry));
    const revenue = await (await check("/api/admin/revenue",200,undefined,adminSession)).json();
    assert.deepEqual([revenue.total,revenue.active,revenue.promoted],[1398,1,1]);
    const cancel = {code:"cancel",revision:active.revision};
    await check(planPath,403,cancel,adminSession);
    const free = await (await check(planPath,200,cancel,sellerSession)).json();
    assert.deepEqual([free.plan,free.limit,free.projects,free.stats],["Free",5,6,null]);
    assert.ok(free.history[0].cancelledAt);
    assert.equal(free.boostEnd,active.history[1].boostEnd);
    await check(planPath,409,cancel,sellerSession);
    await check("/api/account/portfolio",400,project,sellerSession);
    const after = await (await check("/api/admin/revenue",200,undefined,adminSession)).json();
    assert.deepEqual([after.total,after.active,after.promoted],[1398,0,1]);
    const renewed = await (await check(planPath,200,{code:"pro",revision:free.revision},sellerSession)).json();
    assert.equal(renewed.plan,"PRO");
    await check(planPath,409,cancel,sellerSession);
    console.log("Cancellation, preserved projects and separate promotion, reactivation OK");
    console.log("Plan permissions, portfolio limits, promotion, duplicate orders and demo revenue OK");
    const inbox = async () => (await check("/api/admin/messages",200,undefined,adminSession)).json();
    assert.ok((await inbox()).some(m => m.id === receipt.id && m.message.includes(report.details)));
    assert.ok((await inbox()).some(m => m.message === "Demo message"));
    const resolved = await fetch(origin+"/api/admin/messages/"+receipt.id+"/resolve",{
      method:"PATCH",headers:{"X-StroiHub":"1",Cookie:adminSession}
    });
    assert.equal(resolved.status,204);
    assert.ok((await inbox()).some(m => m.id === receipt.id && m.topic.startsWith("Разгледано")));
    console.log("NOIT pages, account export, deletion, reports and admin inbox OK");
    const wrong={...client,password:"wrong"};
    for(let i=1;i<=4;i++) await check(login,401,wrong);
    assert.equal((await check(login,429,wrong)).headers.get("retry-after"),"5");
    await delay(1100);
    const remaining = Number((await check(login,429,client)).headers.get("retry-after"));
    assert.ok(remaining > 0 && remaining <= 4);
    await delay(4000);
    assert.equal((await check(login,429,wrong)).headers.get("retry-after"),"10");
    await delay(10100);
    await check(login,200,client);
    await check(login,401,wrong);
    console.log("Public files, registration, cookies, CSRF, roles, logout, admin login and throttling OK");
  } finally {
    if(proc.exitCode===null) {const exit=once(proc,"exit");proc.kill();await exit}
  }
}
(async()=>{
  const first=await run("Production",true);
  assert.deepEqual(await run("Production",true),first);
  console.log("Public catalog and restart OK");
  await run("Development");
  await run("Production");
  await run("Production",false,true);
})().finally(()=>{
  for(const name of ["test.db","catalog.db"]) for(const suffix of ["","-wal","-shm","-journal"]) {
    const file=path.join(temp,name+suffix);
    if(fs.existsSync(file)) fs.unlinkSync(file);
  }
  fs.rmdirSync(temp);
});
