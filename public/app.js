/* Paste your Supabase Project URL and anon/public key here. Never put a service_role key in this file. */
const SUPABASE_URL = "https://hcjpprzzrhwqysrtqaux.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_LntaX8yX-xGoS_rBLycjcA_PLQzBnFK";
const USER_DOMAIN = "family-login.example.com";

const JAPAN_EXPENSES = [
{date:"Upto 06 Feb 2027",category:"Visa",location:"Japan visa · BLR",amount:27751,remark:"",vendor:"Atlys"},
{date:"",category:"Cash",location:"YEN cash exchange",amount:147000,remark:"¥250,000",vendor:"Niyo"},
{date:"25 Dec 2026",category:"Flights",location:"Bangalore → Delhi",amount:36899,remark:"",vendor:"Akasa Air · SmartBuy Ankit"},
{date:"26 Dec 2026",category:"Flights",location:"Delhi → Tokyo",amount:400000,remark:"AI-358 / AI-357 · Return 6 Jan: Tokyo → Delhi",vendor:"Air India · SmartBuy"},
{date:"27–30 Dec 2026",category:"Hotel",location:"Shinjuku Washington Hotel Main · Tokyo",amount:27617,remark:"1 single room",vendor:"SmartBuy Rajat"},
{date:"27–30 Dec 2026",category:"Hotel",location:"Tokyo accommodation",amount:98500,remark:"2 double rooms",vendor:"iShop"},
{date:"30 Dec 2026 – 3 Jan 2027",category:"Hotel",location:"Ostay Vermillion Namba · Osaka",amount:83855,remark:"2-room flat",vendor:"Agoda"},
{date:"3–4 Jan 2027",category:"Hotel",location:"KASUITEI OHYA · Mount Fuji",amount:17349,remark:"1 room · 2 guests",vendor:"EaseMyTrip"},
{date:"3–4 Jan 2027",category:"Hotel",location:"Mount Fuji accommodation",amount:34187,remark:"1 room · 3 guests",vendor:"iShop"},
{date:"4–6 Jan 2027",category:"Hotel",location:"Shinjuku Washington Hotel · Tokyo",amount:45513,remark:"3 rooms",vendor:"Agoda"},
{date:"28 Dec 2026",category:"Attractions",location:"DisneySea · Tokyo",amount:21131,remark:"",vendor:"Disney App"},
{date:"",category:"Attractions",location:"Attraction booking",amount:5658,remark:"",vendor:"Klook"},
{date:"29 Dec 2026",category:"Attractions",location:"Tokyo Skytree · Tokyo",amount:11886,remark:"",vendor:"Agoda"},
{date:"",category:"Attractions",location:"Emerald Cruise UFO · Asakusa",amount:5885,remark:"",vendor:"Suijo Web"},
{date:"31 Dec 2026 – 1 Jan 2027",category:"Attractions",location:"Universal Studios Countdown · Osaka",amount:49699,remark:"",vendor:"Klook + Trip"},
{date:"30 Dec 2026",category:"Transport",location:"Tokyo → Osaka",amount:44526,remark:"Train",vendor:""},
{date:"3 Jan 2027",category:"Transport",location:"Osaka → Mishima",amount:33060,remark:"",vendor:""},
{date:"3 Jan 2027",category:"Transport",location:"Mishima → Mount Fuji",amount:7000,remark:"Bus",vendor:"Klook"}
];
const $=id=>document.getElementById(id);
let sb=null,user=null,trips=[],expenses=[],activeTrip=null,realtime=null,toastTimer=null,itinerary=[],packing=[],documents=[],expenseLinks=[],activeExpenseForDocs=null,offlineMode=false;
let editingItineraryId=null;
let members=[],activeTraveler=localStorage.getItem("active_traveler")||"",goHandled=false;
const money=(n,c="INR")=>{try{return new Intl.NumberFormat("en-IN",{style:"currency",currency:c,maximumFractionDigits:0}).format(Number(n)||0)}catch{return (Number(n)||0).toLocaleString("en-IN")}};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtDate=s=>{const d=new Date(s+"T00:00:00");return Number.isNaN(d.getTime())?(s||""):d.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"})};
function notify(msg){$("toast").textContent=msg;$("toast").classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.add("hidden"),Math.max(3200,String(msg).length*60))}
function configured(){return !SUPABASE_URL.includes("YOUR_")&&!SUPABASE_ANON_KEY.includes("YOUR_")}
function usernameEmail(u){return u.trim().toLowerCase()+"@"+USER_DOMAIN}
function showSetup(on){$("loginPanel").classList.toggle("hidden",on);$("setupPanel").classList.toggle("hidden",!on)}
function showApp(on){$("authView").classList.toggle("hidden",on);$("appView").classList.toggle("hidden",!on)}
async function ensureSupabaseLibrary(){
 if(window.supabase?.createClient)return;
 const urls=[
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
  "https://unpkg.com/@supabase/supabase-js@2"
 ];
 let lastError=null;
 for(const src of urls){
  try{
   await new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src=src;
    script.async=true;
    script.onload=()=>window.supabase?.createClient?resolve():reject(new Error("Supabase library loaded without its client API"));
    script.onerror=()=>reject(new Error("Could not load "+src));
    document.head.appendChild(script);
   });
   if(window.supabase?.createClient)return;
  }catch(err){lastError=err}
 }
 throw lastError||new Error("Supabase JavaScript library is unavailable");
}
let initPromise=null, supabaseClientPromise=null, authListenerRegistered=false;
// One shared client initializer is used by page startup AND by the login/setup
// forms. This prevents a fast submit or a failed first CDN request from leaving
// sb=null until the user manually refreshes the page.
async function ensureSupabaseClient(){
 if(sb)return sb;
 if(supabaseClientPromise)return supabaseClientPromise;
 supabaseClientPromise=(async()=>{
  await ensureSupabaseLibrary();
  if(!window.supabase?.createClient)throw new Error("Supabase client API is unavailable after loading the library.");
  sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  return sb;
 })();
 try{return await supabaseClientPromise}
 finally{supabaseClientPromise=null}
}
function init(){
 if(initPromise)return initPromise;
 initPromise=(async()=>{
  if(!configured()){$("syncStatus").textContent="";return}
  try{
   await ensureSupabaseClient();
   $("loginBtn").disabled=false;
   $("setupBtn").disabled=false;
  }catch(err){
   $("syncStatus").textContent="Authentication library unavailable";
   notify("Unable to initialize login: "+(err.message||"Check your connection and try signing in again."));
   $("loginBtn").disabled=false;
   $("setupBtn").disabled=false;
   initPromise=null;
   return;
  }
  // Session restoration is independent from client creation. A transient
  // storage/session error must not discard the working Supabase client.
  try{
   const {data:{session},error}=await sb.auth.getSession();
   if(error)throw error;
   if(session){
    try{await enterApp(session.user)}
    catch(err){
     showApp(false);
     $("syncStatus").textContent="Connected to login; unable to load trips";
     notify("Signed in, but could not load your trips: "+(err.message||String(err)));
    }
   }
  }catch(err){
   showApp(false);
   $("syncStatus").textContent="Login ready; session check failed";
   notify("Could not restore the saved session: "+(err.message||String(err))+". You can still sign in.");
  }
  if(!authListenerRegistered){
   sb.auth.onAuthStateChange(async(event,session)=>{
    if(event==="SIGNED_OUT"){showApp(false);cleanupRealtime()}
   });
   authListenerRegistered=true;
  }
 })();
 return initPromise;
}
$("showSetup").onclick=()=>showSetup(true);$("showLogin").onclick=()=>showSetup(false);
$("loginForm").onsubmit=async e=>{e.preventDefault();if(!configured())return notify("Add your Supabase URL and anon key to index.html first.");const btn=$("loginBtn");btn.disabled=true;btn.textContent="Connecting…";try{if(!sb)await ensureSupabaseClient();btn.textContent="Signing in…";const {data,error}=await sb.auth.signInWithPassword({email:usernameEmail($("loginUser").value),password:$("loginPass").value});if(error)throw error;await enterApp(data.user)}catch(err){notify("Login failed: "+(err.message||"Unable to initialize the login client."))}finally{btn.disabled=false;btn.textContent="Sign in to your trips"}};
$("setupForm").onsubmit=async e=>{e.preventDefault();if(!configured())return notify("Add your Supabase URL and anon key to index.html first.");if($("setupPass").value!==$("setupPass2").value)return notify("Passwords do not match.");const btn=$("setupBtn");btn.disabled=true;btn.textContent="Connecting…";try{if(!sb)await ensureSupabaseClient();btn.textContent="Creating account…";const {data,error}=await sb.auth.signUp({email:usernameEmail($("setupUser").value),password:$("setupPass").value});if(error)throw error;if(!data.session||!data.user)throw new Error("No session returned. In Supabase, turn OFF email confirmation and try again.");const {error:accessErr}=await sb.from("family_access").insert({user_id:data.user.id});if(accessErr)throw new Error("Account created, but family access setup failed: "+accessErr.message);await enterApp(data.user);notify("Family account created. Share the login securely with your family.")}catch(err){notify("Account setup failed: "+(err.message||"Unable to initialize the login client."))}finally{btn.disabled=false;btn.textContent="Create shared account"}};
$("logoutBtn").onclick=async()=>{if(sb)await sb.auth.signOut();showApp(false);cleanupRealtime()};
async function enterApp(u){user=u;showApp(true);$("syncStatus").textContent="Checking family access…";const {data:access,error}=await sb.from("family_access").select("user_id").eq("user_id",u.id).maybeSingle();if(error||!access){await sb.auth.signOut();showApp(false);notify("This account is not authorized for this family dashboard.");return}await loadAll();subscribeRealtime();initTraveler()}
function cleanupRealtime(){if(realtime&&sb)sb.removeChannel(realtime);realtime=null}
function subscribeRealtime(){cleanupRealtime();realtime=sb.channel("family-travel-live").on("postgres_changes",{event:"*",schema:"public",table:"trips"},()=>loadAll(true)).on("postgres_changes",{event:"*",schema:"public",table:"expenses"},()=>loadAll(true)).on("postgres_changes",{event:"*",schema:"public",table:"itinerary_items"},()=>loadAll(true)).on("postgres_changes",{event:"*",schema:"public",table:"packing_items"},()=>loadAll(true)).on("postgres_changes",{event:"*",schema:"public",table:"trip_documents"},()=>loadAll(true)).on("postgres_changes",{event:"*",schema:"public",table:"family_members"},()=>loadAll(true)).subscribe(status=>{$("syncStatus").textContent=status==="SUBSCRIBED"?"● Live sync connected":"Sync: "+status.toLowerCase()})}
async function loadAll(silent=false){try{const [t,e,i,k,d,m,fm]=await Promise.all([sb.from("trips").select("*").order("created_at",{ascending:true}),sb.from("expenses").select("*").order("created_at",{ascending:true}),sb.from("itinerary_items").select("*").order("item_date").order("item_time"),sb.from("packing_items").select("*").order("created_at"),sb.from("trip_documents").select("*").order("created_at",{ascending:false}),sb.from("expense_document_links").select("*"),sb.from("family_members").select("*").order("sort_order").order("created_at")]);for(const r of [t,e,i,k,d,m])if(r.error)throw r.error;trips=t.data||[];expenses=e.data||[];itinerary=i.data||[];packing=k.data||[];documents=d.data||[];expenseLinks=m.data||[];members=fm.error?[]:(fm.data||[]);offlineMode=false;if(!trips.length){await seedJapan();return}if(!activeTrip||!trips.some(x=>x.id===activeTrip))activeTrip=trips[0].id;render();localStorage.setItem("fth-cache-v2",JSON.stringify({trips,expenses,itinerary,packing,documents,expenseLinks,members,activeTrip,cachedAt:new Date().toISOString()}));if(!silent)$("syncStatus").textContent="● Shared cloud data loaded"}catch(err){const cache=localStorage.getItem("fth-cache-v2");if(cache){const c=JSON.parse(cache);trips=c.trips||[];expenses=c.expenses||[];itinerary=c.itinerary||[];packing=c.packing||[];documents=c.documents||[];expenseLinks=c.expenseLinks||[];members=c.members||[];activeTrip=c.activeTrip;offlineMode=true;render();$("syncStatus").textContent="Offline mode · showing last saved data";notify("Offline: showing the last cached trip data. Changes are disabled until you reconnect.")}else{offlineMode=true;notify("Could not load shared data: "+err.message);$("syncStatus").textContent="Database connection issue"}}}
async function seedJapan(){const {data:trip,error}=await sb.from("trips").insert({name:"Japan Trip 2026–27",destination:"Tokyo · Osaka · Mount Fuji, Japan",start_date:"2026-12-26",end_date:"2027-01-06",currency:"INR"}).select().single();if(error)throw error;const rows=JAPAN_EXPENSES.map(x=>({...x,trip_id:trip.id}));const {error:exErr}=await sb.from("expenses").insert(rows);if(exErr)throw exErr;activeTrip=trip.id;await loadAll();notify("Your Japan trip and all 18 original expense entries have been added.")}
function safeWebUrl(value){try{const url=new URL(value);return ["https:","http:"].includes(url.protocol)?url.href:""}catch{return ""}}
let documentUploadBusy=false;
const mutationControls="#addTripTop,#addExpenseTop,#addExpenseBtn,#editTripBtn,#tripForm input,#tripForm select,#tripForm button[type=submit],#expenseForm input,#expenseForm select,#expenseForm textarea,#expenseForm button[type=submit],#packingForm input,#packingForm select,#packingForm button,#packingList button,#packingList input,[data-del-exp],[data-edit-exp],[data-attach-exp],#saveExpenseDocs,#whoAdd input,#whoAdd button,[data-del-doc],[data-save-doc],.document-manage input,.document-manage select,.document-manage textarea,[data-select-all-travelers],[data-avatar-upload],[data-avatar-remove]";
function syncMutationAvailability(){
 document.querySelectorAll(mutationControls).forEach(el=>el.disabled=offlineMode);
 document.querySelectorAll("#documentForm input,#documentForm select,#documentForm textarea,#documentForm button").forEach(el=>el.disabled=offlineMode||documentUploadBusy);
 $("tripSelect").disabled=documentUploadBusy;
 $("docFolderUploadBtn").disabled=offlineMode||documentUploadBusy||!folderFiles.length;
}
document.addEventListener("click",event=>{
 if(offlineMode&&event.target.closest(mutationControls)){event.preventDefault();event.stopImmediatePropagation();notify("Reconnect to make changes. You can still browse your saved trip.")}
},true);

