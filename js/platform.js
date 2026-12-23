import {auth,db} from "./config.js";
import { createAchievementVideo } from "./achievement-video.js";
import {onAuthStateChanged,signOut,updateProfile} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {collection,doc,getDoc,getDocs,addDoc,setDoc,deleteDoc,query,where,orderBy,limit,serverTimestamp,updateDoc,onSnapshot,runTransaction} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {LEVELS,BADGES,getLevel,getVerifiedStreak,getExamXp,getCurrentWeekKey,getBestVerifiedStreak,XP_REWARDS} from "./gamification.js";
const root=document.getElementById("appRoot"),page=root.dataset.page,params=new URLSearchParams(location.search);let user,gradeId,blockedAccount=false,stopUserStatusWatch=null;
function setLoaderProgress(value,message){const loader=document.getElementById("bawabetLoader");if(!loader)return;const n=Math.max(0,Math.min(100,Math.round(value))),fill=document.getElementById("loaderProgressFill"),label=document.getElementById("loaderPercent"),bar=document.getElementById("loaderProgress"),copy=document.getElementById("loaderMessage");if(fill)fill.style.width=n+"%";if(label)label.textContent=n.toLocaleString("ar-EG")+"%";if(bar)bar.setAttribute("aria-valuenow",String(n));if(copy&&message)copy.textContent=message;}
function finishLoader(){const loader=document.getElementById("bawabetLoader");if(!loader)return;setLoaderProgress(100,"كل حاجة جاهزة، أهلاً بيك في بوابة التمريض");loader.classList.add("is-complete");setTimeout(()=>loader.remove(),260);}
function failLoader(){const loader=document.getElementById("bawabetLoader");if(loader)loader.remove();}

