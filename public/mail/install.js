const byId=id=>document.getElementById(id);
const add=byId("install"),note=byId("note"),flash=byId("flash");
const ua=navigator.userAgent;
const isiOS=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
let platform=isiOS?"ios":/Android/.test(ua)?"android":"desktop",promptEvent,delay;
const standalone=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone;
const copy={
  ios:["افتح الرابط في سفاري واضغط على «مشاركة».","اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».","افتح الأيقونة الجديدة وسجّل الدخول، ثم اضغط على الجرس واسمح بالإشعارات."],
  android:["افتح الرابط في Chrome واضغط «تثبيت سما ميل».","إذا لم تظهر نافذة التثبيت، افتح قائمة ⋮ واختر «إضافة إلى الشاشة الرئيسية» ثم «تثبيت».","افتح الأيقونة وسجّل الدخول، ثم اضغط على الجرس واسمح بالإشعارات."],
  desktop:["افتح الرابط في Chrome أو Edge.","اختر «تثبيت سما ميل» أو اضغط على أيقونة التثبيت في شريط العنوان.","افتح التطبيق وسجّل الدخول، ثم اضغط على الجرس واسمح بالإشعارات."]
};
function choose(os){
 platform=os;
 for(const name of Object.keys(copy))byId(name).setAttribute("aria-pressed",String(name===os));
 byId("steps").replaceChildren(...copy[os].map(t=>{const li=document.createElement("li");li.textContent=t;return li}));
 note.hidden=true;
}
function hint(t){note.textContent=t;note.hidden=false;note.scrollIntoView({block:"nearest"})}
function installed(){
 add.hidden=true;
 byId("open").className="ready";
 hint("افتح سما ميل من الأيقونة الجديدة، ثم سجّل الدخول وفعّل الجرس.");
}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();promptEvent=e});
window.addEventListener("appinstalled",()=>{promptEvent=null;installed()});
for(const name of Object.keys(copy))byId(name).addEventListener("click",()=>choose(name));
choose(platform);
if(standalone())location.replace("/mail");
if("serviceWorker" in navigator)navigator.serviceWorker.register("/mail/sw.js",{scope:"/mail",updateViaCache:"none"}).catch(()=>{});
add.addEventListener("click",async()=>{
 if(standalone()){location.replace("/mail");return}
 if(promptEvent){
  const p=promptEvent;promptEvent=null;
  try{await p.prompt();if((await p.userChoice).outcome==="accepted"){hint("بدأ التثبيت. ستجد أيقونة سما ميل على جهازك.");return}}catch{/* Show the device instructions. */}
 }
 const ios=platform==="ios";
 hint(ios?"على الآيفون، استخدم زر المشاركة في سفاري ثم «إضافة إلى الشاشة الرئيسية».":"افتح الرابط في المتصفح الرئيسي للجهاز واتبع الخطوات أدناه. إذا سبق لك التثبيت، افتح سما ميل من الأيقونة.");
});
byId("share").addEventListener("click",async()=>{
 const url=location.origin+"/mail/install";
 try{
  if(navigator.share){await navigator.share({title:"سما ميل",text:"ثبّت سما ميل لفتح بريدك في مركز سما سكان.",url});return}
  await navigator.clipboard.writeText(url);
  clearTimeout(delay);flash.textContent="تم نسخ رابط التثبيت";flash.hidden=false;delay=setTimeout(()=>flash.hidden=true,3700);
 }catch(e){if(e.name!=="AbortError")hint(url)}
});