function render(){const sel=$("tripSelect"),prev=activeTrip;sel.innerHTML=trips.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join("");if(prev&&trips.some(t=>t.id===prev))sel.value=prev;else if(trips[0]){activeTrip=trips[0].id;sel.value=activeTrip}const t=trips.find(x=>x.id===activeTrip);if(!t)return;const driveBtn=$("driveFolderBtn");if(t.drive_folder_url){driveBtn.href=t.drive_folder_url;driveBtn.classList.remove("hidden")}else{driveBtn.removeAttribute("href");driveBtn.classList.add("hidden")}const list=expenses.filter(x=>x.trip_id===activeTrip);const total=list.reduce((s,x)=>s+Number(x.amount||0),0),sums={};list.forEach(x=>sums[x.category]=(sums[x.category]||0)+Number(x.amount||0));const sorted=Object.entries(sums).sort((a,b)=>b[1]-a[1]);$("heroTitle").textContent=t.name;$("heroSubtitle").textContent=[t.destination,t.start_date&&t.end_date?new Date(t.start_date+"T00:00:00").toLocaleDateString()+" – "+new Date(t.end_date+"T00:00:00").toLocaleDateString():""].filter(Boolean).join(" · ")||"Your shared family trip";$("total").textContent=money(total,t.currency);$("count").textContent=list.length;$("largest").textContent=sorted[0]?.[0]||"—";$("largestAmount").textContent=sorted[0]?money(sorted[0][1],t.currency):"—";$("average").textContent=money(list.length?total/list.length:0,t.currency);$("breakdown").innerHTML=sorted.map(([k,v])=>`<div class="break-item"><b>${esc(k)}</b><strong>${money(v,t.currency)}</strong><div class="bar"><i style="width:${total?v/total*100:0}%"></i></div><span class="tiny muted">${total?(v/total*100).toFixed(1):0}% of trip spend</span></div>`).join("")||'<span class="muted tiny">No expenses yet.</span>';$("tripMeta").textContent=`${t.destination||"Destination not set"} · ${list.length} expense entries`;const filter=$("categoryFilter"),old=filter.value,cats=[...new Set(list.map(x=>x.category))].sort();filter.innerHTML='<option value="">All categories</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");filter.value=cats.includes(old)?old:"";const q=$("search").value.toLowerCase();const shown=list.filter(x=>(!filter.value||x.category===filter.value)&&[x.date,x.category,x.location,x.remark,x.vendor,x.notes].join(" ").toLowerCase().includes(q));$("emptyState").classList.toggle("hidden",shown.length>0);$("expenseRows").innerHTML=shown.map(x=>`<tr><td>${esc(x.date||"—")}</td><td><span class="pill">${esc(x.category)}</span></td><td><b>${esc(x.location)}</b></td><td class="amount">${money(x.amount,t.currency)}${x.paid_currency&&x.paid_currency!==t.currency?`<div class="muted">${esc(x.paid_currency)} ${Number(x.original_amount||0).toLocaleString()} · rate ${esc(x.exchange_rate||"—")}</div>`:""}</td><td><div>${esc(x.remark||"")}</div><div class="muted">${esc(x.vendor||"")}</div>${x.notes?`<div class="muted">${esc(x.notes)}</div>`:""}${(()=>{const linked=expenseLinks.filter(a=>a.expense_id===x.id).map(a=>documents.find(d=>d.id===a.document_id)).filter(d=>d&&documentForTraveler(d));return linked.length?`<div class="expense-doc-links">${linked.map(d=>`<button type="button" class="expense-doc-link" data-open-exp-doc="${d.id}" title="Open ${esc(d.title)}">↗ ${esc(d.title)}</button>`).join("")}</div>`:""})()}</td><td><div class="actions"><button class="outline small" data-attach-exp="${x.id}">Manage docs (${expenseLinks.filter(a=>a.expense_id===x.id).length})</button><button class="secondary small" data-edit-exp="${x.id}">Edit</button><button class="danger small" data-del-exp="${x.id}">Delete</button></div></td></tr>`).join("");renderFeatures(t);
 const today=new Date();today.setHours(0,0,0,0);const upcoming=itinerary.filter(x=>x.trip_id===activeTrip).sort((a,b)=>(a.item_date||"").localeCompare(b.item_date||"")||(a.item_time||"").localeCompare(b.item_time||""));const nowKey=(n=>`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`)(new Date()),nowTime=new Date().toTimeString().slice(0,5);const next=upcoming.find(x=>x.item_date>nowKey||(x.item_date===nowKey&&(!x.item_time||(x.end_time||x.item_time)>=nowTime)))||null;
 $("todayEyebrow").textContent=next&&next.item_date===`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`?"TODAY · NEXT UP":"YOUR NEXT STOP";
 $("nextPlan").textContent=next?next.title:(upcoming.length?"Trip complete":"No plans added yet");
 $("nextPlanMeta").textContent=next?[fmtDate(next.item_date),next.item_time,next.location].filter(Boolean).join(" · ")+(next.notes?" — "+next.notes:""):(upcoming.length?"Everything on your itinerary is done. Hope it was a great trip!":"Add your first activity, train or reservation to see it here.");
 const dir=$("todayDirections"),nextMap=next&&(safeWebUrl(next.map_url)||(next.address||next.location?"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(next.address||next.location):""));if(nextMap){dir.classList.remove("hidden");dir.onclick=()=>window.open(nextMap,"_blank","noopener,noreferrer")}else{dir.classList.add("hidden");dir.onclick=null}
 renderNextDocs(next);renderTraveler();const quickDocs=documents.filter(d=>d.trip_id===activeTrip&&documentForTraveler(d)).sort((a,b)=>(b.created_at||"").localeCompare(a.created_at||"")).slice(0,3);$("walletQuick").innerHTML=quickDocs.length?quickDocs.map(d=>`<div class="quick-doc"><span class="doc-symbol">${d.mime_type==="application/pdf"?"PDF":"▧"}</span><span class="doc-info"><b>${esc(d.title)}</b><small>${esc(d.document_type||"Travel document")}</small></span><button type="button" class="doc-open-action" data-preview-doc="${d.id}">Open</button></div>`).join(""):`<div class="muted tiny">No documents for this profile yet. Add your tickets in Wallet or check the full document library.</div>`;
 const packed=packing.filter(x=>x.trip_id===activeTrip),packedCount=packed.filter(x=>x.is_packed).length;$("homeEssentials").innerHTML=packed.length?`<b>${packedCount} of ${packed.length} items ready</b><div class="bar"><i style="width:${packedCount/packed.length*100}%"></i></div><small>${packed.length-packedCount} still to pack</small>`:"No checklist items yet. Add passports, medicines and essentials.";
 $("homeTripStatus").textContent=t.start_date&&t.end_date?`${new Date(t.start_date+"T00:00:00").toLocaleDateString(undefined,{day:"numeric",month:"short"})} – ${new Date(t.end_date+"T00:00:00").toLocaleDateString(undefined,{day:"numeric",month:"short"})}`:"Family trip";
 syncMutationAvailability();window.FTHDocumentImport?.refresh();}
$("tripSelect").onchange=()=>{activeTrip=$("tripSelect").value;render()};$("search").oninput=render;$("categoryFilter").onchange=render;
const modalTriggers=new Map();
function openModal(id){
 const modal=$(id);if(!modal)return;
 modalTriggers.set(id,document.activeElement);modal.classList.add("show");
 requestAnimationFrame(()=>modal.querySelector("input:not([type=hidden]):not(:disabled),select:not(:disabled),textarea:not(:disabled),button:not(:disabled),[href]")?.focus());
}
function closeModal(id){
 const modal=$(id);if(!modal)return;modal.classList.remove("show");
 if(id==="docPreview")$("docPreviewBody").replaceChildren();
 const trigger=modalTriggers.get(id);if(trigger?.isConnected)trigger.focus();modalTriggers.delete(id);
}
document.addEventListener("keydown",event=>{
 if(event.defaultPrevented||!["Tab","Escape"].includes(event.key))return;
 const dialogs=[...document.querySelectorAll(".modal.show,.doc-preview.show,.who-view.show")].sort((a,b)=>Number(getComputedStyle(a).zIndex)-Number(getComputedStyle(b).zIndex));
 const dialog=dialogs.at(-1);if(!dialog)return;
 if(event.key==="Escape"){
  if(dialog.dataset.busy==="true")return;
  event.preventDefault();closeModal(dialog.id);return;
 }
 const focusable=[...dialog.querySelectorAll('button:not(:disabled),[href],input:not([type="hidden"]):not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(el=>el.getClientRects().length);
 const first=focusable[0],last=focusable.at(-1);if(!first)return;
 if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus()}
 else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus()}
});
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>closeModal(b.dataset.close));
$("addTripTop").onclick=()=>openTrip();function openTrip(t=null){$("tripForm").reset();$("tripId").value=t?.id||"";$("tripModalTitle").textContent=t?"Edit trip":"Add a trip";$("tripName").value=t?.name||"";$("tripDestination").value=t?.destination||"";$("tripCurrency").value=t?.currency||"INR";$("tripStart").value=t?.start_date||"";$("tripEnd").value=t?.end_date||"";$("tripDriveUrl").value=t?.drive_folder_url||"";openModal("tripModal")}
$("editTripBtn").onclick=()=>openTrip(trips.find(t=>t.id===activeTrip));$("tripForm").onsubmit=async e=>{e.preventDefault();if(offlineMode)return;const id=$("tripId").value,payload={name:$("tripName").value.trim(),destination:$("tripDestination").value.trim(),currency:$("tripCurrency").value,start_date:$("tripStart").value||null,end_date:$("tripEnd").value||null,drive_folder_url:$("tripDriveUrl").value.trim()};if(payload.drive_folder_url){let u;try{u=new URL(payload.drive_folder_url)}catch{notify("Enter a valid Google Drive folder URL.");return}if(u.protocol!=="https:"||!["drive.google.com","docs.google.com"].includes(u.hostname)){notify("Use a Google Drive or Google Docs HTTPS link.");return}}try{const result=id?await sb.from("trips").update(payload).eq("id",id):await sb.from("trips").insert(payload).select().single();if(result.error)throw result.error;if(!id)activeTrip=result.data.id;closeModal("tripModal");await loadAll();notify(id?"Trip updated.":"Trip created.")}catch(err){notify(err.message)}};
$("addExpenseTop").onclick=$("addExpenseBtn").onclick=()=>openExpense();function openExpense(x=null){$("expenseForm").reset();$("expenseId").value=x?.id||"";$("expenseModalTitle").textContent=x?"Edit expense":"Add expense";$("expenseDate").value=x?.date||"";$("expenseCategory").value=x?.category||"Hotel";$("expenseLocation").value=x?.location||"";$("expenseAmount").value=x?.original_amount??x?.amount??"";$("expensePaidCurrency").value=x?.paid_currency||trips.find(t=>t.id===activeTrip)?.currency||"INR";$("expenseRate").value=x?.exchange_rate??1;$("expenseRemark").value=x?.remark||"";$("expenseVendor").value=x?.vendor||"";$("expenseNotes").value=x?.notes||"";openModal("expenseModal")}
$("expenseForm").onsubmit=async e=>{e.preventDefault();if(offlineMode)return;const id=$("expenseId").value,paidCurrency=$("expensePaidCurrency").value,rate=Number($("expenseRate").value||1),original=Number($("expenseAmount").value),payload={trip_id:activeTrip,date:$("expenseDate").value.trim(),category:$("expenseCategory").value,location:$("expenseLocation").value.trim(),amount:original*rate,original_amount:original,paid_currency:paidCurrency,exchange_rate:rate,remark:$("expenseRemark").value.trim(),vendor:$("expenseVendor").value.trim(),notes:$("expenseNotes").value.trim()};try{const result=id?await sb.from("expenses").update(payload).eq("id",id):await sb.from("expenses").insert(payload);if(result.error)throw result.error;closeModal("expenseModal");await loadAll();notify(id?"Expense updated.":"Expense added.")}catch(err){notify(err.message)}};
$("expenseRows").onclick=async e=>{const openDoc=e.target.closest("[data-open-exp-doc]"),attach=e.target.closest("[data-attach-exp]"),edit=e.target.closest("[data-edit-exp]"),del=e.target.closest("[data-del-exp]");if(openDoc){openDocumentPreview(openDoc.dataset.openExpDoc);return}if(attach){openExpenseDocuments(attach.dataset.attachExp);return}if(edit){openExpense(expenses.find(x=>x.id===edit.dataset.editExp));return}if(del&&!offlineMode&&confirm("Delete this expense?")){const {error}=await sb.from("expenses").delete().eq("id",del.dataset.delExp);if(error)notify(error.message);else{await loadAll();notify("Expense deleted.")}}};

let pendingExpenseDocIds=new Set();
async function openDocumentPreview(docId){
 const doc=documents.find(x=>x.id===docId&&x.trip_id===activeTrip);if(!doc)return;
 if(doc.url&&!doc.storage_path){const url=safeWebUrl(doc.url);if(url)window.open(url,"_blank","noopener,noreferrer");else notify("This document has an invalid external link.");return;}
 if(!doc.storage_path){notify("No file or external link is available for this document.");return;}
 try{const {data,error}=await sb.storage.from("trip-documents").createSignedUrl(doc.storage_path,300);if(error)throw error;
  $("docPreviewTitle").textContent=doc.title;$("docPreviewOpen").href=data.signedUrl;const body=$("docPreviewBody");body.innerHTML="";
  if(doc.mime_type==="application/pdf"){const frame=document.createElement("iframe");frame.title=doc.title;frame.src=data.signedUrl;body.appendChild(frame);}
  else if(["image/jpeg","image/png","image/webp"].includes(doc.mime_type)){const img=document.createElement("img");img.alt=doc.title;img.src=data.signedUrl;body.appendChild(img);}
  else{window.open(data.signedUrl,"_blank","noopener");return;}
  openModal("docPreview");
 }catch(err){notify("Could not open document: "+err.message);}
}
async function openExpenseDocuments(expenseId){activeExpenseForDocs=expenseId;pendingExpenseDocIds=new Set(expenseLinks.filter(x=>x.expense_id===expenseId).map(x=>x.document_id));const docs=documents.filter(d=>d.trip_id===activeTrip);$("expenseDocsChoices").innerHTML=docs.length?docs.map(d=>`<div class="feature-row doc-choice"><span class="doc-choice-title"><b>${esc(d.title)}</b><small>${esc(d.document_type)} · ${esc(d.original_filename||"External link")}</small></span><button type="button" class="doc-open-action" data-exp-doc-preview="${d.id}">Open ↗</button><input aria-label="Attach ${esc(d.title)}" type="checkbox" data-exp-doc="${d.id}" ${pendingExpenseDocIds.has(d.id)?"checked":""}></div>`).join(""):'<div class="empty">No documents yet. Upload them in Travel Wallet first.</div>';$("expenseDocsChoices").querySelectorAll("[data-exp-doc]").forEach(c=>c.onchange=()=>{c.checked?pendingExpenseDocIds.add(c.dataset.expDoc):pendingExpenseDocIds.delete(c.dataset.expDoc)});$("expenseDocsChoices").onclick=e=>{const b=e.target.closest("[data-exp-doc-preview]");if(b)openDocumentPreview(b.dataset.expDocPreview)};openModal("expenseDocsModal");}
const uploadFromExpenseButton=$("uploadFromExpense");
if(uploadFromExpenseButton)uploadFromExpenseButton.onclick=()=>{closeModal("expenseDocsModal");showTab("documents");notify("Upload the file in Travel Wallet, then attach it to this expense.")};
const saveExpenseDocsButton=$("saveExpenseDocs");
if(saveExpenseDocsButton)saveExpenseDocsButton.onclick=async()=>{if(!activeExpenseForDocs||offlineMode)return;try{const existing=expenseLinks.filter(x=>x.expense_id===activeExpenseForDocs);const remove=existing.filter(x=>!pendingExpenseDocIds.has(x.document_id)).map(x=>x.id);if(remove.length){const r=await sb.from("expense_document_links").delete().in("id",remove);if(r.error)throw r.error;}const add=[...pendingExpenseDocIds].filter(id=>!existing.some(x=>x.document_id===id)).map(document_id=>({expense_id:activeExpenseForDocs,document_id}));if(add.length){const r=await sb.from("expense_document_links").insert(add);if(r.error)throw r.error;}closeModal("expenseDocsModal");await loadAll(true);notify("Expense documents updated.");}catch(err){notify("Could not save attachments: "+err.message)}};

function renderFeatures(t){
 const its=itinerary.filter(x=>x.trip_id===activeTrip),packs=packing.filter(x=>x.trip_id===activeTrip),docs=documents.filter(x=>x.trip_id===activeTrip);
 renderItinerary();
 $("packingProgress").textContent=`${packs.filter(x=>x.is_packed).length}/${packs.length} packed`;
 $("packingList").innerHTML=packs.length?packs.map(x=>`<div class="feature-row"><label class="check-row"><input type="checkbox" data-pack-toggle="${x.id}" ${x.is_packed?"checked":""}><span><b style="${x.is_packed?"text-decoration:line-through;color:#899":" "}">${esc(x.item)}</b><small>${esc(x.category)}${x.assigned_to?" · "+esc(x.assigned_to):""}</small></span></label><div class="row-actions"><button class="danger" data-del-pack="${x.id}">Delete</button></div></div>`).join(""):'<div class="empty">Your packing list is empty.</div>';
 const q=($("docSearch")?.value||"").trim().toLowerCase(),cat=$("docFilter")?.value||"";
 const personalDocs=docs.filter(d=>documentForTraveler(d));
 const visibleDocs=personalDocs.filter(x=>(!cat||x.document_type===cat)&&[x.title,x.document_type,x.reference,x.notes,x.original_filename].join(" ").toLowerCase().includes(q));
 $("docCountBadge").textContent=`${personalDocs.length} ${personalDocs.length===1?"document":"documents"}`;
 $("walletViewTitle").textContent=activeTraveler?`${whoLabel()||"Your profile"}’s documents`:"Shared documents";
 $("walletViewNote").textContent=activeTraveler?"For you and everyone in the trip. Manage all travellers’ documents in the library above.":"Showing documents shared with everyone. Choose a profile to see your personal documents too.";
 $("walletProfileBtn").textContent=activeTraveler?"Switch profile":"Choose profile";
 $("walletResultCount").textContent=`${visibleDocs.length} of ${personalDocs.length} ${personalDocs.length===1?"document":"documents"}${q||cat?" match your filters":" for this profile"}`;
 renderDocumentList($("documentsList"),visibleDocs,q||cat?"No matching documents. Try another search or category.":"No documents for this profile yet. Upload a document or open the library to update who a document is for.");
 renderAllDocs();
 const itSel=$("docItinerary"),oldIt=itSel.value;itSel.innerHTML='<option value="">Whole trip (not linked to an activity)</option>'+its.map(x=>`<option value="${x.id}">${esc(x.item_date)} · ${esc(x.title)}</option>`).join("");if(its.some(x=>x.id===oldIt))itSel.value=oldIt;renderDocTravelers();
}
function showTab(tab){if(!["overview","itinerary","documents","packing","expenses"].includes(tab))return;document.querySelector(".stats").hidden=!["overview","expenses"].includes(tab);document.querySelectorAll("[data-tab]").forEach(x=>{x.classList.toggle("active",x.dataset.tab===tab);x.setAttribute("aria-current",x.dataset.tab===tab?"page":"false")});document.querySelectorAll(".feature-panel").forEach(x=>x.hidden=x.id!==tab+"Panel");window.scrollTo({top:0,behavior:"smooth"});}
// Install navigation before optional feature handlers so one missing optional
// element can never prevent the primary navigation from being wired.
if(!window.__fthNavigationHandlerInstalled){
 const fthNavigationHandler=event=>{
  const target=event.target instanceof Element?event.target:null;
  const tabButton=target?.closest("[data-tab]");
  if(tabButton){event.preventDefault();showTab(tabButton.dataset.tab);return;}
  const gotoButton=target?.closest("[data-goto]");
  if(gotoButton){event.preventDefault();showTab(gotoButton.dataset.goto);}
 };
 document.addEventListener("click",fthNavigationHandler,true);
 window.__fthNavigationHandlerInstalled=true;
 window.__fthNavigationHandler=fthNavigationHandler;
}
$("packingForm").onsubmit=async e=>{e.preventDefault();if(offlineMode)return;const {error}=await sb.from("packing_items").insert({trip_id:activeTrip,item:$("packItem").value.trim(),assigned_to:$("packOwner").value.trim(),category:$("packCategory").value});if(error)notify(error.message);else{$("packingForm").reset();await loadAll(true)}};
const supportedDocTypes=new Set(["application/pdf","image/jpeg","image/png","image/webp"]);
let folderFiles=[];
function documentMime(file){
 return supportedDocTypes.has(file.type)?file.type:({pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp"}[file.name.split(".").pop().toLowerCase()]||"");
}
function guessDocumentType(filename){
 const name=filename.toLowerCase();
 if(/visa|passport/.test(name))return "Visa";
 if(/insurance|policy/.test(name))return "Insurance";
 if(/hotel|stay|check.?in|accommodation|agoda|booking.com/.test(name))return "Hotel";
 if(/train|rail|bus|transfer|transport/.test(name))return "Transport";
 if(/flight|boarding|airline|airways/.test(name))return "Flight";
 if(/ticket|attraction|museum|disney|universal|skytree|tour|cruise/.test(name))return "Attraction";
 return "Other";
}
async function uploadTripDocument(file,tripId,metadata){
 const mime=documentMime(file);
 if(!mime||file.size>20*1024*1024)throw new Error("Choose a PDF, JPG, PNG or WebP file up to 20 MB.");
 const id=crypto.randomUUID(),safeName=file.name.normalize("NFKD").replace(/[^\w.-]+/g,"_").slice(-120)||"document";
 const path=`${tripId}/${id}/${safeName}`;
 const up=await sb.storage.from("trip-documents").upload(path,file,{contentType:mime,upsert:false});
 if(up.error)throw up.error;
 const row={id,trip_id:tripId,url:null,storage_path:path,original_filename:file.name,mime_type:mime,file_size:file.size,uploaded_by:user.id,...metadata};
 const result=await sb.from("trip_documents").insert(row);
 if(result.error){await sb.storage.from("trip-documents").remove([path]);throw result.error}
 return row;
}
$("documentForm").onsubmit=async event=>{
 event.preventDefault();if(offlineMode||documentUploadBusy)return;
 const file=$("docFile").files[0],tripId=activeTrip,title=$("docTitle").value.trim();
 if(!file||!title)return notify("Choose a file and enter its document name.");
 const metadata={title,document_type:$("docType").value,reference:$("docRef").value.trim(),itinerary_item_id:$("docItinerary").value||null,notes:$("docNotes").value.trim(),...selectedTravelers()};
 documentUploadBusy=true;syncMutationAvailability();$("docUploadBtn").textContent="Uploading…";
 try{
  await uploadTripDocument(file,tripId,metadata);
  $("docTitle").value="";$("docFile").value="";$("docRef").value="";$("docNotes").value="";
  await loadAll(true);notify("Document uploaded. Build your itinerary from Wallet, or link it to an existing activity.");
 }catch(error){notify("Upload failed: "+(error.message||"Please try again."))}
 finally{documentUploadBusy=false;$("docUploadBtn").textContent="＋ Upload document";syncMutationAvailability()}
};
$("docFolder").onchange=()=>{
 const selected=[...($("docFolder").files||[])];
 folderFiles=selected.filter(file=>documentMime(file)&&file.size<=20*1024*1024);
 const skipped=selected.length-folderFiles.length;
 $("folderUploadSummary").textContent=selected.length?`${folderFiles.length} files ready${skipped?` · ${skipped} skipped (unsupported format or over 20 MB)`:""}. Categories are suggested from filenames; you can change them after upload.`:"No folder selected.";
 syncMutationAvailability();
};
$("docFolderUploadBtn").onclick=async()=>{
 if(offlineMode||documentUploadBusy||!folderFiles.length)return;
 const files=[...folderFiles],tripId=activeTrip,travelers=selectedTravelers(),button=$("docFolderUploadBtn"),failed=[];
 documentUploadBusy=true;syncMutationAvailability();let success=0;
 try{
  for(let index=0;index<files.length;index++){
   const file=files[index],relativePath=file.webkitRelativePath||file.name;
   button.textContent=`Uploading ${index+1} of ${files.length}…`;
   $("folderUploadSummary").textContent=`${success} uploaded · processing ${relativePath}`;
   try{
    await uploadTripDocument(file,tripId,{title:file.name.replace(/\.[^.]+$/,""),document_type:guessDocumentType(relativePath),reference:"",itinerary_item_id:null,notes:`Folder: ${relativePath}`,...travelers});success++;
   }catch(error){failed.push({file,error:error.message||"Upload failed"})}
  }
  folderFiles=failed.map(item=>item.file);
  if(!failed.length)$("docFolder").value="";
  $("folderUploadSummary").textContent=`${success} uploaded${failed.length?` · ${failed.length} failed. Retry uploads only the failed files. First error: ${failed[0].error}`:". Your documents are ready to build an itinerary."}`;
  await loadAll(true);notify(failed.length?`${success} uploaded; ${failed.length} failed. Retry the remaining files.`:`${success} documents uploaded. Choose Build from documents to review your itinerary.`);
 }finally{documentUploadBusy=false;button.textContent=folderFiles.length?"Retry failed files":"＋ Upload supported files";syncMutationAvailability()}
};
$("packingList").onclick=async e=>{const b=e.target.closest("[data-del-pack]");if(b&&!offlineMode&&confirm("Delete this packing item?")){const {error}=await sb.from("packing_items").delete().eq("id",b.dataset.delPack);if(error)notify(error.message);else await loadAll(true)}};
$("packingList").onchange=async e=>{const b=e.target.closest("[data-pack-toggle]");if(b&&!offlineMode){const {error}=await sb.from("packing_items").update({is_packed:b.checked}).eq("id",b.dataset.packToggle);if(error)notify(error.message);else await loadAll(true)}};
$("documentsList").onclick=async e=>{
 const preview=e.target.closest("[data-preview-doc]"),del=e.target.closest("[data-del-doc]");
 if(preview){await openDocumentPreview(preview.dataset.previewDoc);return;}
 if(del&&!offlineMode&&confirm("Delete this document and its uploaded file?")){
  const doc=documents.find(x=>x.id===del.dataset.delDoc);
  try{
   if(doc?.storage_path){const rm=await sb.storage.from("trip-documents").remove([doc.storage_path]);if(rm.error)throw rm.error;}
   const {error}=await sb.from("trip_documents").delete().eq("id",del.dataset.delDoc).eq("trip_id",activeTrip);if(error)throw error;
   await loadAll(true);notify("Document deleted.");
  }catch(err){notify("Delete failed: "+err.message);}
 }
};
document.addEventListener("click",e=>{const b=e.target.closest("[data-preview-doc]");if(b&&!$("documentsList").contains(b))openDocumentPreview(b.dataset.previewDoc);});
$("docPreviewClose").onclick=()=>closeModal("docPreview");
$("docPreview").onclick=e=>{if(e.target.id==="docPreview")closeModal("docPreview")};
$("pdfBtn").onclick=()=>{const t=trips.find(x=>x.id===activeTrip);document.title=(t?.name||"Trip")+" - Family Travel Report";window.print()};
$("excelBtn").onclick=()=>{const t=trips.find(x=>x.id===activeTrip),rows=expenses.filter(x=>x.trip_id===activeTrip);const data=[["Date","Category","Item","Original amount","Paid currency","Exchange rate","Trip currency amount","Vendor","Remark","Notes"],...rows.map(x=>[x.date,x.category,x.location,x.original_amount??x.amount,x.paid_currency||t.currency,x.exchange_rate||1,x.amount,x.vendor,x.remark,x.notes])];if(window.XLSX){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(data),"Expenses");const plan=[["Date","Start time","End time","Activity type","Activity","Location","Address","Map link","Notes"],...itinerary.filter(x=>x.trip_id===activeTrip).map(x=>[x.item_date,x.item_time,x.end_time,x.activity_type,x.title,x.location,x.address,x.map_url,x.notes])];XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(plan),"Itinerary");const pack=[["Item","Category","Assigned to","Packed"],...packing.filter(x=>x.trip_id===activeTrip).map(x=>[x.item,x.category,x.assigned_to,x.is_packed?"Yes":"No"])];XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(pack),"Packing");const docs=[["Document","Type","Original filename","Reference","Notes"],...documents.filter(x=>x.trip_id===activeTrip).map(x=>[x.title,x.document_type,x.original_filename||"",x.reference,x.notes||""])];XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(docs),"Documents");XLSX.writeFile(wb,(t.name||"trip").replace(/[^a-z0-9-_ ]/gi,"")+".xlsx")}else notify("Excel export library unavailable. Check your internet connection.")};
window.addEventListener("online",()=>{if(sb&&user)loadAll(true)});window.addEventListener("offline",()=>{if($("syncStatus"))$("syncStatus").textContent="Offline · cached data will be available"});
$("exportBtn").onclick=()=>{
 const trip=trips.find(x=>x.id===activeTrip);if(!trip)return;
 const tripExpenses=expenses.filter(x=>x.trip_id===activeTrip),ids=new Set(tripExpenses.map(x=>x.id));
 const backup={version:2,exported_at:new Date().toISOString(),note:"Document metadata is included. Original files remain in your private Travel Wallet storage.",trip,expenses:tripExpenses,itinerary:itinerary.filter(x=>x.trip_id===activeTrip),packing:packing.filter(x=>x.trip_id===activeTrip),documents:documents.filter(x=>x.trip_id===activeTrip),expense_document_links:expenseLinks.filter(x=>ids.has(x.expense_id)),travelers:members};
 downloadFile((trip.name||"trip").toLowerCase().replace(/[^a-z0-9]+/g,"-")+".json",JSON.stringify(backup,null,2),"application/json");
};
function downloadFile(name,data,type){const a=document.createElement("a"),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}))}
/* ---- v7: traveller profiles, next-stop tickets, collapsible itinerary form, Escape to close ---- */
function whoLabel(){return members.find(m=>m.id===activeTraveler)?.label||localStorage.getItem("active_traveler_label")||""}
const avatarUrls=new Map(),avatarRequests=new Set(),avatarBusy=new Set();
let profilePhotoTarget="";
function profileAvatar(member){
 const initial=(member?.label||"?").trim().charAt(0).toUpperCase(),cached=member&&avatarUrls.get(member.id);
 const url=cached?.path===member?.avatar_path&&cached.expires>Date.now()?cached.url:"";
 return `<span class="profile-avatar" aria-hidden="true" data-avatar-member="${esc(member?.id||"")}"><span>${esc(initial)}</span>${url?`<img src="${esc(url)}" alt="">`:""}</span>`;
}
function renderTraveler(){const l=whoLabel(),member=members.find(m=>m.id===activeTraveler);$("whoBtn").innerHTML=`${member?profileAvatar(member):"👤"}<span>${esc(l||"Choose profile")} ▾</span>`;const h=document.querySelector(".home-intro h2");if(h)h.textContent=l?`${l}'s trip, at a glance`:"Your trip, at a glance";if($("whoView").classList.contains("show"))renderWhoList();refreshProfilePictures()}
function setTraveler(id){activeTraveler=id||"";const m=members.find(x=>x.id===id);localStorage.setItem("active_traveler",activeTraveler);localStorage.setItem("active_traveler_label",m?.label||"");$("whoView").classList.remove("show");render()}
function renderWhoList(){
 $("whoList").innerHTML=members.map(m=>`<div class="who-profile"><button type="button" class="who-chip${m.id===activeTraveler?" active":""}" data-who="${esc(m.id)}" aria-pressed="${m.id===activeTraveler}">${profileAvatar(m)}<b>${esc(m.label)}</b></button><div class="who-photo-actions"><button type="button" class="outline small" data-avatar-upload="${esc(m.id)}" aria-label="${m.avatar_path?"Change":"Add"} picture for ${esc(m.label)}" ${offlineMode||avatarBusy.has(m.id)?"disabled":""}>${avatarBusy.has(m.id)?"Saving…":m.avatar_path?"Change picture":"Add picture"}</button>${m.avatar_path?`<button type="button" class="outline small" data-avatar-remove="${esc(m.id)}" aria-label="Remove picture for ${esc(m.label)}" ${offlineMode||avatarBusy.has(m.id)?"disabled":""}>Remove</button>`:""}</div></div>`).join("")||'<p class="muted">Add the first traveller below.</p>';
 $("whoAdd").querySelectorAll("input,button").forEach(control=>control.disabled=offlineMode);
 refreshProfilePictures();
}
function showWho(){renderWhoList();$("profilePhotoStatus").textContent="";$("whoView").classList.add("show");$("whoList").querySelector("button")?.focus()}
async function refreshProfilePictures(){
 if(!sb||offlineMode)return;
 await Promise.all(members.filter(m=>m.avatar_path).map(async member=>{
  const key=`${member.id}:${member.avatar_path}`,cached=avatarUrls.get(member.id);
  if(cached?.path===member.avatar_path&&cached.expires>Date.now()||avatarRequests.has(key))return;
  avatarRequests.add(key);
  try{
   const {data,error}=await sb.storage.from("family-avatars").createSignedUrl(member.avatar_path,3600);
   if(error||!data?.signedUrl)return;
   if(!members.some(m=>m.id===member.id&&m.avatar_path===member.avatar_path))return;
   avatarUrls.set(member.id,{path:member.avatar_path,url:data.signedUrl,expires:Date.now()+3500000});
   document.querySelectorAll("[data-avatar-member]").forEach(avatar=>{if(avatar.dataset.avatarMember===member.id){avatar.querySelector("img")?.remove();const img=document.createElement("img");img.alt="";img.src=data.signedUrl;avatar.appendChild(img)}});
  }catch{/* Keep the initial when a picture is unavailable. */}
  finally{avatarRequests.delete(key)}
 }));
}
document.addEventListener("error",event=>{if(event.target.matches?.(".profile-avatar img"))event.target.remove()},true);
async function profilePhotoBlob(file){
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)throw new Error("Choose a JPG, PNG or WebP picture up to 5 MB.");
 let image;
 try{image=await createImageBitmap(file,{imageOrientation:"from-image"})}catch{throw new Error("This picture could not be opened. Try another JPG, PNG or WebP file.")}
 try{
  const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
  const ctx=canvas.getContext("2d"),side=Math.min(image.width,image.height);
  ctx.fillStyle="#ffffff";ctx.fillRect(0,0,256,256);
  ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,256,256);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.85));
  if(!blob)throw new Error("Could not prepare the picture. Try another file.");
  return blob;
 }finally{image.close()}
}
async function saveProfilePicture(memberId,file=null){
 if(offlineMode)return notify("Reconnect before changing profile pictures.");
 const member=members.find(m=>m.id===memberId);if(!member||avatarBusy.has(memberId))return;
 avatarBusy.add(memberId);renderWhoList();$("profilePhotoStatus").textContent=file?"Saving picture…":"Removing picture…";
 let uploadedPath="",saved=false;
 try{
  if(file){const blob=await profilePhotoBlob(file);uploadedPath=`${memberId}/${crypto.randomUUID()}.jpg`;const result=await sb.storage.from("family-avatars").upload(uploadedPath,blob,{contentType:"image/jpeg",upsert:false});if(result.error)throw result.error}
  let query=sb.from("family_members").update({avatar_path:uploadedPath||null}).eq("id",memberId);
  query=member.avatar_path?query.eq("avatar_path",member.avatar_path):query.is("avatar_path",null);
  const result=await query.select("id").single();if(result.error)throw result.error;
  if(!result.data)throw new Error("This profile changed. Reopen the profile chooser and try again.");
  saved=true;avatarUrls.delete(memberId);
  if(member.avatar_path)await sb.storage.from("family-avatars").remove([member.avatar_path]).catch(()=>{});
  await loadAll(true);
  $("profilePhotoStatus").textContent=file?`Picture saved for ${member.label}.`:`Picture removed for ${member.label}.`;
 }catch(error){
  if(uploadedPath&&!saved)await sb.storage.from("family-avatars").remove([uploadedPath]).catch(()=>{});
  const setup=/avatar_path|bucket.*not found/i.test(error.message||"");
  $("profilePhotoStatus").textContent=setup?"Profile pictures need a database update. Run supabase-profile-pictures-migration.sql in Supabase, then try again.":"Could not save picture: "+(error.message||"Please try again.");
 }finally{avatarBusy.delete(memberId);renderWhoList()}
}
$("profilePhotoFile").onchange=event=>{const file=event.target.files[0],memberId=profilePhotoTarget;event.target.value="";if(file&&memberId)saveProfilePicture(memberId,file)};
function initTraveler(){const p=new URLSearchParams(location.search),w=(p.get("who")||"").toLowerCase(),hit=w&&members.find(m=>m.label.toLowerCase()===w||m.id===w);if(hit)setTraveler(hit.id);else if(!activeTraveler&&!localStorage.getItem("active_traveler_skip"))showWho();if(p.get("go")==="next"&&!goHandled){goHandled=true;setTimeout(()=>document.querySelector("#nextDocs [data-preview-doc]")?.click(),400)}}
$("whoList").onclick=e=>{
 const upload=e.target.closest("[data-avatar-upload]"),remove=e.target.closest("[data-avatar-remove]"),profile=e.target.closest("[data-who]");
 if(upload){if(offlineMode||avatarBusy.has(upload.dataset.avatarUpload))return;profilePhotoTarget=upload.dataset.avatarUpload;$("profilePhotoFile").click()}
 else if(remove)saveProfilePicture(remove.dataset.avatarRemove);
 else if(profile)setTraveler(profile.dataset.who);
};
$("whoBtn").onclick=showWho;
$("whoSkip").onclick=()=>{localStorage.setItem("active_traveler_skip","1");$("whoView").classList.remove("show")};
$("whoAdd").onsubmit=async e=>{e.preventDefault();if(offlineMode)return;const label=$("whoName").value.trim();if(!label)return;const {error}=await sb.from("family_members").insert({label,sort_order:members.length});if(error)return notify("Could not add "+label+": "+error.message+". Run supabase-profiles-migration.sql in Supabase first.");$("whoName").value="";await loadAll(true);showWho()};
function documentForTraveler(doc,travelerId=activeTraveler){return !(doc.traveler_ids||[]).length||!!travelerId&&(doc.traveler_ids||[]).includes(travelerId)}
function renderNextDocs(next){const box=$("nextDocs");if(!box)return;const tripDocs=documents.filter(d=>d.trip_id===activeTrip&&documentForTraveler(d));const docs=next?tripDocs.filter(d=>d.itinerary_item_id===next.id):[];box.innerHTML=docs.length?docs.map(d=>`<button type="button" data-preview-doc="${d.id}">📄 ${esc(d.title)}</button>`).join(""):(next&&tripDocs.length?'<button type="button" class="ghost" data-goto="documents">📎 Link a ticket</button>':"")}
function travelerPicker(ids=[],docId=""){
 const everyone=!ids.length;
 return `<div class="traveler-picker" role="group" aria-label="Who is this for?" data-traveler-ids="${esc(JSON.stringify(ids))}" ${docId?`data-traveler-doc="${esc(docId)}"`:""}>
  <div class="traveler-picker-head"><b>Who is this for?</b>${members.length?`<button type="button" class="outline small" data-select-all-travelers ${offlineMode?"disabled":""}>Select all people</button>`:""}</div>
  <div class="traveler-options">${members.map(m=>`<label class="check-row"><input type="checkbox" data-traveler-option value="${esc(m.id)}" ${everyone||ids.includes(m.id)?"checked":""} ${offlineMode?"disabled":""}>${esc(m.label)}</label>`).join("")}</div>
  <p class="traveler-selection-note">${everyone?"Everyone · shared with all travellers.":`${ids.length} ${ids.length===1?"person":"people"} selected.`}</p>
 </div>`;
}
function renderDocTravelers(){const box=$("docTravelers");if(!box)return;const ids=JSON.parse(box.querySelector(".traveler-picker")?.dataset.travelerIds||"[]");box.innerHTML=travelerPicker(ids)}
function selectedTravelers(){return {traveler_ids:JSON.parse($("docTravelers").querySelector(".traveler-picker")?.dataset.travelerIds||"[]")}}
async function updateTravelerPicker(picker,selectAll=false){
 if(offlineMode)return notify("Reconnect before changing documents.");
 const options=[...picker.querySelectorAll("[data-traveler-option]")];
 if(selectAll)options.forEach(input=>input.checked=true);
 let ids=options.filter(input=>input.checked).map(input=>input.value);
 if(!selectAll&&!ids.length){options.forEach(input=>input.checked=!JSON.parse(picker.dataset.travelerIds).length||JSON.parse(picker.dataset.travelerIds).includes(input.value));return notify("Select at least one person, or use Select all people to share with everyone.")}
 // Keep assignments to any unavailable profiles when editing a partial selection.
 const unknown=JSON.parse(picker.dataset.travelerIds).filter(id=>!members.some(m=>m.id===id));
 ids=selectAll||ids.length===options.length?[]:[...ids,...unknown];
 picker.dataset.travelerIds=JSON.stringify(ids);
 picker.querySelector(".traveler-selection-note").textContent=ids.length?`${ids.length} ${ids.length===1?"person":"people"} selected.`:"Everyone · shared with all travellers.";
 if(!picker.dataset.travelerDoc)return;
 picker.querySelectorAll("input,button").forEach(control=>control.disabled=true);
 try{await saveDocPatch(picker.dataset.travelerDoc,{traveler_ids:ids});notify(ids.length?"People updated for this document.":"Document shared with everyone.")}
 catch(error){notify("Could not save people: "+error.message);await loadAll(true)}
 finally{picker.querySelectorAll("input,button").forEach(control=>control.disabled=offlineMode)}
}
document.addEventListener("click",event=>{const button=event.target.closest("[data-select-all-travelers]");if(button)updateTravelerPicker(button.closest(".traveler-picker"),true)});
document.addEventListener("change",event=>{const input=event.target.closest("[data-traveler-option]");if(input)updateTravelerPicker(input.closest(".traveler-picker"))});
function travelerText(d){if(!(d.traveler_ids||[]).length)return "Everyone";return d.traveler_ids.map(id=>members.find(m=>m.id===id)?.label||"Traveller").join(", ")}
function docTagEditor(d){const its=itinerary.filter(x=>x.trip_id===activeTrip).sort((a,b)=>(a.item_date||"").localeCompare(b.item_date||""));return `<div class="doc-tag no-print"><label class="tiny">Shown on stop <select data-link-doc="${d.id}" aria-label="Show ${esc(d.title)} on stop"><option value="">Not linked</option>${its.map(x=>`<option value="${x.id}" ${x.id===d.itinerary_item_id?"selected":""}>${esc(fmtDate(x.item_date))} · ${esc(x.title)}</option>`).join("")}</select></label><label class="tiny">Category <select class="doc-category-select" data-doc-category="${d.id}" aria-label="Category for ${esc(d.title)}">${["Flight","Hotel","Attraction","Visa","Insurance","Transport","Other"].map(c=>`<option ${c===(d.document_type||"Other")?"selected":""}>${c}</option>`).join("")}</select></label>${travelerPicker(d.traveler_ids||[],d.id)}</div>`}
function renderDocumentList(box,docs,emptyText){
 const open=new Set([...box.querySelectorAll(".document-manage[open]")].map(details=>details.closest(".document-card").dataset.documentId));
 box.innerHTML=docs.length?docs.map(documentCard).join(""):`<div class="empty">${esc(emptyText)}</div>`;
 box.querySelectorAll(".document-card").forEach(card=>{if(open.has(card.dataset.documentId))card.querySelector(".document-manage").open=true});
 box.querySelectorAll(".document-manage input,.document-manage select,.document-manage textarea,.document-manage button").forEach(control=>control.disabled=offlineMode);
}
function documentCard(x){
 const linked=itinerary.find(i=>i.id===x.itinerary_item_id&&i.trip_id===activeTrip);
 const category=["Flight","Hotel","Attraction","Visa","Insurance","Transport"].includes(x.document_type)?x.document_type:"Other";
 return `<article class="feature-row document-card" data-document-id="${esc(x.id)}" data-category="${category}"><div class="document-card-main" style="min-width:0;flex:1">
  <div class="document-card-head"><b>${esc(x.title)}</b><span class="pill">${esc(x.document_type||"Other")}</span></div>
  <small>${esc(x.original_filename||"External link")}${x.file_size?" · "+(Number(x.file_size)/1024/1024).toFixed(1)+" MB":""}</small>
  <div class="document-audience">For: ${esc(travelerText(x))}</div>
  ${x.reference?`<small>Booking ref: ${esc(x.reference)}</small>`:""}
  <small>${linked?"Linked to "+esc(fmtDate(linked.item_date))+" · "+esc(linked.title):"Not linked to an activity"}</small>
  ${x.notes?`<small>${esc(x.notes)}</small>`:""}
  <div class="document-card-actions"><button type="button" class="outline small" data-preview-doc="${x.id}">${x.storage_path?"Open document":"Open external document ↗"}</button></div>
  <details class="document-manage no-print"><summary>Manage document</summary>
   <div class="doc-tag">
    <label class="it-field"><span>Document name</span><input data-doc-title="${x.id}" value="${esc(x.title)}" required></label>
    <label class="it-field"><span>Booking reference</span><input data-doc-ref="${x.id}" value="${esc(x.reference||"")}"></label>
    <label class="it-field"><span>Notes</span><textarea data-doc-notes="${x.id}" rows="2">${esc(x.notes||"")}</textarea></label>
    <button type="button" class="outline small" data-save-doc="${x.id}" ${offlineMode?"disabled":""}>Save document details</button>
   </div>${docTagEditor(x)}
   <button type="button" class="danger small" data-del-doc="${x.id}" ${offlineMode?"disabled":""}>Delete document</button>
  </details>
 </div></article>`;
}
function renderAllDocs(){const box=$("allDocsList");if(!box)return;const q=($("allDocsSearch")?.value||"").trim().toLowerCase(),cat=$("allDocsFilter")?.value||"",who=$("allDocsTraveler")?.value||"";const all=documents.filter(d=>d.trip_id===activeTrip).filter(d=>(!cat||d.document_type===cat)&&(!who||documentForTraveler(d,who))&&[d.title,d.document_type,d.reference,d.notes,d.original_filename].join(" ").toLowerCase().includes(q)).sort((a,b)=>(a.title||"").localeCompare(b.title||""));renderDocumentList(box,all,"No documents found. Try clearing a filter.");}
$("openAllDocs").onclick=()=>{const sel=$("allDocsTraveler");sel.innerHTML='<option value="">All travellers</option>'+members.map(m=>`<option value="${m.id}">${esc(m.label)}</option>`).join("");$("allDocsSearch").value="";$("allDocsFilter").value="";renderAllDocs();openModal("allDocsModal")};
$("walletProfileBtn").onclick=showWho;
["allDocsSearch","allDocsFilter","allDocsTraveler"].forEach(id=>$(id).addEventListener("input",renderAllDocs));
["docSearch","docFilter"].forEach(id=>$(id).addEventListener("input",()=>{const t=trips.find(x=>x.id===activeTrip);if(t)renderFeatures(t)}));
async function saveDocPatch(id,patch){
 if(offlineMode)throw new Error("Reconnect before changing documents.");
 if(!documents.some(d=>d.id===id&&d.trip_id===activeTrip))throw new Error("This document is no longer in the selected trip.");
 const {data,error}=await sb.from("trip_documents").update(patch).eq("id",id).eq("trip_id",activeTrip).select("id").single();
 if(error)throw error;if(!data)throw new Error("No document row was updated.");await loadAll(true);
}
document.addEventListener("click",async event=>{
 const button=event.target.closest("[data-save-doc]");if(!button)return;
 const card=button.closest(".document-card"),id=button.dataset.saveDoc;
 const title=card.querySelector("[data-doc-title]").value.trim();
 if(!title){card.querySelector("[data-doc-title]").focus();return notify("Enter a document name.")}
 button.disabled=true;
 try{await saveDocPatch(id,{title,reference:card.querySelector("[data-doc-ref]").value.trim(),notes:card.querySelector("[data-doc-notes]").value.trim()});notify("Document details saved.")}
 catch(error){notify("Could not save document: "+error.message)}finally{button.disabled=offlineMode}
});
async function updateDocumentTag(event){
 const link=event.target.closest("[data-link-doc]"),category=event.target.closest("[data-doc-category]");
 if(!link&&!category)return;
 if(offlineMode)return notify("Reconnect before changing documents.");
 const id=link?link.dataset.linkDoc:category.dataset.docCategory,patch=link?{itinerary_item_id:link.value||null}:{document_type:category.value};
 try{await saveDocPatch(id,patch);notify("Document updated and synced across profiles.")}
 catch(error){notify("Could not save document: "+error.message);await loadAll(true)}
}
["documentsList","allDocsList"].forEach(id=>$(id).addEventListener("change",updateDocumentTag));

$("allDocsList").addEventListener("click",async e=>{const del=e.target.closest("[data-del-doc]");if(!del||offlineMode||!confirm("Delete this document and its uploaded file?"))return;const doc=documents.find(x=>x.id===del.dataset.delDoc);try{if(doc?.storage_path){const rm=await sb.storage.from("trip-documents").remove([doc.storage_path]);if(rm.error)throw rm.error;}const {error}=await sb.from("trip_documents").delete().eq("id",del.dataset.delDoc).eq("trip_id",activeTrip);if(error)throw error;await loadAll(true);notify("Document deleted.")}catch(err){notify("Delete failed: "+err.message)}});