const $=s=>document.querySelector(s),el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!==undefined)n.textContent=x;return n;};
function showAchievementVideo(result,type){const overlay=el("div","ba-video-overlay"),panel=el("section","ba-video-dialog"),title=el("h2","",type==="streak"?"فيديو إنجاز الاستريك":"فيديو إنجاز XP"),video=el("video","ba-video-preview");video.src=result.url;video.controls=true;video.playsInline=true;video.preload="auto";const note=el("p","ba-video-note",result.extension==="mp4"?"فيديو MP4 جاهز للمشاركة.":"الفيديو بصيغة WebM؛ قد لا تقبل بعض التطبيقات هذه الصيغة مباشرة.");const actions=el("div","ba-video-actions"),download=btn("⬇️ حفظ الفيديو",()=>{const a=el("a");a.href=result.url;a.download=result.file.name;a.click();},"btn btn-secondary"),share=btn("مشاركة الفيديو",async()=>{if(!navigator.share||!navigator.canShare?.({files:[result.file]})){msg("المشاركة المباشرة للملفات غير مدعومة هنا؛ استخدم زر حفظ الفيديو.");return;}try{await navigator.share({files:[result.file],title:"إنجازي في بوابة التمريض",text:"شاهد إنجازي في بوابة التمريض 🔥"});}catch(error){if(error.name!=="AbortError")msg("تعذرت المشاركة من هذا التطبيق. يمكنك حفظ الفيديو.");}},"btn btn-primary"),close=btn("إغلاق",()=>{result.dispose();overlay.remove();},"btn btn-secondary");actions.append(share,download,close);panel.append(title,video,note,actions);overlay.append(panel);overlay.addEventListener("click",event=>{if(event.target===overlay){result.dispose();overlay.remove();}});document.body.append(overlay);video.play().catch(()=>{});}
function achievementVideoAction(type,data){return btn(type==="streak"?"🎬 أنشئ فيديو الاستريك":"🎬 أنشئ فيديو XP",async()=>{try{const result=await createAchievementVideo({type,...data});showAchievementVideo(result,type);}catch(error){console.error("Achievement video error",error);msg("تعذر إنشاء الفيديو. تأكد من استخدام متصفح حديث ووجود مساحة كافية.");}},"btn btn-primary ba-video-share-btn");}
function msg(t){const n=$("#pageMessage");if(n){n.textContent=t;n.hidden=!t;}}
function card(t,d,u,m){const a=el("a","platform-card");a.href=u;a.append(el("h3","",t),el("p","",d||""),el("small","",m||""));return a;}
function btn(t,fn,cls="btn btn-primary"){const b=el("button",cls,t);b.type="button";b.onclick=fn;return b;}
function field(t,type="text",v=""){const l=el("label","platform-field",t),i=el(type==="textarea"?"textarea":"input");if(type!=="textarea")i.type=type;i.value=v;l.append(i);return {wrap:l,input:i};}
function heading(t,d){const h=el("section","platform-heading");h.append(el("p","eyebrow","BAWABET ALTAMREED"),el("h1","",t),el("p","muted",d));root.append(h);}
function empty(t){root.append(el("div","platform-empty",t));}
async function rows(name,q){const s=await getDocs(q||collection(db,name));return s.docs.map(d=>({id:d.id,...d.data()}));}
function verifiedActivityRows({transactions=[],attempts=[],challenges=[],submissions=[],studyTasks=[]}={}){
 const events=[...transactions];
 const add=(items,sourceType,dateOf)=>items.forEach(item=>{const createdAt=dateOf(item);if(createdAt)events.push({sourceType,createdAt});});
 add(attempts.filter(x=>["graded","reviewed"].includes(x.status)),"exam",x=>x.reviewedAt||x.submittedAt||x.createdAt);
 add(challenges.filter(x=>x.status==="reviewed"&&x.isCorrect===true),"challenge",x=>x.reviewedAt||x.submittedAt);
 add(submissions.filter(x=>x.status==="approved"),"task",x=>x.reviewedAt||x.submittedAt);
 // Self-marked planner tasks are intentionally excluded from verified streaks.
 return events;
}
let programmaticIndexPromise=null;
async function getProgrammaticFiles(gradeOrder,subjects=[]){
 if(!programmaticIndexPromise)programmaticIndexPromise=fetch("https://raw.githubusercontent.com/ahmedbassam2010b-droid/Altamreed/main/content/programmatic-library-index.json",{cache:"no-store"}).then(response=>{
  if(!response.ok)throw new Error("تعذر تحميل فهرس ملفات المكتبة البرمجية.");
  return response.json();
 }).catch(error=>{programmaticIndexPromise=null;throw error;});
 const index=await programmaticIndexPromise,files=[];
 for(const entry of index.files||[]){
  if(Number(entry.gradeOrder)!==Number(gradeOrder))continue;
  const pattern=new RegExp(entry.subjectPattern||".*","i");
  const subject=subjects.find(item=>pattern.test(item.title||item.name||item.subjectName||"")&&item.published!==false);
  const subjectId=subject?.id||("github:"+entry.directory);
  const filePath=entry.path;
  const fileName=filePath.split("/").pop();
  const subjectPrefix=entry.directory==="content/general-surgery"?/^General Surgery\s*-\s*/i:/^Internal Medicine\s*-\s*/i;
  const title=fileName.replace(/\.pdf$/i,"").replace(/\s*\(بوابة التمريض\)/gi,"").replace(/\s*\(\d+\)$/,"").replace(/_/g," ").replace(subjectPrefix,"").replace(/\s+/g," ").trim();
  files.push({id:"github:"+filePath,gradeId,subjectId,subjectTitle:subject?.title||subject?.name||entry.subjectTitle,title,chapterTitle:title,type:"PDF",url:"https://bawabet-altamreed.com/"+filePath.split("/").map(encodeURIComponent).join("/"),sourceType:"github",sourcePath:filePath,published:true});
 }
 return files;
}
async function own(name){return rows(name,query(collection(db,name),where("uid","==",user.uid)));}
function shell(){
 const h=el("header","platform-header"),brand=el("a","platform-brand");brand.href="dashboard";
 const logo=el("img","platform-brand-logo");logo.src="assets/images/channel-logo.svg";logo.alt="شعار بوابة التمريض";logo.width=48;logo.height=48;brand.append(logo,el("span","","بوابة التمريض"));
 const nav=el("nav","platform-nav");nav.id="student-platform-nav";nav.setAttribute("aria-label","القائمة الجانبية للطالب");
 [["الرئيسية","dashboard"],["المكتبة التعليمية","library"],["الاختبارات","exams"],["التحدي اليومي","daily-challenge"],["إنجازاتي","gamification"],["لوحة المتصدرين","leaderboard"],["ملفي الشخصي","profile"],["المحفوظات","bookmarks"],["المجتمع","community"],["الإشعارات","notifications"]].forEach(([t,u])=>{const link=el("a","",t);link.href=u;if(location.pathname.endsWith(u))link.setAttribute("aria-current","page");nav.append(link);});
 nav.append(btn("تسجيل خروج",async()=>{await signOut(auth);location.replace("login");},"platform-logout-menu-btn"));
 const toggle=el("button","platform-menu-toggle","☰");toggle.type="button";toggle.setAttribute("aria-label","فتح القائمة الجانبية");toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-controls",nav.id);
 const overlay=el("button","platform-menu-overlay");overlay.type="button";overlay.setAttribute("aria-label","إغلاق القائمة الجانبية");overlay.hidden=true;
 const close=()=>{nav.classList.remove("is-open");overlay.hidden=true;toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-label","فتح القائمة الجانبية");toggle.textContent="☰";document.body.classList.remove("student-menu-open");};
 const open=()=>{nav.classList.add("is-open");overlay.hidden=false;toggle.setAttribute("aria-expanded","true");toggle.setAttribute("aria-label","إغلاق القائمة الجانبية");toggle.textContent="✕";document.body.classList.add("student-menu-open");};
 toggle.onclick=()=>nav.classList.contains("is-open")?close():open();
 overlay.onclick=close;
 nav.addEventListener("click",e=>{if(e.target.closest("a"))close();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&nav.classList.contains("is-open")){close();toggle.focus();}});
 const actions=el("div","platform-actions");actions.append(el("span","platform-user",user.displayName||user.email||"الطالب"));h.append(brand,toggle,actions);
 root.before(h);document.body.append(nav,overlay);
}
async function dailyChallengeData(){const items=await rows("dailyChallenges",query(collection(db,"dailyChallenges"),where("published","==",true),where("gradeId","==",gradeId)));items.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));const item=items[0];if(!item)return null;const published=item.publishedAt?.toDate?item.publishedAt.toDate():item.createdAt?.toDate?item.createdAt.toDate():null,created=published?published.getTime():0;if(!created||Date.now()-created>=86400000)return null;return item;}
async function showDailyChallengePopup(){const item=await dailyChallengeData();if(!item)return;const responseRef=doc(db,"challengeResponses",item.id+"_"+user.uid),old=await getDoc(responseRef);if(old.exists())return;const overlay=el("div","daily-challenge-overlay"),panel=el("section","daily-challenge-modal");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.append(el("p","daily-challenge-kicker","تحدي بوابة التمريض اليومي"),el("h2","",item.title||"تحدي اليوم"),el("p","daily-challenge-question",item.question||""),el("p","daily-challenge-reward","المكافأة بعد اعتماد الإدارة: "+Math.max(0,Math.min(40,(item.rewardXp==null?10:Number(item.rewardXp))))+" XP"));const form=el("form","daily-challenge-form");(item.choices||[]).forEach((choice,index)=>{const label=el("label","exam-option"),radio=el("input");radio.type="radio";radio.name="dailyChoice";radio.value=String(index);radio.required=true;label.append(radio,el("span","",choice));form.append(label);});const submit=el("button","btn btn-primary","إرسال الإجابة"),later=btn("لاحقًا",()=>overlay.remove(),"btn btn-secondary");submit.type="submit";form.append(submit,later);panel.append(form);overlay.append(panel);document.body.append(overlay);form.onsubmit=async event=>{event.preventDefault();const selectedIndex=Number(new FormData(form).get("dailyChoice"));submit.disabled=true;try{await runTransaction(db,async transaction=>{const oldResponse=await transaction.get(responseRef);if(oldResponse.exists())throw new Error("CHALLENGE_ALREADY_DONE");transaction.set(responseRef,{uid:user.uid,challengeId:item.id,selectedIndex,status:"pending",submittedAt:serverTimestamp()});});form.replaceChildren(el("p","platform-feedback","تم تسجيل إجابتك بنجاح، وهي الآن قيد مراجعة الإدارة. ستظهر النتيجة والنقاط بعد اعتمادها."),btn("إغلاق",()=>overlay.remove(),"btn btn-secondary"));}catch(error){console.error(error);submit.disabled=false;msg(error.message==="CHALLENGE_ALREADY_DONE"?"لقد أجبت عن تحدي اليوم بالفعل.":"تعذر حفظ الإجابة. حاول مرة أخرى.");}};}
async function dashboard(){
 heading("مساحتك التعليمية","كل أدوات المذاكرة والملفات والاختبارات في مكان واحد.");
 const results=await Promise.allSettled([
  rows("library",query(collection(db,"library"),where("published","==",true),where("gradeId","==",gradeId))),
  rows("exams",query(collection(db,"exams"),where("published","==",true),where("gradeId","==",gradeId))),
  getDoc(doc(db,"publicProfiles",user.uid)),
  getDoc(doc(db,"grades",gradeId))
 ]);
 const value=(index,fallback)=>results[index].status==="fulfilled"?results[index].value:fallback;
 results.forEach((result,index)=>{if(result.status==="rejected")console.warn("Dashboard data source unavailable:",["library","exams","publicProfiles","grades"][index],result.reason);});
 const files=value(0,[]),exams=value(1,[]),profile=value(2,null),gradeSnap=value(3,null);
 const gradeOrder=Number(gradeSnap?.data()?.order)||0;
 let programmaticFiles=[];try{programmaticFiles=await getProgrammaticFiles(gradeOrder);}catch(error){console.warn("GitHub library index unavailable; counting Firestore files only.",error);}
 const knownPaths=new Set(files.map(item=>item.sourcePath).filter(Boolean));
 const availableFileCount=files.length+programmaticFiles.filter(item=>!knownPaths.has(item.sourcePath)).length;
 const xp=Math.max(0,Number(profile?.data()?.xp)||0);
 const hero=el("section","student-home-hero"),copy=el("div","student-home-copy");
 copy.append(el("p","student-home-kicker","BAWABET ALTAMREED • LEARNING SPACE"),el("h2","","أهلاً بعودتك، "+(user.displayName||"طالب بوابة التمريض")),el("p","","مكتبتك التعليمية هي مكانك الأساسي للمذاكرة والوصول إلى الملفات والملخصات."));
 const action=el("a","btn btn-primary","افتح المكتبة التعليمية");action.href="library";hero.append(copy,action);root.append(hero);
 const stats=el("section","student-home-stats");
 [["الملفات المتاحة",availableFileCount,"📚"],["الاختبارات المتاحة",exams.length,"📝"],["نقاط الخبرة",xp.toLocaleString("ar-EG"),"✦"]].forEach(([label,value,icon])=>{const c=el("article","student-home-stat");c.append(el("span","student-home-stat-icon",icon),el("strong","",String(value)),el("small","",label));stats.append(c);});root.append(stats);
 const panel=el("section","platform-panel student-home-panel");panel.append(el("div","student-home-section-head","ابدأ من هنا"));
 const shortcuts=[["الملفات والملخصات","📚","library"],["بنك الاختبارات","📝","exams"],["التحدي اليومي","⚡","daily-challenge"],["إنجازاتي ونقاطي","🏅","gamification"],["لوحة المتصدرين","🏆","leaderboard"],["ملفي الشخصي","👤","profile"],["مجتمع الطلاب","💬","community"]];
 const grid=el("div","student-home-shortcuts");shortcuts.forEach(([t,i,u])=>{const a=el("a","student-home-shortcut");a.href=u;a.append(el("span","",i),el("strong","",t));grid.append(a);});panel.append(grid);root.append(panel);
}
async function profile(){
  heading("ملفي الشخصي","مساحتك الخاصة: بياناتك، تقدمك الدراسي، إنجازاتك، وذكريات رحلتك في بوابة التمريض.");
  const [studentSnap,publicSnap,attempts,transactions,tasks,bookmarksList,challengeResponses,taskSubmissions]=await Promise.all([getDoc(doc(db,"users",user.uid)),getDoc(doc(db,"publicProfiles",user.uid)),own("examAttempts"),own("xpTransactions"),own("studyTasks"),rows("users/"+user.uid+"/bookmarks"),own("challengeResponses"),own("gamificationSubmissions")]);
  const student=studentSnap.data()||{},publicData=publicSnap.data()||{},xp=Math.max(0,Number(publicData.xp)||0),level=getLevel(xp);
  transactions.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  attempts.sort((a,b)=>(b.submittedAt?.seconds||0)-(a.submittedAt?.seconds||0));
  const gradedAttempts=attempts.filter(x=>x.status==="graded"||x.status==="reviewed"),average=gradedAttempts.length?Math.round(gradedAttempts.reduce((n,x)=>n+(Number(x.percentage)||0),0)/gradedAttempts.length):0;
  const passed=gradedAttempts.filter(x=>Number(x.percentage)>=50).length,completedTasks=tasks.filter(x=>x.done).length;
  const examCount=gradedAttempts.length,challengeCount=challengeResponses.filter(x=>x.status==="reviewed"&&x.isCorrect===true).length,perfectExam=gradedAttempts.some(x=>Number(x.percentage)===100),streakDays=getVerifiedStreak(verifiedActivityRows({transactions,attempts,challenges:challengeResponses,submissions:taskSubmissions,studyTasks:tasks}));
  const context={xp,examCount,challengeCount,perfectExam,streakDays},earned=BADGES.filter(b=>b.test(context)),next=level.next;
  const hero=el("section","student-profile-hero"),heroMain=el("div","student-profile-identity"),avatar=el("div","student-profile-avatar",(user.displayName||student.displayName||"ط").trim().slice(0,1).toUpperCase());
  const identity=el("div","");identity.append(el("p","student-profile-kicker","BAWABET ALTAMREED • STUDENT PROFILE"),el("h2","",user.displayName||student.displayName||"طالب بوابة التمريض"),el("p","student-profile-subtitle",student.gradeName||"الصف الدراسي"),el("span","student-profile-level",level.name));
  heroMain.append(avatar,identity);const xpBox=el("div","student-profile-xp");xpBox.append(el("span","student-profile-xp-label","إجمالي نقاط الخبرة"),el("strong","",xp.toLocaleString("ar-EG")),el("span","","XP"));hero.append(heroMain,xpBox);
  const progressWrap=el("div","student-profile-progress-wrap"),progressMeta=el("div","student-profile-progress-meta");progressMeta.append(el("span","",next?"التقدم نحو "+next.name:"وصلت إلى أعلى مستوى"),el("strong","",next?level.progress+"%":"MAX"));const track=el("div","student-profile-progress"),fill=el("span","");fill.style.width=level.progress+"%";track.append(fill);progressWrap.append(progressMeta,track,el("small","",next?"متبقي "+level.remaining.toLocaleString("ar-EG")+" XP للمستوى التالي":"إنجاز استثنائي!"));hero.append(progressWrap);hero.append(achievementVideoAction("streak",{displayName:user.displayName||student.displayName||"طالب بوابة التمريض",streakDays,xp,level:level.name,badgeCount:earned.length,recordStreak:bestStreak,weeklyXp:publicData.xpWeekKey===getCurrentWeekKey()?Math.max(0,Number(publicData.weeklyXp)||0):0,photoURL:user.photoURL||student.photoURL||student.avatarUrl||""}));root.append(hero);
  const stats=el("section","student-profile-stats");
  [[ "الاختبارات",attempts.length,"📝"],["اختبارات تم تصحيحها",gradedAttempts.length,"✅"],["متوسط الدرجات",average+"%","📊"],["مهام مكتملة",completedTasks,"🎯"],["الدروس المحفوظة",bookmarksList.length,"🔖"],["الأوسمة المكتسبة",earned.length,"🏅"],["التحديات المعتمدة",challengeCount,"⚡"],["أيام الاستمرارية",streakDays,"🔥"]].forEach(([label,value,icon])=>{const c=el("article","student-profile-stat");c.append(el("span","student-profile-stat-icon",icon),el("strong","",String(value)),el("small","",label));stats.append(c);});root.append(stats);
  const columns=el("section","student-profile-columns"),details=el("article","platform-panel student-profile-panel"),detailsTitle=el("div","student-profile-section-title");detailsTitle.append(el("h3","","المعلومات الشخصية"),el("span","","PROFILE"));details.append(detailsTitle);
  const name=field("الاسم الظاهر","text",user.displayName||student.displayName||""),email=field("البريد الإلكتروني","email",user.email||student.email||""),grade=field("الصف الدراسي","text",student.gradeName||"غير محدد");email.input.disabled=true;grade.input.disabled=true;
  details.append(name.wrap,email.wrap,grade.wrap,el("p","student-profile-note","لتغيير الصف الدراسي، تواصل مع إدارة المنصة حفاظًا على دقة سجلك الأكاديمي."));
  details.append(btn("حفظ التعديلات",async()=>{const value=name.input.value.trim();if(value.length<3||value.length>70)return msg("اكتب اسمًا من 3 إلى 70 حرفًا.");try{await updateProfile(user,{displayName:value});await updateDoc(doc(db,"users",user.uid),{displayName:value,updatedAt:serverTimestamp()});await setDoc(doc(db,"publicProfiles",user.uid),{displayName:value,updatedAt:serverTimestamp()},{merge:true});msg("تم تحديث بياناتك بنجاح.");identity.querySelector("h2").textContent=value;avatar.textContent=value.slice(0,1).toUpperCase();}catch(error){console.error(error);msg("تعذر حفظ التعديلات. حاول مرة أخرى.");}}));
  const account=el("p","student-profile-note","تاريخ إنشاء الحساب: "+(user.metadata?.creationTime?new Date(user.metadata.creationTime).toLocaleDateString("ar-EG"):"غير متاح"));details.append(account);
  const achievements=el("article","platform-panel student-profile-panel");achievements.append(el("div","student-profile-section-title", "أوسمة نظام XP الحالي"));const badgeGrid=el("div","student-profile-badges");BADGES.forEach(b=>{const unlocked=b.test(context),item=el("div","student-profile-badge"+(unlocked?"":" is-locked"));item.append(el("span","",unlocked?b.icon:"🔒"),el("strong","",b.title),el("small","",b.description));badgeGrid.append(item);});achievements.append(badgeGrid);columns.append(details,achievements);root.append(columns);
  // All streak displays use the same verified academic activity calculation.
  const activityStreak=streakDays;
  const bestStreak=getBestVerifiedStreak(verifiedActivityRows({transactions,attempts,challenges:challengeResponses,submissions:taskSubmissions,studyTasks:tasks}));
  const approvedChallenges=challengeResponses.filter(x=>x.status==="reviewed"&&x.isCorrect===true).length;
  const excellentExams=gradedAttempts.filter(x=>Number(x.percentage)>=90).length;
  const achievementDefinitions=[
    {id:"exam-excellence",title:"متفوق",icon:"🏅",desc:"اختبارات معتمدة بنتيجة 90% أو أكثر",value:excellentExams,unit:"اختبار",levels:[1,3,6,12]},
    {id:"exam-journey",title:"نجم الاختبارات",icon:"🌟",desc:"اختبارات إلكترونية تم أداؤها",value:attempts.length,unit:"اختبار",levels:[1,3,6,15]},
    {id:"daily-fire",title:"شعلة الاستمرارية",icon:"🔥",desc:"أيام متتالية من النشاط التعليمي المعتمد",value:activityStreak,unit:"يوم",levels:[3,7,14,30]},
    {id:"study-focus",title:"صانع الإنجاز",icon:"📚",desc:"مهام مذاكرة أكملتها بنفسك",value:completedTasks,unit:"مهمة",levels:[5,15,30,60]},
    {id:"library-explorer",title:"رحالة المعرفة",icon:"🗂️",desc:"ملفات أو دروس حفظتها للرجوع إليها",value:bookmarksList.length,unit:"عنصر",levels:[5,15,30,60]},
    {id:"challenge-master",title:"بطل التحديات",icon:"⚡",desc:"تحديات يومية صحيحة بعد مراجعتها",value:approvedChallenges,unit:"تحدٍ",levels:[1,5,15,30]}
  ];
  const achievementPanel=el("section","platform-panel ba-achievement-panel");
  const achievementHead=el("div","ba-achievement-head");achievementHead.append(el("div","ba-achievement-kicker","BAWABET ACHIEVEMENTS"),el("h2","","إنجازاتك الأكاديمية"),el("p","","مسار مستقل عن نقاط XP؛ إنجازاتك هنا تُحسب من نشاطك التعليمي المسجل."));
  const achievementCount=achievementDefinitions.filter(a=>a.value>=a.levels[0]).length;achievementHead.append(el("span","ba-achievement-total",achievementCount+" / "+achievementDefinitions.length+" إنجاز بدأته"));achievementPanel.append(achievementHead);
  const achievementGrid=el("div","ba-achievement-grid");
  achievementDefinitions.forEach(a=>{const tier=a.levels.reduce((n,t,i)=>a.value>=t?i+1:n,0),next=a.levels[tier]||null,progress=next?Math.min(100,Math.round(a.value/next*100)):100,card=el("article","ba-achievement-card"+(tier?" tier-"+tier:""));const emblem=el("div","ba-achievement-emblem",a.icon),body=el("div","ba-achievement-body");body.append(el("div","ba-achievement-card-top",tier?["","برونزية","فضية","ذهبية","ماسية"][tier]:"لم تُفتح بعد"),el("h3","",a.title),el("p","",a.desc));const meta=el("div","ba-achievement-progress-meta");meta.append(el("strong","",a.value.toLocaleString("ar-EG")+" "+a.unit),el("span","",next?"التالي: "+next.toLocaleString("ar-EG"):"اكتمل أعلى مستوى"));const track=el("div","ba-achievement-track"),bar=el("span","");bar.style.width=progress+"%";track.append(bar);body.append(meta,track,el("small","ba-achievement-hint",next?"متبقي "+Math.max(0,next-a.value).toLocaleString("ar-EG")+" "+a.unit+" للمستوى التالي":"وصلت إلى المستوى الماسي"));card.append(emblem,body);achievementGrid.append(card);});
  achievementPanel.append(achievementGrid);root.append(achievementPanel);
  const lower=el("section","student-profile-columns"),examPanel=el("article","platform-panel student-profile-panel");examPanel.append(el("div","student-profile-section-title","سجل الاختبارات"));if(!attempts.length)examPanel.append(el("p","platform-empty","لم تؤدِّ أي اختبار حتى الآن."));attempts.slice(0,6).forEach(a=>{const row=el("div","student-profile-record");row.append(el("div","",a.examTitle||"اختبار"),el("strong","",(a.status==="graded"||a.status==="reviewed")?(Number(a.percentage)||0)+"%":"قيد التصحيح"));examPanel.append(row);});
  const activity=el("article","platform-panel student-profile-panel");activity.append(el("div","student-profile-section-title","آخر مكافآتك"));if(!transactions.length)activity.append(el("p","platform-empty","لم تحصل على نقاط بعد. ابدأ بأول اختبار أو تحدٍّ!"));transactions.slice(0,6).forEach(t=>{const row=el("div","student-profile-record"),date=t.createdAt?.toDate?t.createdAt.toDate().toLocaleDateString("ar-EG"):"";row.append(el("div","",t.reason||"مكافأة تعليمية"),el("strong","student-profile-positive","+"+(Number(t.amount)||0)+" XP"),el("small","",date));activity.append(row);});lower.append(examPanel,activity);root.append(lower);
}
async function bookmarks(){heading("المحفوظات","الدروس التي حفظتها.");const a=await rows("users/"+user.uid+"/bookmarks"),g=el("section","platform-grid");a.forEach(x=>g.append(card(x.title,"محتوى محفوظ","lesson?id="+x.itemId)));if(!a.length)empty("لا توجد عناصر محفوظة.");else root.append(g);}
async function completeStudyTask(task,done){
 const taskRef=doc(db,"studyTasks",task.id),profileRef=doc(db,"publicProfiles",user.uid),txId=("study_"+task.id).replace(/[\\/#?]/g,"_"),txRef=doc(db,"xpTransactions",txId),amount=XP_REWARDS.completedStudyActivity,week=getCurrentWeekKey();
 await runTransaction(db,async transaction=>{
  const [taskSnap,profileSnap,xpSnap]=await Promise.all([transaction.get(taskRef),transaction.get(profileRef),transaction.get(txRef)]);
  if(!taskSnap.exists()||taskSnap.data().uid!==user.uid)throw new Error("STUDY_TASK_NOT_FOUND");
  if(!done){transaction.update(taskRef,{done:false,updatedAt:serverTimestamp()});return;}
  if(taskSnap.data().done===true)return;
  if(!xpSnap.exists()&&!profileSnap.exists())throw new Error("PUBLIC_PROFILE_MISSING");
  transaction.update(taskRef,{done:true,updatedAt:serverTimestamp()});
  if(!xpSnap.exists()){
   const profile=profileSnap.data(),weekly=(profile.xpWeekKey===week?Number(profile.weeklyXp)||0:0)+amount;
   transaction.set(txRef,{uid:user.uid,amount,sourceType:"study",sourceId:task.id,reason:"إكمال مهمة في مخطط المذاكرة",createdAt:serverTimestamp()});
   transaction.update(profileRef,{xp:(Number(profile.xp)||0)+amount,weeklyXp:weekly,xpWeekKey:week,updatedAt:serverTimestamp()});
  }
 });
}
async function planner(){heading("مخطط المذاكرة","أضف مهامك وتابع إنجازها. إكمال المهمة يمنحك مكافأة مرة واحدة فقط.");const f=el("form","platform-panel"),t=field("المهمة"),d=field("التاريخ","date"),s=el("button","btn btn-primary","إضافة");s.type="submit";f.append(t.wrap,d.wrap,s);root.append(f);const list=el("section","platform-list");root.append(list);async function load(){list.replaceChildren();const a=await own("studyTasks");a.forEach(x=>{const r=el("article","platform-list-item"),c=el("input");c.type="checkbox";c.checked=!!x.done;c.setAttribute("aria-label","إكمال مهمة المذاكرة");c.onchange=async()=>{const next=c.checked;c.disabled=true;try{await completeStudyTask(x,next);await load();}catch(error){console.error(error);c.checked=!!x.done;c.disabled=false;msg(error.message==="PUBLIC_PROFILE_MISSING"?"تعذر إضافة النقاط لأن ملف الطالب غير مهيأ. تواصل مع الإدارة.":"تعذر تحديث المهمة؛ حاول مرة أخرى.");}};r.append(c,el("strong","",x.title),el("small","",x.date||""),btn("حذف",async()=>{await deleteDoc(doc(db,"studyTasks",x.id));load();},"btn btn-secondary"));list.append(r);});if(!a.length)list.append(el("p","platform-empty","لا توجد مهام."));}f.onsubmit=async e=>{e.preventDefault();if(!t.input.value.trim())return;await addDoc(collection(db,"studyTasks"),{uid:user.uid,title:t.input.value.trim(),date:d.input.value,done:false,createdAt:serverTimestamp()});t.input.value="";load();};await load();}
async function challenge(){heading("التحدي اليومي","سؤال جديد يظهر لمدة 24 ساعة من وقت نشره.");const item=await dailyChallengeData();if(!item)return empty("لا يوجد تحدٍ نشط الآن. ينتهي كل تحدٍ بعد 24 ساعة من نشره.");const responseRef=doc(db,"challengeResponses",item.id+"_"+user.uid),old=await getDoc(responseRef);if(old.exists()){const d=old.data(),panel=el("section","platform-panel");panel.append(el("h2","",item.title||"تحدي اليوم"),el("p","",d.status==="reviewed"?(d.isCorrect?"إجابة صحيحة — حصلت على "+(d.xpAwarded||0)+" XP.":"تمت مراجعة إجابتك."):"تم تسجيل إجابتك، وهي قيد مراجعة الإدارة."));root.append(panel);return;}const panel=el("section","platform-panel"),form=el("form","challenge-form");panel.append(el("h2","",item.title||"التحدي اليومي"),el("p","",item.question||""),el("p","daily-challenge-reward","المكافأة بعد اعتماد الإدارة: "+Math.max(0,Math.min(40,(item.rewardXp==null?10:Number(item.rewardXp))))+" XP"));(item.choices||[]).forEach((choice,index)=>{const label=el("label","exam-option"),radio=el("input");radio.type="radio";radio.name="challengeAnswer";radio.value=String(index);radio.required=true;label.append(radio,el("span","",choice));form.append(label);});const submit=el("button","btn btn-primary","إرسال الإجابة للمراجعة");submit.type="submit";form.append(submit);panel.append(form);root.append(panel);form.onsubmit=async event=>{event.preventDefault();const selectedIndex=Number(new FormData(form).get("challengeAnswer"));submit.disabled=true;try{await runTransaction(db,async transaction=>{const response=await transaction.get(responseRef);if(response.exists())throw new Error("CHALLENGE_ALREADY_DONE");transaction.set(responseRef,{uid:user.uid,challengeId:item.id,selectedIndex,status:"pending",submittedAt:serverTimestamp()});});form.replaceChildren(el("p","platform-feedback","تم تسجيل إجابتك، وهي قيد مراجعة الإدارة. ستظهر النتيجة والنقاط بعد اعتمادها."));}catch(error){console.error(error);submit.disabled=false;msg(error.message==="CHALLENGE_ALREADY_DONE"?"لقد أجبت عن هذا التحدي بالفعل.":"تعذر تسجيل الإجابة؛ حاول مرة أخرى.");}};}
async function revision(){heading("المكتبة التعليمية","تم توحيد المذاكرة والملخصات والملفات داخل المكتبة التعليمية.");const panel=el("section","platform-panel");panel.append(el("h2","","كل ملفاتك في مكان واحد"),el("p","","افتح المكتبة لتصفح الملفات والملخصات والمراجع المتاحة لصفك."),btn("افتح المكتبة التعليمية",()=>location.href="library"));root.append(panel);}

async function library(){
 heading("المكتبة التعليمية","اختر المادة ثم تصفح ملفاتها وفصولها.");
 const [items,subjects,gradeSnap]=await Promise.all([
  rows("library",query(collection(db,"library"),where("published","==",true),where("gradeId","==",gradeId))),
  rows("subjects",query(collection(db,"subjects"),where("published","==",true),where("gradeId","==",gradeId))),
  getDoc(doc(db,"grades",gradeId))
 ]);
 const gradeData=gradeSnap.exists()?gradeSnap.data():{};
 const gradeOrder=Number(gradeData.order)||0;
 const isFirstGrade=gradeOrder===1||/الأول|اول|first/i.test(gradeData.name||"");
 const firstGradeSubjects=/^(anatomy|fundamental\s+of\s+nursing\s+(practice|theoretical)|physiology)$/i;
 let programmaticFiles=[];try{programmaticFiles=await getProgrammaticFiles(gradeOrder,subjects);}catch(error){console.error("Could not load GitHub library files.",error);}
 const mergedSubjects=subjects.filter(subject=>subject.published!==false&&(!isFirstGrade||firstGradeSubjects.test((subject.title||subject.name||"").trim())));
 const subjectById=new Map(mergedSubjects.map(subject=>[subject.id,subject]));
 const allItems=[...items,...programmaticFiles.filter(file=>!items.some(item=>item.sourcePath===file.sourcePath))];
 for(const file of programmaticFiles){if(!subjectById.has(file.subjectId)){const virtual={id:file.subjectId,title:file.subjectTitle,published:true};subjectById.set(file.subjectId,virtual);}}
 const visibleSubjects=[...subjectById.values()].filter(subject=>!isFirstGrade||firstGradeSubjects.test((subject.title||"").trim()));
 const groups=new Map(visibleSubjects.map(subject=>[subject.id,{title:subject.title||"مادة تعليمية",items:[]}]));
 const allowedSubjectIds=new Set(visibleSubjects.map(subject=>subject.id));
 allItems.forEach(item=>{if(item.gradeId!==gradeId||!item.subjectId||!allowedSubjectIds.has(item.subjectId))return;groups.get(item.subjectId)?.items.push(item);});
 const grid=el("section","platform-grid");root.append(grid);
 function openGroup(g){grid.replaceChildren();const crumb=el("nav","academic-breadcrumb");crumb.append(btn("كل مواد المكتبة",render,"btn btn-secondary"),el("strong","",g.title));grid.append(crumb);if(!g.items.length){grid.append(el("p","platform-empty","لا توجد ملفات مضافة لهذه المادة بعد."));return;}const chapters=new Map();g.items.forEach(x=>{const k=(x.chapterTitle||"ملفات عامة").trim();if(!chapters.has(k))chapters.set(k,[]);chapters.get(k).push(x);});chapters.forEach((files,title)=>{const section=el("section","library-chapter-section");section.append(el("h2","",title));const list=el("div","platform-grid");files.forEach(x=>{const c=el("article","platform-card library-resource-card");c.append(el("h3","",x.title||"ملف تعليمي"),el("small","",x.type||"ملف"));const link=el("a","btn btn-primary","فتح الملف");let url;try{url=new URL(x.url,location.href);if(!["https:","http:"].includes(url.protocol))throw Error("invalid");}catch(e){url=null;link.setAttribute("aria-disabled","true");link.classList.add("is-disabled");}if(url)link.href="pdf-viewer?file="+encodeURIComponent(url.href)+"&title="+encodeURIComponent(x.title||"عرض الملف");c.append(link);list.append(c);});section.append(list);grid.append(section);});if(/general\s*surgery|الجراحة العامة|internal\s*medicine|طب\s*الباطنة/i.test(g.title)){const notice=el("aside","library-coming-soon");notice.append(el("span","library-coming-soon-icon","✨"),el("strong","","سيتم فتح وتحرير باقي الشباتر قريبًا جدًا."));grid.append(notice);}}
 function render(){grid.replaceChildren();if(!groups.size){grid.append(el("p","platform-empty","لا توجد مواد مضافة للمكتبة في هذا الصف."));return;}[...groups.values()].sort((a,b)=>a.title.localeCompare(b.title,"ar")).forEach(g=>{const c=card(g.title,"ملفات وملخصات المادة","#",g.items.length?g.items.length+" ملف":"جاهزة لاستقبال الملفات");c.classList.add("library-subject-card");c.dataset.icon=/internal\s*medicine|طب\s*الباطنة/i.test(g.title)?"🩺":/general\s*surgery|الجراحة العامة/i.test(g.title)?"⚕️":/fundamental\s*of\s*nursing/i.test(g.title)?"📘":"📚";c.addEventListener("click",e=>{e.preventDefault();openGroup(g);});grid.append(c);});}
 render();
}
async function exams(){
 const [items,attempts]=await Promise.all([
  rows("exams",query(collection(db,"exams"),where("published","==",true),where("gradeId","==",gradeId))),
  own("examAttempts")
 ]);
 const passedIds=new Set(attempts.filter(a=>a.passed===true||(a.passingPercent!==undefined&&a.passingPercent!==null&&Number(a.percentage)>=Number(a.passingPercent))).map(a=>a.examId));
 items.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
 const subjectKey=x=>String(x.subjectId||x.subjectTitle||"غير مصنف");
 const selected=params.get("subject"),selectedChapter=params.get("chapter");
 heading("بنك الاختبارات",selected?"اختر الشابتر لعرض اختباراته، ثم اختر الاختبار المناسب.":"اختر المادة لعرض الشباتر والاختبارات المتاحة.");
 if(!items.length)return empty("لا توجد اختبارات منشورة لصفك حاليًا.");
 if(!selected){
  const groups=new Map();
  items.forEach(x=>{const key=subjectKey(x);if(!groups.has(key))groups.set(key,{key,title:x.subjectTitle||"مادة دراسية",count:0,passed:0});const g=groups.get(key);g.count++;if(passedIds.has(x.id))g.passed++;});
  const grid=el("section","platform-grid exams-subject-grid");
  [...groups.values()].forEach(g=>{const c=card(g.title,"الاختبارات المتاحة لمادة "+g.title,"exams?subject="+encodeURIComponent(g.key),g.count+" اختبار • "+g.passed+" تم اجتيازه");c.classList.add("exam-subject-card");grid.append(c);});
  root.append(grid);return;
 }
 const subjectItems=items.filter(x=>subjectKey(x)===selected);
 const subjectTitle=subjectItems[0]?.subjectTitle||selected;
 const backSubjects=el("a","btn btn-secondary exams-back-link","العودة إلى المواد");backSubjects.href="exams";root.append(backSubjects);
 const chapterDocs=await getDocs(query(collection(db,"chapters"),where("gradeId","==",gradeId),where("published","==",true)));
 const groups=new Map(),chapterAliases=new Map();
 const normalizeChapterTitle=title=>String(title||"").normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("ar");
 const keyForChapter=(title,id)=>{const normalized=normalizeChapterTitle(title);return normalized?"title:"+normalized:(id?"id:"+id:"__unassigned");};
 chapterDocs.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.subjectId===selected&&c.gradeId===gradeId).forEach(c=>{
  const key=keyForChapter(c.title,c.id);chapterAliases.set(c.id,key);
  if(!groups.has(key))groups.set(key,{key,title:c.title||"شابتر",order:Number(c.order)||9999,items:[]});
  else if(Number(c.order)>0)groups.get(key).order=Math.min(groups.get(key).order,Number(c.order));
 });
 subjectItems.forEach(x=>{
  const key=keyForChapter(x.chapterTitle,x.chapterId);
  const title=x.chapterTitle||(key==="__unassigned"?"اختبارات عامة":"شابتر");
  if(!groups.has(key))groups.set(key,{key,title,order:9999,items:[]});
  groups.get(key).items.push(x);
  if(x.chapterId)chapterAliases.set(x.chapterId,key);
 });
 if(!selectedChapter){
  const chapterGrid=el("section","platform-grid exams-subject-grid");
  const ordered=[...groups.values()].sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title,"ar"));
  ordered.forEach(g=>{const passed=g.items.filter(x=>passedIds.has(x.id)).length;const c=card(g.title,"اختبارات الشابتر "+g.title,"exams?subject="+encodeURIComponent(selected)+"&chapter="+encodeURIComponent(g.key),g.items.length?g.items.length+" اختبار • "+passed+" تم اجتيازه":"لا توجد اختبارات منشورة بعد");c.classList.add("exam-subject-card","exam-chapter-card");chapterGrid.append(c);});
  if(!ordered.length)chapterGrid.append(el("p","platform-empty","لم تتم إضافة شباتر لهذه المادة بعد. يمكن للأدمن إضافتها من لوحة الإدارة."));
  root.append(chapterGrid);return;
 }
 const backChapters=el("a","btn btn-secondary exams-back-link","العودة إلى شباتر "+subjectTitle);backChapters.href="exams?subject="+encodeURIComponent(selected);root.append(backChapters);
 const resolvedChapter=groups.has(selectedChapter)?selectedChapter:(chapterAliases.get(selectedChapter)||"");
 const chosen=groups.get(resolvedChapter);
 if(!chosen)return empty("الشابتر غير موجود أو غير متاح لهذه المادة.");
 root.append(el("h2","exam-chapter-heading",chosen.title),el("p","muted","كل اختبار له نسبة نجاح ومكافأة نقاط محددتان بشكل مستقل."));
 const grid=el("section","platform-grid exams-list-grid");
 chosen.items.forEach(x=>{
  const passed=passedIds.has(x.id),meta=(x.questions||[]).length+" سؤال • "+(x.duration||30)+" دقيقة";
  const c=card(x.title||"اختبار",x.description||"اختبر فهمك للمحتوى",passed?"#":"exam?id="+encodeURIComponent(x.id),meta);
  c.classList.add("exam-card",passed?"is-passed":"is-available");
  if(passed){c.classList.add("is-locked");c.setAttribute("aria-disabled","true");c.removeAttribute("href");c.append(el("span","exam-lock-icon","🔒"),el("strong","exam-passed-label","تم اجتياز الاختبار بنجاح"));}
  else{const last=attempts.filter(a=>a.examId===x.id).sort((a,b)=>(b.submittedAt?.seconds||0)-(a.submittedAt?.seconds||0))[0];if(last)c.append(el("small","exam-retry-note","آخر نتيجة: "+Number(last.percentage||0)+"% — يمكنك إعادة المحاولة"));}
  grid.append(c);
 });
 if(!chosen.items.length)grid.append(el("p","platform-empty","لا توجد اختبارات منشورة لهذا الشابتر حتى الآن."));
 root.append(grid);
}
async function exam(){
 const id=params.get("id");if(!id)return empty("لم يتم تحديد الاختبار.");
 const [snap,passSnap,attempts]=await Promise.all([getDoc(doc(db,"exams",id)),getDoc(doc(db,"examPasses",id+"_"+user.uid)),own("examAttempts")]);
 if(!snap.exists()||!snap.data().published||snap.data().gradeId!==gradeId)return empty("الاختبار غير متاح لصفك الدراسي.");
 const ex=snap.data(),passPercent=Number(ex.passPercent??ex.xpMinPercent),previousPass=passSnap.exists()||attempts.some(a=>a.examId===id&&(a.passed===true||(a.passingPercent!==undefined&&a.passingPercent!==null&&Number(a.percentage)>=Number(a.passingPercent))));
 if(!Number.isInteger(passPercent)||passPercent<0||passPercent>100)return empty("إعداد نسبة النجاح لهذا الاختبار غير مكتمل. تواصل مع الإدارة.");
 if(previousPass){heading("تم اجتياز الاختبار","لقد حققت درجة النجاح المحددة لهذا الاختبار.");const locked=el("section","platform-panel exam-locked-panel");locked.append(el("span","exam-lock-icon","🔒"),el("h2","","تم اجتياز الاختبار بنجاح"),el("p","muted","تم قفل الاختبار بعد تحقيق نسبة النجاح المحددة له: "+passPercent+"%."),btn("العودة إلى اختبارات المادة",()=>location.href="exams?subject="+encodeURIComponent(ex.subjectId||ex.subjectTitle||""),"btn btn-secondary"));root.append(locked);return;}
 const questions=ex.questions||[],duration=Math.max(1,Number(ex.duration)||30);
 heading(ex.title||"الاختبار","أجب قبل انتهاء الوقت؛ سيُصحح الاختبار تلقائيًا وتظهر نتيجتك فور التسليم.");
 const timerPanel=el("section","platform-panel exam-timer-panel");timerPanel.append(el("strong","","الوقت المتبقي"),el("span","exam-countdown",duration+":00"));root.append(timerPanel);
 const form=el("form","platform-panel exam-form");questions.forEach((q,index)=>{const fieldset=el("fieldset","exam-question");fieldset.append(el("legend","",(index+1)+". "+q.text+" ("+(q.points||1)+" نقطة)"));(q.choices||[]).forEach((choice,choiceIndex)=>{const label=el("label","exam-option"),radio=el("input");radio.type="radio";radio.name="q"+index;radio.value=String(choiceIndex);radio.required=true;label.append(radio,el("span","",choice));fieldset.append(label);});form.append(fieldset);});
 const submit=el("button","btn btn-primary","تسليم وتصحيح فوري");submit.type="submit";form.append(submit);root.append(form);
 const timer=timerPanel.querySelector(".exam-countdown"),timerKey="bawabet_exam_deadline_"+user.uid+"_"+id;let deadline=Number(sessionStorage.getItem(timerKey))||Date.now()+duration*60000;sessionStorage.setItem(timerKey,String(deadline));let finished=false,interval;
 const finish=async auto=>{if(finished)return;if(!auto&&!form.reportValidity())return;if(!auto&&!confirm("هل تريد تسليم الاختبار وتصحيحه الآن؟"))return;finished=true;clearInterval(interval);submit.disabled=true;const answers=questions.map((q,index)=>{const value=new FormData(form).get("q"+index);return value===null?-1:Number(value);});try{const token=await auth.currentUser.getIdToken(),response=await fetch("https://api.bawabet-altamreed.com/api/exams/submit",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({examId:id,answers,duration,autoSubmitted:!!auto})}),data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"تعذر تصحيح الاختبار.");sessionStorage.removeItem(timerKey);location.href="exam-result?id="+encodeURIComponent(data.attemptId);}catch(error){console.error(error);finished=false;submit.disabled=false;msg(error.message||"تعذر إرسال الاختبار. تحقق من اتصال الإنترنت وحاول مرة أخرى.");}};
 form.onsubmit=event=>{event.preventDefault();finish(false);};const tick=()=>{const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));timer.textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");if(seconds===0)finish(true);};tick();interval=setInterval(tick,1000);
}
async function result(){
 const id=params.get("id");if(!id)return empty("لا توجد محاولة محددة.");
 const snap=await getDoc(doc(db,"examAttempts",id));if(!snap.exists()||snap.data().uid!==user.uid)return empty("المحاولة غير موجودة.");
 const d=snap.data(),passed=d.passed===true||(d.passingPercent!==undefined&&d.passingPercent!==null&&Number(d.percentage)>=Number(d.passingPercent));heading("نتيجة الاختبار",d.examTitle||"اختبار");
 const panel=el("section","platform-panel exam-result-panel");
 if(d.status==="graded"||d.status==="reviewed"){
  panel.append(el("div","score-number",d.score+" / "+d.maxScore),el("h2","",passed?"تم اجتياز الاختبار بنجاح 🎉":"لم تصل إلى درجة النجاح بعد"),el("p","muted","النسبة: "+(d.percentage??0)+"%"),el("p","muted","درجة النجاح المطلوبة: "+(d.passingPercent??"حسب إعداد الاختبار")+"%"),el("p","daily-challenge-reward","النقاط المكتسبة: "+(d.xpAwarded||0)+" XP"));
  if(passed){panel.append(el("div","exam-success-lock","🔒 تم قفل الاختبار بعد النجاح. لن تحتاج إلى إعادته."),btn("العودة إلى الاختبارات",()=>location.href="exams?subject="+encodeURIComponent(d.subjectId||""),"btn btn-secondary"));}
  else{panel.append(el("p","muted","تقدر تراجع مذاكرتك وتحاول مرة تانية. لم يتم قفل الاختبار."),btn("إعادة المحاولة",()=>location.href="exam?id="+encodeURIComponent(d.examId),"btn btn-primary"));}
 }else panel.append(el("h2","","تم استلام المحاولة"),el("p","muted","جارٍ تجهيز النتيجة. أعد تحميل الصفحة بعد لحظات."));
 root.append(panel);
}
async function notifications(){heading("الإشعارات","تنبيهات الإدارة.");const a=await rows("notifications",query(collection(db,"notifications"),where("published","==",true)));a.forEach(x=>{const p=el("article","platform-panel");p.append(el("h3","",x.title),el("p","",x.body));root.append(p);});if(!a.length)empty("لا توجد إشعارات.");}
async function community(){heading("مجتمع الطلاب","شارك سؤالًا أو معلومة تعليمية.");const f=el("form","platform-panel"),t=field("نص المشاركة","textarea"),b=el("button","btn btn-primary","نشر");b.type="submit";f.append(t.wrap,b);root.append(f);const list=el("section","platform-list");root.append(list);async function load(){list.replaceChildren();const a=await rows("communityPosts");a.sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0));a.forEach(x=>{const p=el("article","platform-panel");p.append(el("strong","",x.displayName||"طالب"),el("p","",x.body));list.append(p);});if(!a.length)list.append(el("p","platform-empty","لا توجد مشاركات."));}f.onsubmit=async e=>{e.preventDefault();const v=t.input.value.trim();if(v.length<3)return;await addDoc(collection(db,"communityPosts"),{uid:user.uid,displayName:user.displayName||"طالب",body:v,createdAt:serverTimestamp()});t.input.value="";load();};await load();}
async function messages(){heading("الرسائل","إرسال رسالة إلى الإدارة.");const f=el("form","platform-panel"),s=field("العنوان"),b=field("الرسالة","textarea"),send=el("button","btn btn-primary","إرسال");send.type="submit";f.append(s.wrap,b.wrap,send);f.onsubmit=async e=>{e.preventDefault();await addDoc(collection(db,"messages"),{uid:user.uid,email:user.email||"",subject:s.input.value.trim(),body:b.input.value.trim(),status:"new",createdAt:serverTimestamp()});msg("تم إرسال الرسالة.");f.reset();};root.append(f);}
async function gamification(){heading("إنجازاتي ونقاطي","تابع مستوى تقدمك والأوسمة التي حققتها وسجل مكافآتك.");const profileSnap=await getDoc(doc(db,"publicProfiles",user.uid)),profileData=profileSnap.data()||{},xp=Math.max(0,Number(profileData.xp)||0),weekXp=profileData.xpWeekKey===getCurrentWeekKey()?Math.max(0,Number(profileData.weeklyXp)||0):0,level=getLevel(xp),[transactions,attempts,challengeResponses,taskSubmissions,studyTasks]=await Promise.all([own("xpTransactions"),own("examAttempts"),own("challengeResponses"),own("gamificationSubmissions"),own("studyTasks")]);transactions.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));const gradedAttempts=attempts.filter(x=>["graded","reviewed"].includes(x.status)),examCount=gradedAttempts.length,challengeCount=challengeResponses.filter(x=>x.status==="reviewed"&&x.isCorrect===true).length,perfectExam=gradedAttempts.some(x=>Number(x.percentage)===100),streakDays=getVerifiedStreak(verifiedActivityRows({transactions,attempts,challenges:challengeResponses,submissions:taskSubmissions,studyTasks})),context={xp,examCount,challengeCount,perfectExam,streakDays};const hero=el("section","xp-hero"),top=el("div","xp-hero-top"),summary=el("div");summary.append(el("div","xp-total",xp.toLocaleString("ar-EG")+" XP"),el("div","xp-level","مستواك الحالي: "+level.name),el("p","xp-muted",level.next?"متبقي "+level.remaining.toLocaleString("ar-EG")+" نقطة للوصول إلى "+level.next.name:"وصلت إلى أعلى مستوى متاح."));const rank=el("div","xp-badge");rank.append(el("span","xp-badge-icon","🏅"),el("strong","",level.name));top.append(summary,rank);hero.append(top);const progress=el("div","xp-progress"),bar=el("span");bar.style.width=level.progress+"%";progress.append(bar);hero.append(progress,el("p","xp-muted",level.next?"تقدم المستوى التالي: "+level.progress+"%":"أعلى مستوى"),el("p","xp-muted","سلسلة النشاط التعليمي المعتمد: "+streakDays+" يوم"),el("p","xp-muted","نقاطك هذا الأسبوع: "+weekXp.toLocaleString("ar-EG")+" XP"));hero.append(achievementVideoAction("xp",{displayName:user.displayName||"طالب بوابة التمريض",xp,level:level.name,weeklyXp:weekXp,streakDays,badgeCount:BADGES.filter(b=>b.test(context)).length,photoURL:user.photoURL||profileData.photoURL||""}));root.append(hero);const levelPanel=el("section","platform-panel");levelPanel.append(el("h2","","سلم المستويات"));const levelGrid=el("div","platform-grid");LEVELS.forEach((item,i)=>{const active=xp>=item.min&&(item.max===Infinity||xp<=item.max),c=el("article","xp-badge"+(active?"":" is-locked"));c.append(el("span","xp-badge-icon",active?"🏆":"🔒"),el("div","",item.name+"\n"+item.min.toLocaleString("ar-EG")+" XP"+(item.max===Infinity?" فأكثر":" – "+item.max.toLocaleString("ar-EG"))));levelGrid.append(c);});levelPanel.append(levelGrid);root.append(levelPanel);const badgePanel=el("section","platform-panel");badgePanel.append(el("h2","","الأوسمة والإنجازات"));const badgeGrid=el("div","xp-badge-grid");BADGES.forEach(b=>{const earned=b.test(context),c=el("article","xp-badge"+(earned?"":" is-locked"));c.append(el("span","xp-badge-icon",earned?b.icon:"🔒"),el("div",""),);const info=c.lastChild;info.append(el("strong","",b.title),el("p","xp-muted",b.description),el("small","",earned?"تم الحصول على الوسام":"لم يتم تحقيق الشرط بعد"));badgeGrid.append(c);});badgePanel.append(badgeGrid);root.append(badgePanel);const taskPanel=el("section","platform-panel");taskPanel.append(el("h2","","المهام التعليمية"),el("p","xp-muted","المكافآت الصغيرة تراكمية؛ المهام المعتمدة والاختبارات تضيف نقاطًا أكبر حسب الجهد والنتيجة."));const taskItems=await rows("gamificationTasks",query(collection(db,"gamificationTasks"),where("published","==",true),where("gradeId","==",gradeId))),submissionItems=await rows("gamificationSubmissions",query(collection(db,"gamificationSubmissions"),where("uid","==",user.uid))),submissionMap=new Map(submissionItems.map(x=>[x.taskId,x]));if(!taskItems.length)taskPanel.append(el("p","platform-empty","لا توجد مهام تعليمية منشورة لصفك حاليًا."));taskItems.forEach(task=>{const card=el("article","xp-badge"),info=el("div","");info.append(el("strong","",task.title||"مهمة تعليمية"),el("p","xp-muted",task.description||""),el("small","xp-positive","المكافأة عند الاعتماد: "+(task.rewardXp||0)+" XP"));const submission=submissionMap.get(task.id);if(submission){const state=submission.status==="approved"?"تم الاعتماد — "+(submission.xpAwarded||0)+" XP":submission.status==="rejected"?"لم يتم اعتماد الطلب":"طلبك قيد مراجعة الإدارة";info.append(el("p","xp-muted",state));}else{const form=el("form",""),note=field("ملاحظتك عن إنجاز المهمة","textarea");note.input.maxLength=500;note.input.required=true;const send=el("button","btn btn-secondary","إرسال للمراجعة");send.type="submit";form.append(note.wrap,send);form.onsubmit=async event=>{event.preventDefault();send.disabled=true;try{await setDoc(doc(db,"gamificationSubmissions",task.id+"_"+user.uid),{uid:user.uid,taskId:task.id,note:note.input.value.trim(),status:"pending",submittedAt:serverTimestamp()});form.replaceChildren(el("p","xp-muted","تم إرسال المهمة للمراجعة. تُضاف النقاط بعد اعتماد الإدارة."));}catch(error){console.error(error);send.disabled=false;msg("تعذر إرسال المهمة. ربما سبق إرسالها.");}};info.append(form);}card.append(el("span","xp-badge-icon","🎯"),info);taskPanel.append(card);});root.append(taskPanel);const history=el("section","platform-panel");history.append(el("h2","","سجل نقاط الخبرة"));if(!transactions.length)history.append(el("p","platform-empty","لم تحصل على مكافآت بعد. شارك في الاختبارات والتحديات المعتمدة لبدء جمع النقاط."));else transactions.slice(0,30).forEach(t=>{const row=el("div","platform-list-item xp-history-item"),label=t.reason||"مكافأة تعليمية",date=t.createdAt?.toDate?t.createdAt.toDate().toLocaleDateString("ar-EG"):"";row.append(el("div","",label+"\n"+date),el("strong","xp-positive","+"+Number(t.amount||0)+" XP"));history.append(row);});root.append(history);root.append(btn("عرض لوحة المتصدرين",()=>location.href="leaderboard","btn btn-secondary"));}
async function leaderboard(){
 heading("نجوم بوابة التمريض","كل نقطة XP وراءها مجهود؛ نافس، اتقدم، وخلي إنجازك ظاهر.");
 const week=getCurrentWeekKey(),all=await rows("publicProfiles",query(collection(db,"publicProfiles"),limit(200))),visible=all.filter(x=>x.leaderboardHidden!==true);
 const overall=[...visible].sort((a,b)=>(Number(b.xp)||0)-(Number(a.xp)||0)),weekly=visible.filter(x=>x.xpWeekKey===week).sort((a,b)=>(Number(b.weeklyXp)||0)-(Number(a.weeklyXp)||0));
 const podium=el("section","ba-leader-hero"),intro=el("div","ba-leader-intro");intro.append(el("span","ba-leader-kicker","BAWABET HALL OF FAME"),el("h2","","مين نجم المنصة؟"),el("p","","أعلى الطلاب في نقاط الخبرة الحالية يتصدرون المشهد. الترتيب هنا يعرض XP فقط ولا يغيّر نظام نقاطك."));
 const leaders=el("div","ba-podium");
 if(!overall.length){leaders.append(el("p","platform-empty","لسه مفيش ترتيب ظاهر. ابدأ نشاطك التعليمي المعتمد وخلّي اسمك بين النجوم."));}
 else{
  const order=[overall[1],overall[0],overall[2]].filter(Boolean),labels=["المركز الثاني","نجم المنصة","المركز الثالث"],medals=["🥈","👑","🥉"];
  order.forEach((x,i)=>{const actualIndex=overall.indexOf(x),card=el("article","ba-podium-card"+(actualIndex===0?" is-champion":"")),medal=el("div","ba-podium-medal",medals[i]),avatar=el("div","ba-podium-avatar",(x.displayName||"ط").trim().slice(0,1)),name=el("strong","",x.displayName||"طالب بوابة التمريض"),caption=el("span","",labels[i]),score=el("b","",(Number(x.xp)||0).toLocaleString("ar-EG")+" XP");card.append(medal,avatar,name,caption,score);if(x.uid===user.uid)card.append(el("small","ba-you-tag","أنت هنا"));leaders.append(card);});
 }
 podium.append(intro,leaders);root.append(podium);
 const summary=el("section","ba-leader-stats");
 const myOverall=overall.findIndex(x=>x.uid===user.uid),myWeekly=weekly.findIndex(x=>x.uid===user.uid);
 [[ "عدد الطلاب في الترتيب",overall.length.toLocaleString("ar-EG"),"👥"],["مركزك العام",myOverall>=0?"#"+(myOverall+1).toLocaleString("ar-EG"):"—","🏆"],["مركزك هذا الأسبوع",myWeekly>=0?"#"+(myWeekly+1).toLocaleString("ar-EG"):"—","⚡"],["نقاطك هذا الأسبوع",(Number(visible.find(x=>x.uid===user.uid)?.weeklyXp)||0).toLocaleString("ar-EG")+" XP","📈"]].forEach(([label,value,icon])=>{const c=el("article","ba-leader-stat");c.append(el("span","",icon),el("small","",label),el("strong","",value));summary.append(c);});root.append(summary);
 function rankingPanel(title,subtitle,list,key,emptyText){const panel=el("section","platform-panel ba-ranking-panel"),head=el("div","ba-ranking-heading");head.append(el("div","",title),el("p","",subtitle));panel.append(head);if(!list.length)panel.append(el("p","platform-empty",emptyText));list.slice(0,30).forEach((x,i)=>{const row=el("article","ba-ranking-row"+(x.uid===user.uid?" is-current-user":"")),rank=el("span","ba-ranking-number",String(i+1).padStart(2,"0")),avatar=el("span","ba-ranking-avatar",(x.displayName||"ط").trim().slice(0,1)),person=el("div","ba-ranking-person");person.append(el("strong","",x.displayName||"طالب بوابة التمريض"),el("small","",i===0?"متصدر الترتيب":i<3?"ضمن أفضل 3 طلاب":"واصل التقدم"));row.append(rank,avatar,person,el("b","ba-ranking-score",(Number(x[key])||0).toLocaleString("ar-EG")+" XP"));if(x.uid===user.uid)row.append(el("span","ba-you-tag","أنت"));panel.append(row);});root.append(panel);}
 rankingPanel("ترتيب الأسبوع","منافسة تتجدد كل أسبوع حسب نقاط XP الأسبوعية.",weekly,"weeklyXp","لسه مفيش نقاط أسبوعية؛ ابدأ بأول إنجاز معتمد.");
 rankingPanel("الترتيب العام","رحلة طويلة من التعلم والاجتهاد — أعلى رصيد XP أولًا.",overall,"xp","لا توجد بيانات ترتيب حتى الآن.");
 
}
async function simulation(){heading("المحاكاة العملية","التدريبات التي تعتمدها الإدارة.");const a=await rows("simulations",query(collection(db,"simulations"),where("published","==",true),where("gradeId","==",gradeId))),g=el("section","platform-grid");a.forEach(x=>g.append(card(x.title||"محاكاة",x.description||"تدريب عملي","simulations/index?id="+encodeURIComponent(x.id))));if(!a.length)empty("لا توجد سيناريوهات محاكاة منشورة حتى الآن.");else root.append(g);}
const pages={dashboard,gamification,profile,library,bookmarks,"study-planner":planner,"daily-challenge":challenge,"quick-revision":revision,exams,exam,"exam-result":result,simulation,community,group:community,messages,notifications,leaderboard};
function clearInitialLoader(){root.querySelectorAll(".platform-empty").forEach(n=>{const text=n.textContent.trim();if(text==="جاري التحميل..."||text.startsWith("جاري تحميل"))n.remove();});}
setLoaderProgress(8,"بنستقبل بيانات تسجيل الدخول...");
onAuthStateChanged(auth,async u=>{if(!u){if(!blockedAccount)location.replace("login");return;}setLoaderProgress(20,"تم التحقق من الحساب، بنراجع بيانات الطالب...");if(!u.emailVerified){location.replace("verify-email");return;}user=u;try{const r=doc(db,"users",u.uid),profileSnap=await getDoc(r);if(!profileSnap.exists()){failLoader();clearInitialLoader();location.replace("register");return;}if(profileSnap.data()?.status==="suspended"||profileSnap.data()?.active===false){blockedAccount=true;failLoader();clearInitialLoader();await signOut(auth);location.replace("account-suspended.html");return;}setLoaderProgress(42,"بنحدد سنتك الدراسية ونجهّز مساحتك...");stopUserStatusWatch?.();stopUserStatusWatch=onSnapshot(r,snap=>{if(snap.exists()&&(snap.data()?.status==="suspended"||snap.data()?.active===false)){blockedAccount=true;stopUserStatusWatch?.();signOut(auth).finally(()=>location.replace("account-suspended.html"));}});gradeId=profileSnap.data()?.gradeId||"";if(!gradeId){failLoader();clearInitialLoader();location.replace("register");return;}const pub=doc(db,"publicProfiles",u.uid),ps=await getDoc(pub);if(!ps.exists())await setDoc(pub,{displayName:u.displayName||"طالب",xp:0,updatedAt:serverTimestamp()});setLoaderProgress(68,"بنحمّل محتوى الصفحة من قاعدة البيانات...");shell();await (pages[page]||dashboard)();try{await showDailyChallengePopup();}catch(challengeError){console.warn('Daily challenge popup skipped:',challengeError);}setLoaderProgress(92,"بنرتّب المحتوى ونعرضه بشكل مناسب...");document.dispatchEvent(new Event("bawabet:page-ready"));finishLoader();}catch(e){console.error(e);failLoader();clearInitialLoader();msg("تعذر تحميل الصفحة. تحقق من اتصال الإنترنت وصلاحيات الحساب، ثم أعد المحاولة.");document.dispatchEvent(new Event("bawabet:page-ready"));}});
