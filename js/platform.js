import {auth,db} from "./config.js";
import {onAuthStateChanged,signOut,updateProfile} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {collection,doc,getDoc,getDocs,addDoc,setDoc,deleteDoc,query,where,orderBy,limit,serverTimestamp,updateDoc,onSnapshot,runTransaction} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {LEVELS,BADGES,getLevel,getVerifiedStreak,getExamXp} from "./gamification.js";
const root=document.getElementById("appRoot"),page=root.dataset.page,params=new URLSearchParams(location.search);let user,gradeId,blockedAccount=false,stopUserStatusWatch=null;
function setLoaderProgress(value,message){const loader=document.getElementById("bawabetLoader");if(!loader)return;const n=Math.max(0,Math.min(100,Math.round(value))),fill=document.getElementById("loaderProgressFill"),label=document.getElementById("loaderPercent"),bar=document.getElementById("loaderProgress"),copy=document.getElementById("loaderMessage");if(fill)fill.style.width=n+"%";if(label)label.textContent=n.toLocaleString("ar-EG")+"%";if(bar)bar.setAttribute("aria-valuenow",String(n));if(copy&&message)copy.textContent=message;}
function finishLoader(){const loader=document.getElementById("bawabetLoader");if(!loader)return;setLoaderProgress(100,"كل حاجة جاهزة، أهلاً بيك في بوابة التمريض");loader.classList.add("is-complete");setTimeout(()=>loader.remove(),260);}
function failLoader(){const loader=document.getElementById("bawabetLoader");if(loader)loader.remove();}

const REMOVED_SUBJECT_IDS=new Set(["eCmUzXDs6VpI71WN14VO"]);
const isVisibleSubject=subject=>!REMOVED_SUBJECT_IDS.has(subject.id);
const $=s=>document.querySelector(s),el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!==undefined)n.textContent=x;return n;};
function msg(t){const n=$("#pageMessage");if(n){n.textContent=t;n.hidden=!t;}}
function card(t,d,u,m){const a=el("a","platform-card");a.href=u;a.append(el("h3","",t),el("p","",d||""),el("small","",m||""));return a;}
function btn(t,fn,cls="btn btn-primary"){const b=el("button",cls,t);b.type="button";b.onclick=fn;return b;}
function field(t,type="text",v=""){const l=el("label","platform-field",t),i=el(type==="textarea"?"textarea":"input");if(type!=="textarea")i.type=type;i.value=v;l.append(i);return {wrap:l,input:i};}
function heading(t,d){const h=el("section","platform-heading");h.append(el("p","eyebrow","BAWABET ALTAMREED"),el("h1","",t),el("p","muted",d));root.append(h);}
function empty(t){root.append(el("div","platform-empty",t));}
async function rows(name,q){const s=await getDocs(q||collection(db,name));return s.docs.map(d=>({id:d.id,...d.data()}));}
async function own(name){return rows(name,query(collection(db,name),where("uid","==",user.uid)));}
function shell(){const h=el("header","platform-header"),brand=el("a","platform-brand");brand.href="dashboard";const brandLogo=el("img","platform-brand-logo");brandLogo.src="assets/images/channel-logo.svg";brandLogo.alt="شعار قناة بوابة التمريض";brandLogo.width=48;brandLogo.height=48;brand.append(brandLogo,el("span","","بوابة التمريض"));const nav=el("nav","platform-nav");[["الرئيسية","dashboard"],["المواد","subjects"],["الملخصات والملفات","library"],["الاختبارات","exams"],["المراجعة","quick-revision"],["إنجازاتي","gamification"],["لوحة المتصدرين","leaderboard"],["ملفي","profile"]].forEach(([t,u])=>{const a=el("a","",t);a.href=u;if(location.pathname.endsWith(u))a.setAttribute("aria-current","page");nav.append(a);});nav.append(btn("تسجيل خروج",async()=>{await signOut(auth);location.replace("login");},"platform-logout-menu-btn"));const menuBtn=el("button","platform-menu-toggle","☰");menuBtn.type="button";menuBtn.setAttribute("aria-label","فتح قائمة التنقل");menuBtn.setAttribute("aria-expanded","false");menuBtn.setAttribute("aria-controls","student-platform-nav");nav.id="student-platform-nav";nav.hidden=true;menuBtn.addEventListener("click",()=>{const open=nav.hidden;nav.hidden=!open;menuBtn.setAttribute("aria-expanded",String(open));menuBtn.setAttribute("aria-label",open?"إغلاق قائمة التنقل":"فتح قائمة التنقل");menuBtn.textContent=open?"✕":"☰";});nav.addEventListener("click",event=>{if(event.target.closest("a")){nav.hidden=true;menuBtn.setAttribute("aria-expanded","false");menuBtn.setAttribute("aria-label","فتح قائمة التنقل");menuBtn.textContent="☰";}});const act=el("div","platform-actions");act.append(el("span","platform-user",user.displayName||user.email||"الطالب"));h.append(brand,menuBtn,nav,act);root.before(h);}
async function dailyChallengeData(){const items=await rows("dailyChallenges",query(collection(db,"dailyChallenges"),where("published","==",true),where("gradeId","==",gradeId)));items.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));const item=items[0];if(!item)return null;const published=item.publishedAt?.toDate?item.publishedAt.toDate():item.createdAt?.toDate?item.createdAt.toDate():null,created=published?published.getTime():0;if(!created||Date.now()-created>=86400000)return null;return item;}
async function showDailyChallengePopup(){const item=await dailyChallengeData();if(!item)return;const responseRef=doc(db,"challengeResponses",item.id+"_"+user.uid),old=await getDoc(responseRef);if(old.exists())return;const overlay=el("div","daily-challenge-overlay"),panel=el("section","daily-challenge-modal");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.append(el("p","daily-challenge-kicker","تحدي بوابة التمريض اليومي"),el("h2","",item.title||"تحدي اليوم"),el("p","daily-challenge-question",item.question||""),el("p","daily-challenge-reward","المكافأة بعد اعتماد الإدارة: "+Math.max(0,Math.min(40,(item.rewardXp==null?10:Number(item.rewardXp))))+" XP"));const form=el("form","daily-challenge-form");(item.choices||[]).forEach((choice,index)=>{const label=el("label","exam-option"),radio=el("input");radio.type="radio";radio.name="dailyChoice";radio.value=String(index);radio.required=true;label.append(radio,el("span","",choice));form.append(label);});const submit=el("button","btn btn-primary","إرسال الإجابة"),later=btn("لاحقًا",()=>overlay.remove(),"btn btn-secondary");submit.type="submit";form.append(submit,later);panel.append(form);overlay.append(panel);document.body.append(overlay);form.onsubmit=async event=>{event.preventDefault();const selectedIndex=Number(new FormData(form).get("dailyChoice"));submit.disabled=true;try{await runTransaction(db,async transaction=>{const oldResponse=await transaction.get(responseRef);if(oldResponse.exists())throw new Error("CHALLENGE_ALREADY_DONE");transaction.set(responseRef,{uid:user.uid,challengeId:item.id,selectedIndex,status:"pending",submittedAt:serverTimestamp()});});form.replaceChildren(el("p","platform-feedback","تم تسجيل إجابتك بنجاح، وهي الآن قيد مراجعة الإدارة. ستظهر النتيجة والنقاط بعد اعتمادها."),btn("إغلاق",()=>overlay.remove(),"btn btn-secondary"));}catch(error){console.error(error);submit.disabled=false;msg(error.message==="CHALLENGE_ALREADY_DONE"?"لقد أجبت عن تحدي اليوم بالفعل.":"تعذر حفظ الإجابة. حاول مرة أخرى.");}};}
async function study(){
 heading("ابدأ المذاكرة","اختار طريقك وابدأ رحلتك التعليمية من مكان واحد.");
 const grid=el("section","study-choice-grid");
 const subjects=el("a","study-choice-card study-choice-subjects");subjects.href="subjects";subjects.setAttribute("aria-label","الانتقال إلى المواد الدراسية");
 const subjectsTop=el("div","study-choice-top");subjectsTop.append(el("span","study-choice-icon","📚"));
 subjects.append(subjectsTop,el("h2","","المواد الدراسية"),el("p","","تصفح موادك الدراسية، واختر المادة ثم الدرس الذي تريد مذاكرته."),el("span","study-choice-action","استكشف المواد"));
 const library=el("a","study-choice-card study-choice-library");library.href="library";library.setAttribute("aria-label","الانتقال إلى الملخصات والملفات");
 const libraryTop=el("div","study-choice-top");libraryTop.append(el("span","study-choice-icon","📖"));
 library.append(libraryTop,el("h2","","الملخصات والملفات"),el("p","","وصل سريع إلى ملخصات المواد والملفات التعليمية المتاحة داخل المنصة."),el("span","study-choice-action","فتح الملفات والملخصات"));
 grid.append(subjects,library);root.append(grid);
}
async function dashboard(){
 heading("مساحتك التعليمية","كل ما تحتاجه لمتابعة دراستك وإنجازاتك في مكان واحد.");
 const [ss,ls,es,tasks,progress,profile]=await Promise.all([rows("subjects",query(collection(db,"subjects"),where("published","==",true),where("gradeId","==",gradeId))),rows("lessons",query(collection(db,"lessons"),where("published","==",true),where("gradeId","==",gradeId))),rows("exams",query(collection(db,"exams"),where("published","==",true),where("gradeId","==",gradeId))),own("studyTasks"),rows("users/"+user.uid+"/lessonProgress"),getDoc(doc(db,"publicProfiles",user.uid))]);
 const visibleSubjects=ss.filter(isVisibleSubject);const done=new Set(progress.filter(x=>x.completed).map(x=>x.lessonId||x.id)),xp=Math.max(0,Number(profile.data()?.xp)||0),count=ls.filter(x=>done.has(x.id)).length;
 const hero=el("section","student-home-hero"),copy=el("div","student-home-copy");copy.append(el("p","student-home-kicker","BAWABET ALTAMREED • LEARNING SPACE"),el("h2","","أهلاً بعودتك، "+(user.displayName||"طالب بوابة التمريض")),el("p","","رحلتك التعليمية تبدأ من هنا. تابع دروسك، راجع تقدمك، واستعد لاختباراتك."));const action=el("a","btn btn-primary","ابدأ المذاكرة");action.href="study";hero.append(copy,action);root.append(hero);
 const stats=el("section","student-home-stats");[["المواد المتاحة",visibleSubjects.length,"📚"],["الدروس المكتملة",count+" / "+ls.length,"✓"],["الاختبارات المتاحة",es.length,"📝"],["نقاط الخبرة",xp.toLocaleString("ar-EG"),"✦"]].forEach(([label,value,icon])=>{const c=el("article","student-home-stat");c.append(el("span","student-home-stat-icon",icon),el("strong","",String(value)),el("small","",label));stats.append(c);});root.append(stats);
 const main=el("section","student-home-columns"),courses=el("article","platform-panel student-home-panel"),head=el("div","student-home-section-head","تابع دراستك"),all=el("a","","كل المواد ←");all.href="subjects";head.append(all);courses.append(head);
 visibleSubjects.sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)).forEach(s=>{const row=el("a","student-home-course");row.href="subject?id="+encodeURIComponent(s.id);const rel=ls.filter(l=>l.subjectId===s.id),n=rel.filter(l=>done.has(l.id)).length,pct=rel.length?Math.round(n/rel.length*100):0,top=el("div","student-home-course-top");top.append(el("strong","",s.title||"مادة"),el("span","",pct+"%"));const bar=el("div","student-home-progress"),fill=el("span","");fill.style.width=pct+"%";bar.append(fill);row.append(top,el("small","",rel.length+" درس • "+n+" مكتمل"),bar);courses.append(row);});
 if(!visibleSubjects.length)courses.append(el("p","platform-empty","لا توجد مواد منشورة لصفك حتى الآن."));
 const side=el("article","platform-panel student-home-panel");side.append(el("div","student-home-section-head","مساحتك اليومية"));const shortcuts=[["لوحة المتصدرين","🏆","leaderboard"],["الملخصات والملفات","📚","library"],["بنك الاختبارات","📝","exams"],["المراجعة السريعة","🧠","quick-revision"],["مخطط المذاكرة","🗓️","study-planner"],["المحفوظات","🔖","bookmarks"],["مجتمع الطلاب","💬","community"]],sg=el("div","student-home-shortcuts");shortcuts.forEach(([t,i,u])=>{const a=el("a","student-home-shortcut");a.href=u;a.append(el("span","",i),el("strong","",t));sg.append(a);});side.append(sg);const pending=tasks.filter(x=>!x.done).length;side.append(el("p","student-home-hint",pending?"لديك "+pending+" مهمة دراسية لم تكتمل بعد.":"لا توجد مهام معلقة في مخطط مذاكرتك."));main.append(courses,side);root.append(main);
 const recent=el("section","student-home-recent");recent.append(el("div","student-home-section-head","دروس متاحة للبدء"));
 const starterSubjects=[
  {match:s=>/community\s*health\s*nursing/i.test(s.title||""),label:"Community Health Nursing"},
  {match:s=>/medical\s*surgical\s*nursing/i.test(s.title||""),label:"Medical surgical nursing Theoretical"},
  {match:s=>/general\s*surgery/i.test(s.title||""),label:"General Surgery"},
  {match:s=>/internal\s*medicine/i.test(s.title||""),label:"Internal Medicine"}
 ];
 const starterLessons=starterSubjects.map(group=>{
  const subject=ss.find(group.match);
  if(!subject)return null;
  const lesson=ls.filter(l=>l.subjectId===subject.id).sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0))[0];
  return lesson?{lesson,subject}:null;
 }).filter(Boolean);
 starterLessons.forEach(({lesson,subject})=>recent.append(card(lesson.title||"درس",subject.title||"افتح المحاضرة","lesson?id="+encodeURIComponent(lesson.id),"ابدأ التعلم")));
 if(!starterLessons.length)recent.append(el("p","platform-empty","ستظهر الدروس هنا بعد نشرها من الإدارة."));
 root.append(recent);
}
async function subjects(){
 heading("المواد الدراسية","استكشف المواد المنشورة لصفك وتابع مستوى تقدمك في كل مادة.");
 const [allItems,lessons,progress]=await Promise.all([rows("subjects",query(collection(db,"subjects"),where("published","==",true),where("gradeId","==",gradeId))),rows("lessons",query(collection(db,"lessons"),where("published","==",true),where("gradeId","==",gradeId))),rows("users/"+user.uid+"/lessonProgress")]);
 const items=allItems.filter(isVisibleSubject);const done=new Set(progress.filter(x=>x.completed).map(x=>x.lessonId||x.id)),grid=el("section","platform-grid");
 items.sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)).forEach(s=>{const rel=lessons.filter(l=>l.subjectId===s.id),n=rel.filter(l=>done.has(l.id)).length,pct=rel.length?Math.round(n/rel.length*100):0,c=card(s.title||"مادة",s.description||"ابدأ دراسة محتوى المادة","subject?id="+encodeURIComponent(s.id),rel.length+" درس • "+pct+"% مكتمل");c.classList.add("course-card");c.dataset.icon="📘";const bar=el("div","course-card-progress"),fill=el("span","");fill.style.width=pct+"%";bar.append(fill);c.append(bar);grid.append(c);});
 if(!items.length)empty("لا توجد مواد منشورة حتى الآن.");else root.append(grid);
}
async function subject(){
 const id=params.get("id");if(!id)return empty("لم يتم تحديد المادة.");if(REMOVED_SUBJECT_IDS.has(id))return empty("هذه المادة لم تعد متاحة.");const snap=await getDoc(doc(db,"subjects",id));if(!snap.exists()||!snap.data().published||snap.data().gradeId!==gradeId)return empty("المادة غير متاحة لصفك الدراسي.");
 const d=snap.data(),[chapters,lessons,progress]=await Promise.all([rows("chapters",query(collection(db,"chapters"),where("subjectId","==",id),where("published","==",true),where("gradeId","==",gradeId))),rows("lessons",query(collection(db,"lessons"),where("subjectId","==",id),where("published","==",true),where("gradeId","==",gradeId))),rows("users/"+user.uid+"/lessonProgress")]);
 const done=new Set(progress.filter(x=>x.completed).map(x=>x.lessonId||x.id)),complete=lessons.filter(x=>done.has(x.id)).length,pct=lessons.length?Math.round(complete/lessons.length*100):0,crumb=el("nav","academic-breadcrumb"),back=el("a","","المواد الدراسية");back.href="subjects";crumb.append(back,el("span","","/"),el("span","",d.title||"المادة"));root.append(crumb);heading(d.title||"المادة",d.description||"خطة تعلم المادة والفصول المرتبطة بها.");
 const overview=el("section","academic-overview");overview.append(el("div","academic-overview-stat",chapters.length+" فصل"),el("div","academic-overview-stat",lessons.length+" درس"),el("div","academic-overview-stat",complete+" درس مكتمل"),el("div","academic-overview-stat",pct+"% إنجاز"));const track=el("div","academic-progress-track"),fill=el("span","");fill.style.width=pct+"%";track.append(fill);overview.append(track);root.append(overview);
 const section=el("section","academic-content-section");section.append(el("div","student-home-section-head","محتويات المادة"));const grid=el("div","academic-chapter-grid");
 chapters.sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)).forEach((x,i)=>{const rel=lessons.filter(l=>l.chapterId===x.id),n=rel.filter(l=>done.has(l.id)).length,a=card(x.title||"Chapter",x.description||"استكشف موضوعات هذا الفصل","chapter?id="+encodeURIComponent(x.id),n+" / "+rel.length+" درس");a.classList.add("academic-chapter-card");a.dataset.icon=String(i+1).padStart(2,"0");grid.append(a);});
 lessons.filter(x=>!x.chapterId).sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)).forEach(x=>grid.append(card(x.title||"درس","درس مستقل غير مرتبط بفصل","lesson?id="+encodeURIComponent(x.id),"درس")));
 if(!chapters.length&&!lessons.some(x=>!x.chapterId))section.append(el("p","platform-empty","لا توجد فصول أو دروس منشورة لهذه المادة بعد."));else section.append(grid);root.append(section);
}
async function chapter(){
 const id=params.get("id");if(!id)return empty("لم يتم تحديد الفصل.");const snap=await getDoc(doc(db,"chapters",id));if(!snap.exists())return empty("الفصل غير موجود.");const ch=snap.data();if(REMOVED_SUBJECT_IDS.has(ch.subjectId)||!ch.published||ch.gradeId!==gradeId)return empty("الفصل غير متاح لصفك الدراسي.");
 const ss=await getDoc(doc(db,"subjects",ch.subjectId));if(!ss.exists()||!ss.data().published||ss.data().gradeId!==gradeId)return empty("المادة المرتبط بها الفصل غير متاحة.");
 const [lessons,progress]=await Promise.all([rows("lessons",query(collection(db,"lessons"),where("chapterId","==",id),where("published","==",true),where("gradeId","==",gradeId))),rows("users/"+user.uid+"/lessonProgress")]);lessons.sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));
 const done=new Set(progress.filter(x=>x.completed).map(x=>x.lessonId||x.id)),complete=lessons.filter(x=>done.has(x.id)).length,pct=lessons.length?Math.round(complete/lessons.length*100):0,crumb=el("nav","academic-breadcrumb"),back=el("a","","العودة إلى "+(ss.data().title||"المادة"));back.href="subject?id="+encodeURIComponent(ch.subjectId);crumb.append(back,el("span","","/"),el("span","",ch.title||"Chapter"));root.append(crumb);heading(ch.title||"Chapter",ch.description||"دروس ومفاهيم هذا الفصل.");
 const overview=el("section","academic-overview");overview.append(el("div","academic-overview-stat",lessons.length+" درس"),el("div","academic-overview-stat",complete+" مكتمل"),el("div","academic-overview-stat",pct+"% إنجاز"));const track=el("div","academic-progress-track"),fill=el("span","");fill.style.width=pct+"%";track.append(fill);overview.append(track);root.append(overview);
 const list=el("section","academic-lesson-list");list.append(el("div","student-home-section-head","مسار الفصل"));lessons.forEach((x,i)=>{const a=el("a","academic-lesson-row");a.href="lesson?id="+encodeURIComponent(x.id);a.append(el("span","academic-lesson-index",String(i+1).padStart(2,"0")),el("span","academic-lesson-main",x.title||"درس"),el("span","academic-lesson-status"+(done.has(x.id)?" is-done":""),done.has(x.id)?"مكتمل":"لم يبدأ"),el("span","academic-lesson-arrow","←"));list.append(a);});if(!lessons.length)list.append(el("p","platform-empty","لم تُنشر دروس داخل هذا الفصل بعد."));root.append(list);
}
function appendLessonBlock(parent,block){
 const type=block.type||"paragraph";
 if(type==="bilingual"){
  const section=el("section","lesson-bilingual-section");
  if(block.title)section.append(el("h3","lesson-bilingual-heading",block.title));
  const layout=el("div","lesson-bilingual-layout");
  const textColumn=el("div","lesson-bilingual-text");
  (Array.isArray(block.points)?block.points:[]).forEach((point,index)=>{
   const item=el("article","lesson-bilingual-point");
   item.append(el("span","lesson-point-number",String(index+1).padStart(2,"0")));
   if(point.en)item.append(el("p","lesson-point-en",point.en));
   if(point.ar)item.append(el("p","lesson-point-ar",point.ar));
   if(point.simple)item.append(el("p","lesson-point-simple",point.simple));
   if(point.visual?.imageUrl){
    const visual=point.visual;
    try{
     const url=new URL(visual.imageUrl,location.href);
     if(url.protocol==="https:"){
      const fig=el("figure","lesson-content-figure"),img=el("img","");
      img.src=url.href;img.alt=visual.alt||visual.title||"رسم تعليمي";
      img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
      fig.append(img);
      if(visual.title)fig.append(el("h4","lesson-point-visual-title",visual.title));
      if(visual.caption)fig.append(el("figcaption","",visual.caption));
      img.addEventListener("error",()=>{img.hidden=true;fig.append(el("p","lesson-image-fallback","تعذّر تحميل الصورة التعليمية لهذا الجزء."));},{once:true});
      item.append(fig);
     }
    }catch(error){console.warn("Skipped an invalid point illustration URL.",error);}
   }
   textColumn.append(item);
  });
  layout.append(textColumn);
  const illustrations=Array.isArray(block.illustrations)?block.illustrations:[];
  if(illustrations.length){
   const imageColumn=el("div","lesson-bilingual-illustrations");
   illustrations.forEach(illustration=>{
    if(!illustration||typeof illustration.url!=="string")return;
    try{
     const url=new URL(illustration.url,location.href);
     if(url.protocol!=="https:")return;
     const fig=el("figure","lesson-content-figure"),img=el("img","");
     img.src=url.href;img.alt=illustration.alt||illustration.caption||"صورة تعليمية";
     img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
     fig.append(img);
     if(illustration.caption)fig.append(el("figcaption","",illustration.caption));
     img.addEventListener("error",()=>{img.hidden=true;fig.append(el("p","lesson-image-fallback","تعذّر تحميل الصورة التعليمية. أعد المحاولة لاحقًا."));},{once:true});
     imageColumn.append(fig);
    }catch(error){console.warn("Skipped an invalid bilingual illustration URL.",error);}
   });
   if(imageColumn.childElementCount)layout.append(imageColumn);
  }
  section.append(layout);parent.append(section);return;
 }
 if(type==="visual"){
  const fig=el("figure","lesson-focus-visual"),img=el("img",""),imageUrl=new URL(block.imageUrl||"",location.href);
  if(imageUrl.protocol!=="https:"||imageUrl.origin!==location.origin)return;
  img.src=imageUrl.href;img.alt=block.alt||block.title||"رسم تعليمي";img.loading="lazy";img.decoding="async";fig.append(img);
  if(block.title)fig.append(el("h3","lesson-visual-title",block.title));
  if(block.caption)fig.append(el("figcaption","",block.caption));parent.append(fig);return;
 }
 if(type==="heading"||type==="subheading"){parent.append(el(type==="heading"?"h2":"h3","lesson-block-heading",block.text||""));return;}
 if(type==="paragraph"){parent.append(el("p","lesson-block-paragraph",block.text||""));return;}
 if(type==="image"){try{const imageUrl=new URL(block.url||"");if(imageUrl.protocol!=="https:")return;const fig=el("figure","lesson-figure"),img=el("img","");img.src=imageUrl.href;img.alt=block.alt||block.caption||"صورة تعليمية";img.loading="lazy";img.referrerPolicy="no-referrer";fig.append(img);if(block.caption)fig.append(el("figcaption","",block.caption));img.addEventListener("error",()=>{img.hidden=true;fig.append(el("p","lesson-image-fallback","تعذّر تحميل الصورة التعليمية."));},{once:true});parent.append(fig);}catch(error){console.warn("Skipped an invalid lesson image URL.");}return;}
 if(type==="illustrated"){try{
  const imageUrl=new URL(block.imageUrl||"",location.href);if(imageUrl.protocol!=="https:"||imageUrl.origin!==location.origin)throw new Error("Only same-origin HTTPS lesson images are allowed");
  const section=el("section","lesson-illustrated-block"),copy=el("div","lesson-illustrated-copy"),fig=el("figure","lesson-illustrated-figure"),img=el("img","lesson-inline-svg");
  if(block.title)copy.append(el("h3","lesson-illustrated-title",block.title));
  if(block.text)copy.append(el("p","lesson-block-paragraph",block.text));
  img.src=imageUrl.href;img.alt=block.alt||block.title||"رسم توضيحي تعليمي";img.loading="lazy";img.decoding="async";
  img.onerror=()=>{img.classList.add("lesson-visual-error");img.alt="تعذر تحميل الرسم التوضيحي";};
  fig.append(img);if(block.caption)fig.append(el("figcaption","",block.caption));section.append(copy,fig);parent.append(section);
 }catch(error){console.warn("Skipped invalid lesson illustration.",error);}return;}
 if(type==="keypoint"||type==="warning"){const box=el("aside",type==="warning"?"lesson-callout is-warning":"lesson-callout is-keypoint");box.append(el("strong","",block.title||(type==="warning"?"تنبيه":"نقطة مهمة")),el("p","",block.text||""));parent.append(box);return;}
 if(type==="list"){const list=el("ul","lesson-block-list");(block.items||[]).forEach(item=>list.append(el("li","",item)));parent.append(list);return;}
 if(type==="table"){const wrap=el("div","lesson-table-wrap"),table=el("table","lesson-content-table");(Array.isArray(block.rows)?block.rows:[]).forEach((row,i)=>{const tr=el("tr"),cells=Array.isArray(row)?row:(Array.isArray(row?.cells)?row.cells:[]);cells.forEach(cell=>tr.append(el(i===0?"th":"td","",cell)));table.append(tr);});wrap.append(table);parent.append(wrap);return;}
 if(type==="divider")parent.append(el("hr","lesson-divider"));
}
async function lesson(){
 const id=params.get("id");if(!id)return empty("لم يتم تحديد الدرس.");const snap=await getDoc(doc(db,"lessons",id));if(!snap.exists()||!snap.data().published||snap.data().gradeId!==gradeId)return empty("الدرس غير متاح لصفك الدراسي.");
 const d=snap.data();if(REMOVED_SUBJECT_IDS.has(d.subjectId))return empty("هذا الدرس لم يعد متاحًا.");const progressRef=doc(db,"users",user.uid,"lessonProgress",id),progressSnap=await getDoc(progressRef),isDone=!!progressSnap.data()?.completed;let subjectData=null,chapterData=null;
 if(d.subjectId){const s=await getDoc(doc(db,"subjects",d.subjectId));if(s.exists())subjectData=s.data();}if(d.chapterId){const c=await getDoc(doc(db,"chapters",d.chapterId));if(c.exists())chapterData=c.data();}
 const crumb=el("nav","academic-breadcrumb"),sub=el("a","",subjectData?.title||"المواد");sub.href=d.subjectId?"subject?id="+encodeURIComponent(d.subjectId):"subjects";crumb.append(sub);if(chapterData){crumb.append(el("span","","/"));const ch=el("a","",chapterData.title||"Chapter");ch.href="chapter?id="+encodeURIComponent(d.chapterId);crumb.append(ch);}crumb.append(el("span","","/"),el("span","",d.title||"الدرس"));root.append(crumb);
 heading(d.title||"الدرس","محاضرة أكاديمية للقراءة والفهم والمراجعة.");const article=el("article","lesson-reader"),meta=el("div","lesson-reader-meta");meta.append(el("span","",subjectData?.title||"محتوى تعليمي"),el("span","",chapterData?.title||"محاضرة"));article.append(meta);
 if(Array.isArray(d.objectives)&&d.objectives.length){const obj=el("section","lesson-objectives");obj.append(el("h2","","أهداف التعلم"));const ul=el("ul");d.objectives.forEach(x=>ul.append(el("li","",x)));obj.append(ul);article.append(obj);}
 const content=el("div","lesson-content-blocks");if(Array.isArray(d.contentBlocks)&&d.contentBlocks.length)d.contentBlocks.forEach(block=>appendLessonBlock(content,block));else String(d.content||"").split(/\n{2,}/).map(x=>x.trim()).filter(Boolean).forEach(t=>content.append(el("p","lesson-block-paragraph",t)));if(!content.childElementCount)content.append(el("p","platform-empty","لم تتم إضافة محتوى لهذا الدرس بعد."));article.append(content);
 if(Array.isArray(d.keyTerms)&&d.keyTerms.length){const terms=el("section","lesson-key-terms");terms.append(el("h2","","مصطلحات أساسية"));const list=el("div","lesson-term-list");d.keyTerms.forEach(t=>list.append(el("span","lesson-term",t)));terms.append(list);article.append(terms);}
 const actions=el("div","lesson-reader-actions"),bookmark=btn("حفظ في المحفوظات",async()=>{try{await setDoc(doc(db,"users",user.uid,"bookmarks",id),{itemId:id,type:"lesson",title:d.title||"درس",createdAt:serverTimestamp()});msg("تم حفظ الدرس.");}catch(e){console.error(e);msg("تعذر حفظ الدرس.");}},"btn btn-secondary");
 const complete=btn(isDone?"إلغاء إتمام الدرس":"تم إكمال الدرس",async()=>{try{const next=!complete.classList.contains("is-complete");await setDoc(progressRef,{lessonId:id,completed:next,title:d.title||"درس",subjectId:d.subjectId||"",chapterId:d.chapterId||"",updatedAt:serverTimestamp(),...(next?{completedAt:serverTimestamp()}:{})},{merge:true});complete.classList.toggle("is-complete",next);complete.textContent=next?"إلغاء إتمام الدرس":"تم إكمال الدرس";msg(next?"أحسنت! تم تسجيل إكمال الدرس.":"تم تحديث حالة الدرس.");}catch(e){console.error(e);msg("تعذر تحديث تقدمك. تحقق من نشر قواعد Firestore.");}},"btn btn-primary");if(isDone)complete.classList.add("is-complete");actions.append(bookmark,complete);article.append(actions);
 const footer=el("div","lesson-reader-footer");if(d.chapterId){const back=el("a","btn btn-secondary","العودة إلى الفصل");back.href="chapter?id="+encodeURIComponent(d.chapterId);footer.append(back);}article.append(footer);root.append(article);
}
async function library(){
 heading("الملخصات والملفات","اختر المادة الدراسية لفتح صفحة ملفاتها. ستظهر الملفات عند إضافتها من لوحة الإدارة.");
 const [libraryItems,subjects]=await Promise.all([
  rows("library",query(collection(db,"library"),where("published","==",true),where("gradeId","==",gradeId))),
  rows("subjects",query(collection(db,"subjects"),where("published","==",true),where("gradeId","==",gradeId)))
 ]);
 const groups=new Map();
 const addGroup=(key,title)=>{if(!groups.has(key))groups.set(key,{id:key,title,items:[]});return groups.get(key);};
 subjects.filter(isVisibleSubject).forEach(subject=>addGroup(subject.id,subject.title||"مادة دراسية"));
 libraryItems.forEach(item=>{
  const subject=subjects.find(s=>s.id===item.subjectId);
  const title=item.subjectTitle||subject?.title||(item.subjectId?"مادة دراسية":"المراجع العامة");
  const key=item.subjectId||("title:"+title);
  addGroup(key,title).items.push(item);
 });
 const categoryGrid=el("section","platform-grid");root.append(categoryGrid);
 function showGroup(group){
  categoryGrid.replaceChildren();
  const crumb=el("nav","academic-breadcrumb"),back=btn("كل المواد",renderCategories,"btn btn-secondary");
  crumb.append(back,el("span",""," / "),el("strong","",group.title));categoryGrid.append(crumb);
  if(!group.items.length){categoryGrid.append(el("p","platform-empty","لا توجد ملفات أو ملخصات مضافة لهذه المادة حاليًا."));return;}
  const grid=el("section","platform-grid");
  group.items.forEach(item=>{
   const c=el("article","platform-card library-resource-card");
   c.append(el("h3","",item.title||"ملف تعليمي"),el("p","",item.description||"ملف من المكتبة العلمية"),el("small","",item.type||"PDF"));
   const link=el("a","btn btn-primary","فتح داخل المنصة");const url=new URL(item.url,location.href);
   link.href="pdf-viewer?file="+encodeURIComponent(url.href)+"&title="+encodeURIComponent(item.title||"عرض الملف");c.append(link);grid.append(c);
  });
  categoryGrid.append(grid);
 }
 function renderCategories(){
  categoryGrid.replaceChildren();
  const visible=[...groups.values()].sort((a,b)=>(a.title||"").localeCompare(b.title||"","ar"));
  if(!visible.length){categoryGrid.append(el("p","platform-empty","لا توجد مواد منشورة لهذا الصف."));return;}
  visible.forEach(group=>{
   const c=card(group.title,"اضغط لفتح ملفات المادة","#",group.items.length?group.items.length+" ملف":"لا توجد ملفات بعد");
   c.classList.add("library-subject-card");c.dataset.icon="📚";
   c.addEventListener("click",event=>{event.preventDefault();showGroup(group);});categoryGrid.append(c);
  });
 }
 renderCategories();
}
async function profile(){
  heading("ملفي الشخصي","مساحتك الخاصة: بياناتك، تقدمك الدراسي، إنجازاتك، وذكريات رحلتك في بوابة التمريض.");
  const [studentSnap,publicSnap,attempts,transactions,tasks,bookmarksList,challengeResponses]=await Promise.all([
    getDoc(doc(db,"users",user.uid)),getDoc(doc(db,"publicProfiles",user.uid)),own("examAttempts"),own("xpTransactions"),own("studyTasks"),rows("users/"+user.uid+"/bookmarks"),own("challengeResponses")
  ]);
  const student=studentSnap.data()||{},publicData=publicSnap.data()||{},xp=Math.max(0,Number(publicData.xp)||0),level=getLevel(xp);
  transactions.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  attempts.sort((a,b)=>(b.submittedAt?.seconds||0)-(a.submittedAt?.seconds||0));
  const gradedAttempts=attempts.filter(x=>x.status==="graded"||x.status==="reviewed"),average=gradedAttempts.length?Math.round(gradedAttempts.reduce((n,x)=>n+(Number(x.percentage)||0),0)/gradedAttempts.length):0;
  const passed=gradedAttempts.filter(x=>Number(x.percentage)>=50).length,completedTasks=tasks.filter(x=>x.done).length;
  const examCount=transactions.filter(x=>x.sourceType==="exam").length,challengeCount=transactions.filter(x=>x.sourceType==="challenge").length,perfectExam=transactions.some(x=>x.sourceType==="exam"&&Number(x.percentage)===100),streakDays=getVerifiedStreak(transactions);
  const context={xp,examCount,challengeCount,perfectExam,streakDays},earned=BADGES.filter(b=>b.test(context)),next=level.next;
  const hero=el("section","student-profile-hero"),heroMain=el("div","student-profile-identity"),avatar=el("div","student-profile-avatar",(user.displayName||student.displayName||"ط").trim().slice(0,1).toUpperCase());
  const identity=el("div","");identity.append(el("p","student-profile-kicker","BAWABET ALTAMREED • STUDENT PROFILE"),el("h2","",user.displayName||student.displayName||"طالب بوابة التمريض"),el("p","student-profile-subtitle",student.gradeName||"الصف الدراسي"),el("span","student-profile-level",level.name));
  heroMain.append(avatar,identity);const xpBox=el("div","student-profile-xp");xpBox.append(el("span","student-profile-xp-label","إجمالي نقاط الخبرة"),el("strong","",xp.toLocaleString("ar-EG")),el("span","","XP"));hero.append(heroMain,xpBox);
  const progressWrap=el("div","student-profile-progress-wrap"),progressMeta=el("div","student-profile-progress-meta");progressMeta.append(el("span","",next?"التقدم نحو "+next.name:"وصلت إلى أعلى مستوى"),el("strong","",next?level.progress+"%":"MAX"));const track=el("div","student-profile-progress"),fill=el("span","");fill.style.width=level.progress+"%";track.append(fill);progressWrap.append(progressMeta,track,el("small","",next?"متبقي "+level.remaining.toLocaleString("ar-EG")+" XP للمستوى التالي":"إنجاز استثنائي!"));hero.append(progressWrap);root.append(hero);
  const stats=el("section","student-profile-stats");
  [[ "الاختبارات",attempts.length,"📝"],["اختبارات تم تصحيحها",gradedAttempts.length,"✅"],["متوسط الدرجات",average+"%","📊"],["مهام مكتملة",completedTasks,"🎯"],["الدروس المحفوظة",bookmarksList.length,"🔖"],["الأوسمة المكتسبة",earned.length,"🏅"],["التحديات المعتمدة",challengeCount,"⚡"],["أيام الاستمرارية",streakDays,"🔥"]].forEach(([label,value,icon])=>{const c=el("article","student-profile-stat");c.append(el("span","student-profile-stat-icon",icon),el("strong","",String(value)),el("small","",label));stats.append(c);});root.append(stats);
  const columns=el("section","student-profile-columns"),details=el("article","platform-panel student-profile-panel"),detailsTitle=el("div","student-profile-section-title");detailsTitle.append(el("h3","","المعلومات الشخصية"),el("span","","PROFILE"));details.append(detailsTitle);
  const name=field("الاسم الظاهر","text",user.displayName||student.displayName||""),email=field("البريد الإلكتروني","email",user.email||student.email||""),grade=field("الصف الدراسي","text",student.gradeName||"غير محدد");email.input.disabled=true;grade.input.disabled=true;
  details.append(name.wrap,email.wrap,grade.wrap,el("p","student-profile-note","لتغيير الصف الدراسي، تواصل مع إدارة المنصة حفاظًا على دقة سجلك الأكاديمي."));
  details.append(btn("حفظ التعديلات",async()=>{const value=name.input.value.trim();if(value.length<3||value.length>70)return msg("اكتب اسمًا من 3 إلى 70 حرفًا.");try{await updateProfile(user,{displayName:value});await updateDoc(doc(db,"users",user.uid),{displayName:value,updatedAt:serverTimestamp()});await setDoc(doc(db,"publicProfiles",user.uid),{displayName:value,updatedAt:serverTimestamp()},{merge:true});msg("تم تحديث بياناتك بنجاح.");identity.querySelector("h2").textContent=value;avatar.textContent=value.slice(0,1).toUpperCase();}catch(error){console.error(error);msg("تعذر حفظ التعديلات. حاول مرة أخرى.");}}));
  const account=el("p","student-profile-note","تاريخ إنشاء الحساب: "+(user.metadata?.creationTime?new Date(user.metadata.creationTime).toLocaleDateString("ar-EG"):"غير متاح"));details.append(account);
  const achievements=el("article","platform-panel student-profile-panel");achievements.append(el("div","student-profile-section-title", "الأوسمة والإنجازات"));const badgeGrid=el("div","student-profile-badges");BADGES.forEach(b=>{const unlocked=b.test(context),item=el("div","student-profile-badge"+(unlocked?"":" is-locked"));item.append(el("span","",unlocked?b.icon:"🔒"),el("strong","",b.title),el("small","",b.description));badgeGrid.append(item);});achievements.append(badgeGrid);columns.append(details,achievements);root.append(columns);
  const lower=el("section","student-profile-columns"),examPanel=el("article","platform-panel student-profile-panel");examPanel.append(el("div","student-profile-section-title","سجل الاختبارات"));if(!attempts.length)examPanel.append(el("p","platform-empty","لم تؤدِّ أي اختبار حتى الآن."));attempts.slice(0,6).forEach(a=>{const row=el("div","student-profile-record");row.append(el("div","",a.examTitle||"اختبار"),el("strong","",(a.status==="graded"||a.status==="reviewed")?(Number(a.percentage)||0)+"%":"قيد التصحيح"));examPanel.append(row);});
  const activity=el("article","platform-panel student-profile-panel");activity.append(el("div","student-profile-section-title","آخر مكافآتك"));if(!transactions.length)activity.append(el("p","platform-empty","لم تحصل على نقاط بعد. ابدأ بأول اختبار أو تحدٍّ!"));transactions.slice(0,6).forEach(t=>{const row=el("div","student-profile-record"),date=t.createdAt?.toDate?t.createdAt.toDate().toLocaleDateString("ar-EG"):"";row.append(el("div","",t.reason||"مكافأة تعليمية"),el("strong","student-profile-positive","+"+(Number(t.amount)||0)+" XP"),el("small","",date));activity.append(row);});lower.append(examPanel,activity);root.append(lower);
}
async function bookmarks(){heading("المحفوظات","الدروس التي حفظتها.");const a=await rows("users/"+user.uid+"/bookmarks"),g=el("section","platform-grid");a.forEach(x=>g.append(card(x.title,"محتوى محفوظ","lesson?id="+x.itemId)));if(!a.length)empty("لا توجد عناصر محفوظة.");else root.append(g);}
async function planner(){heading("مخطط المذاكرة","أضف مهامك وتابع إنجازها.");const f=el("form","platform-panel"),t=field("المهمة"),d=field("التاريخ","date"),s=el("button","btn btn-primary","إضافة");s.type="submit";f.append(t.wrap,d.wrap,s);root.append(f);const list=el("section","platform-list");root.append(list);async function load(){list.replaceChildren();const a=await own("studyTasks");a.forEach(x=>{const r=el("article","platform-list-item"),c=el("input");c.type="checkbox";c.checked=!!x.done;c.onchange=()=>updateDoc(doc(db,"studyTasks",x.id),{done:c.checked});r.append(c,el("strong","",x.title),el("small","",x.date||""),btn("حذف",async()=>{await deleteDoc(doc(db,"studyTasks",x.id));load();},"btn btn-secondary"));list.append(r);});if(!a.length)list.append(el("p","platform-empty","لا توجد مهام."));}f.onsubmit=async e=>{e.preventDefault();if(!t.input.value.trim())return;await addDoc(collection(db,"studyTasks"),{uid:user.uid,title:t.input.value.trim(),date:d.input.value,done:false,createdAt:serverTimestamp()});t.input.value="";load();};await load();}
async function challenge(){heading("التحدي اليومي","سؤال جديد يظهر لمدة 24 ساعة من وقت نشره.");const item=await dailyChallengeData();if(!item)return empty("لا يوجد تحدٍ نشط الآن. ينتهي كل تحدٍ بعد 24 ساعة من نشره.");const responseRef=doc(db,"challengeResponses",item.id+"_"+user.uid),old=await getDoc(responseRef);if(old.exists()){const d=old.data(),panel=el("section","platform-panel");panel.append(el("h2","",item.title||"تحدي اليوم"),el("p","",d.status==="reviewed"?(d.isCorrect?"إجابة صحيحة — حصلت على "+(d.xpAwarded||0)+" XP.":"تمت مراجعة إجابتك."):"تم تسجيل إجابتك، وهي قيد مراجعة الإدارة."));root.append(panel);return;}const panel=el("section","platform-panel"),form=el("form","challenge-form");panel.append(el("h2","",item.title||"التحدي اليومي"),el("p","",item.question||""),el("p","daily-challenge-reward","المكافأة بعد اعتماد الإدارة: "+Math.max(0,Math.min(40,(item.rewardXp==null?10:Number(item.rewardXp))))+" XP"));(item.choices||[]).forEach((choice,index)=>{const label=el("label","exam-option"),radio=el("input");radio.type="radio";radio.name="challengeAnswer";radio.value=String(index);radio.required=true;label.append(radio,el("span","",choice));form.append(label);});const submit=el("button","btn btn-primary","إرسال الإجابة للمراجعة");submit.type="submit";form.append(submit);panel.append(form);root.append(panel);form.onsubmit=async event=>{event.preventDefault();const selectedIndex=Number(new FormData(form).get("challengeAnswer"));submit.disabled=true;try{await runTransaction(db,async transaction=>{const response=await transaction.get(responseRef);if(response.exists())throw new Error("CHALLENGE_ALREADY_DONE");transaction.set(responseRef,{uid:user.uid,challengeId:item.id,selectedIndex,status:"pending",submittedAt:serverTimestamp()});});form.replaceChildren(el("p","platform-feedback","تم تسجيل إجابتك، وهي قيد مراجعة الإدارة. ستظهر النتيجة والنقاط بعد اعتمادها."));}catch(error){console.error(error);submit.disabled=false;msg(error.message==="CHALLENGE_ALREADY_DONE"?"لقد أجبت عن هذا التحدي بالفعل.":"تعذر تسجيل الإجابة؛ حاول مرة أخرى.");}};}
async function revision(){
 heading("المراجعة السريعة","راجع المفاهيم والمعلومات الأساسية من البطاقات التعليمية.");
 const items=await rows("revisionCards",query(collection(db,"revisionCards"),where("published","==",true),where("gradeId","==",gradeId)));
 const search=el("input","");search.type="search";search.placeholder="ابحث في بطاقات المراجعة...";search.className="revision-search";root.append(search);
 const grid=el("section","revision-grid");root.append(grid);
 function render(){grid.replaceChildren();const q=search.value.trim().toLocaleLowerCase("ar"),visible=items.filter(x=>[x.title,x.content].join(" ").toLocaleLowerCase("ar").includes(q));visible.forEach(x=>{const p=el("article","revision-card");p.append(el("span","revision-card-label","مراجعة سريعة"),el("h2","",x.title||"معلومة"),el("p","",x.content||""));grid.append(p);});if(!visible.length)grid.append(el("p","platform-empty",items.length?"لا توجد بطاقات تطابق بحثك.":"لا توجد بطاقات مراجعة منشورة."));}
 search.addEventListener("input",render);render();
}
async function exams(){
 heading("بنك الاختبارات","اختر المادة لعرض اختباراتك. ستظهر الاختبارات عند إضافتها من لوحة الإدارة.");
 const [items,subjects]=await Promise.all([
  rows("exams",query(collection(db,"exams"),where("published","==",true),where("gradeId","==",gradeId))),
  rows("subjects",query(collection(db,"subjects"),where("published","==",true),where("gradeId","==",gradeId)))
 ]);
 const grid=el("section","platform-grid");root.append(grid);
 function showSubject(subject){
  grid.replaceChildren();
  const crumb=el("nav","academic-breadcrumb"),back=btn("كل المواد",renderCategories,"btn btn-secondary");
  crumb.append(back,el("span",""," / "),el("strong","",subject.title||"المادة"));grid.append(crumb);
  const list=items.filter(x=>x.subjectId===subject.id);
  if(!list.length){grid.append(el("p","platform-empty","لا توجد اختبارات منشورة لهذه المادة حاليًا."));return;}
  const cards=el("section","platform-grid");
  list.forEach(x=>{
   const c=card(x.title||"اختبار",x.description||"اختبر فهمك للمحتوى","exam?id="+encodeURIComponent(x.id),(x.questions||[]).length+" سؤال • "+(x.duration||30)+" دقيقة");
   c.classList.add("exam-card");cards.append(c);
  });
  grid.append(cards);
 }
 function renderCategories(){
  grid.replaceChildren();
  const visible=subjects.filter(isVisibleSubject).sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));
  if(!visible.length){grid.append(el("p","platform-empty","لا توجد مواد منشورة لهذا الصف."));return;}
  visible.forEach(subject=>{
   const count=items.filter(x=>x.subjectId===subject.id).length;
   const c=card(subject.title||"مادة", "اضغط لفتح اختبارات المادة","#",count?count+" اختبار":"لا توجد اختبارات بعد");
   c.classList.add("exam-card");c.dataset.icon="📝";
   c.addEventListener("click",event=>{event.preventDefault();showSubject(subject);});grid.append(c);
  });
 }
 renderCategories();
}
async function exam(){
 const id=params.get("id");if(!id)return empty("لم يتم تحديد الاختبار.");
 const snap=await getDoc(doc(db,"exams",id));if(!snap.exists()||!snap.data().published||snap.data().gradeId!==gradeId)return empty("الاختبار غير متاح لصفك الدراسي.");
 const ex=snap.data(),questions=ex.questions||[],duration=Math.max(1,Number(ex.duration)||30);
 heading(ex.title||"الاختبار","أجب قبل انتهاء الوقت؛ سيُصحح الاختبار تلقائيًا وتظهر نتيجتك فور التسليم.");
 const timerPanel=el("section","platform-panel exam-timer-panel");timerPanel.append(el("strong","","الوقت المتبقي"),el("span","exam-countdown",duration+":00"));root.append(timerPanel);
 const form=el("form","platform-panel exam-form");questions.forEach((q,index)=>{const fieldset=el("fieldset","exam-question");fieldset.append(el("legend","",(index+1)+". "+q.text+" ("+(q.points||1)+" نقطة)"));(q.choices||[]).forEach((choice,choiceIndex)=>{const label=el("label","exam-option"),radio=el("input");radio.type="radio";radio.name="q"+index;radio.value=String(choiceIndex);radio.required=true;label.append(radio,el("span","",choice));fieldset.append(label);});form.append(fieldset);});
 const submit=el("button","btn btn-primary","تسليم وتصحيح فوري");submit.type="submit";form.append(submit);root.append(form);
 const timer=timerPanel.querySelector(".exam-countdown"),timerKey="bawabet_exam_deadline_"+user.uid+"_"+id;let deadline=Number(sessionStorage.getItem(timerKey))||Date.now()+duration*60000;sessionStorage.setItem(timerKey,String(deadline));let finished=false,interval;
 const finish=async auto=>{if(finished)return;if(!auto&&!form.reportValidity())return;if(!auto&&!confirm("هل تريد تسليم الاختبار وتصحيحه الآن؟"))return;finished=true;clearInterval(interval);submit.disabled=true;const answers=questions.map((q,index)=>{const value=new FormData(form).get("q"+index);return value===null?-1:Number(value);});try{const token=await auth.currentUser.getIdToken(),response=await fetch("https://api.bawabet-altamreed.com/api/exams/submit",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({examId:id,answers,duration,autoSubmitted:!!auto})}),data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"تعذر تصحيح الاختبار.");sessionStorage.removeItem(timerKey);location.href="exam-result?id="+encodeURIComponent(data.attemptId);}catch(error){console.error(error);finished=false;submit.disabled=false;msg(error.message||"تعذر إرسال الاختبار. تحقق من اتصال الإنترنت وحاول مرة أخرى.");}};
 form.onsubmit=event=>{event.preventDefault();finish(false);};const tick=()=>{const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));timer.textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");if(seconds===0)finish(true);};tick();interval=setInterval(tick,1000);
}
async function result(){const id=params.get("id");if(!id)return empty("لا توجد محاولة محددة.");const snap=await getDoc(doc(db,"examAttempts",id));if(!snap.exists()||snap.data().uid!==user.uid)return empty("المحاولة غير موجودة.");const d=snap.data();heading("نتيجة الاختبار",d.examTitle||"اختبار");const panel=el("section","platform-panel");if(d.status==="graded"||d.status==="reviewed"){panel.append(el("div","score-number",d.score+" / "+d.maxScore),el("h2","","تم تصحيح الاختبار تلقائيًا"),el("p","muted","النسبة: "+(d.percentage??0)+"%"),el("p","daily-challenge-reward","النقاط المكتسبة: "+(d.xpAwarded||0)+" XP"));if(d.xpAwarded===0)panel.append(el("p","muted","لم تصل إلى نسبة استحقاق مكافأة XP لهذا الاختبار، أو سبق حصولك على مكافأته."));}else panel.append(el("h2","","تم استلام المحاولة"),el("p","muted","جارٍ تجهيز النتيجة. أعد تحميل الصفحة بعد لحظات."));root.append(panel);}
async function notifications(){heading("الإشعارات","تنبيهات الإدارة.");const a=await rows("notifications",query(collection(db,"notifications"),where("published","==",true)));a.forEach(x=>{const p=el("article","platform-panel");p.append(el("h3","",x.title),el("p","",x.body));root.append(p);});if(!a.length)empty("لا توجد إشعارات.");}
async function community(){heading("مجتمع الطلاب","شارك سؤالًا أو معلومة تعليمية.");const f=el("form","platform-panel"),t=field("نص المشاركة","textarea"),b=el("button","btn btn-primary","نشر");b.type="submit";f.append(t.wrap,b);root.append(f);const list=el("section","platform-list");root.append(list);async function load(){list.replaceChildren();const a=await rows("communityPosts");a.sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0));a.forEach(x=>{const p=el("article","platform-panel");p.append(el("strong","",x.displayName||"طالب"),el("p","",x.body));list.append(p);});if(!a.length)list.append(el("p","platform-empty","لا توجد مشاركات."));}f.onsubmit=async e=>{e.preventDefault();const v=t.input.value.trim();if(v.length<3)return;await addDoc(collection(db,"communityPosts"),{uid:user.uid,displayName:user.displayName||"طالب",body:v,createdAt:serverTimestamp()});t.input.value="";load();};await load();}
async function messages(){heading("الرسائل","إرسال رسالة إلى الإدارة.");const f=el("form","platform-panel"),s=field("العنوان"),b=field("الرسالة","textarea"),send=el("button","btn btn-primary","إرسال");send.type="submit";f.append(s.wrap,b.wrap,send);f.onsubmit=async e=>{e.preventDefault();await addDoc(collection(db,"messages"),{uid:user.uid,email:user.email||"",subject:s.input.value.trim(),body:b.input.value.trim(),status:"new",createdAt:serverTimestamp()});msg("تم إرسال الرسالة.");f.reset();};root.append(f);}
async function gamification(){heading("إنجازاتي ونقاطي","تابع مستوى تقدمك والأوسمة التي حققتها وسجل مكافآتك.");const profileSnap=await getDoc(doc(db,"publicProfiles",user.uid)),xp=Math.max(0,Number(profileSnap.data()?.xp)||0),level=getLevel(xp),transactions=await rows("xpTransactions",query(collection(db,"xpTransactions"),where("uid","==",user.uid)));transactions.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));const examCount=transactions.filter(x=>x.sourceType==="exam").length,challengeCount=transactions.filter(x=>x.sourceType==="challenge").length,perfectExam=transactions.some(x=>x.sourceType==="exam"&&Number(x.percentage)===100),streakDays=getVerifiedStreak(transactions),context={xp,examCount,challengeCount,perfectExam,streakDays};const hero=el("section","xp-hero"),top=el("div","xp-hero-top"),summary=el("div");summary.append(el("div","xp-total",xp.toLocaleString("ar-EG")+" XP"),el("div","xp-level","مستواك الحالي: "+level.name),el("p","xp-muted",level.next?"متبقي "+level.remaining.toLocaleString("ar-EG")+" نقطة للوصول إلى "+level.next.name:"وصلت إلى أعلى مستوى متاح."));const rank=el("div","xp-badge");rank.append(el("span","xp-badge-icon","🏅"),el("strong","",level.name));top.append(summary,rank);hero.append(top);const progress=el("div","xp-progress"),bar=el("span");bar.style.width=level.progress+"%";progress.append(bar);hero.append(progress,el("p","xp-muted",level.next?"تقدم المستوى التالي: "+level.progress+"%":"أعلى مستوى"),el("p","xp-muted","سلسلة النشاط التعليمي المعتمد: "+streakDays+" يوم"));root.append(hero);const levelPanel=el("section","platform-panel");levelPanel.append(el("h2","","سلم المستويات"));const levelGrid=el("div","platform-grid");LEVELS.forEach((item,i)=>{const active=xp>=item.min&&(item.max===Infinity||xp<=item.max),c=el("article","xp-badge"+(active?"":" is-locked"));c.append(el("span","xp-badge-icon",active?"🏆":"🔒"),el("div","",item.name+"\n"+item.min.toLocaleString("ar-EG")+" XP"+(item.max===Infinity?" فأكثر":" – "+item.max.toLocaleString("ar-EG"))));levelGrid.append(c);});levelPanel.append(levelGrid);root.append(levelPanel);const badgePanel=el("section","platform-panel");badgePanel.append(el("h2","","الأوسمة والإنجازات"));const badgeGrid=el("div","xp-badge-grid");BADGES.forEach(b=>{const earned=b.test(context),c=el("article","xp-badge"+(earned?"":" is-locked"));c.append(el("span","xp-badge-icon",earned?b.icon:"🔒"),el("div",""),);const info=c.lastChild;info.append(el("strong","",b.title),el("p","xp-muted",b.description),el("small","",earned?"تم الحصول على الوسام":"لم يتم تحقيق الشرط بعد"));badgeGrid.append(c);});badgePanel.append(badgeGrid);root.append(badgePanel);const taskPanel=el("section","platform-panel");taskPanel.append(el("h2","","المهام التعليمية"));const taskItems=await rows("gamificationTasks",query(collection(db,"gamificationTasks"),where("published","==",true),where("gradeId","==",gradeId))),submissionItems=await rows("gamificationSubmissions",query(collection(db,"gamificationSubmissions"),where("uid","==",user.uid))),submissionMap=new Map(submissionItems.map(x=>[x.taskId,x]));if(!taskItems.length)taskPanel.append(el("p","platform-empty","لا توجد مهام تعليمية منشورة لصفك حاليًا."));taskItems.forEach(task=>{const card=el("article","xp-badge"),info=el("div","");info.append(el("strong","",task.title||"مهمة تعليمية"),el("p","xp-muted",task.description||""),el("small","xp-positive","المكافأة عند الاعتماد: "+(task.rewardXp||0)+" XP"));const submission=submissionMap.get(task.id);if(submission){const state=submission.status==="approved"?"تم الاعتماد — "+(submission.xpAwarded||0)+" XP":submission.status==="rejected"?"لم يتم اعتماد الطلب":"طلبك قيد مراجعة الإدارة";info.append(el("p","xp-muted",state));}else{const form=el("form",""),note=field("ملاحظتك عن إنجاز المهمة","textarea");note.input.maxLength=500;note.input.required=true;const send=el("button","btn btn-secondary","إرسال للمراجعة");send.type="submit";form.append(note.wrap,send);form.onsubmit=async event=>{event.preventDefault();send.disabled=true;try{await setDoc(doc(db,"gamificationSubmissions",task.id+"_"+user.uid),{uid:user.uid,taskId:task.id,note:note.input.value.trim(),status:"pending",submittedAt:serverTimestamp()});form.replaceChildren(el("p","xp-muted","تم إرسال المهمة للمراجعة. تُضاف النقاط بعد اعتماد الإدارة."));}catch(error){console.error(error);send.disabled=false;msg("تعذر إرسال المهمة. ربما سبق إرسالها.");}};info.append(form);}card.append(el("span","xp-badge-icon","🎯"),info);taskPanel.append(card);});root.append(taskPanel);const history=el("section","platform-panel");history.append(el("h2","","سجل نقاط الخبرة"));if(!transactions.length)history.append(el("p","platform-empty","لم تحصل على مكافآت بعد. شارك في الاختبارات والتحديات المعتمدة لبدء جمع النقاط."));else transactions.slice(0,30).forEach(t=>{const row=el("div","platform-list-item xp-history-item"),label=t.reason||"مكافأة تعليمية",date=t.createdAt?.toDate?t.createdAt.toDate().toLocaleDateString("ar-EG"):"";row.append(el("div","",label+"\n"+date),el("strong","xp-positive","+"+Number(t.amount||0)+" XP"));history.append(row);});root.append(history);root.append(btn("عرض لوحة المتصدرين",()=>location.href="leaderboard","btn btn-secondary"));}
async function leaderboard(){heading("لوحة المتصدرين","ترتيب النشاط بالنقاط.");const a=await rows("publicProfiles",query(collection(db,"publicProfiles"),orderBy("xp","desc"),limit(30)));a.filter(x=>x.leaderboardHidden!==true).forEach((x,i)=>root.append(el("article","platform-list-item",(i+1)+". "+(x.displayName||"طالب")+" — "+(x.xp||0)+" نقطة • "+getLevel(x.xp||0).name)));if(!a.length)empty("لا توجد بيانات بعد.");}
async function simulation(){heading("المحاكاة العملية","التدريبات التي تعتمدها الإدارة.");const a=await rows("simulations",query(collection(db,"simulations"),where("published","==",true),where("gradeId","==",gradeId))),g=el("section","platform-grid");a.forEach(x=>g.append(card(x.title||"محاكاة",x.description||"تدريب عملي","simulations/index?id="+encodeURIComponent(x.id))));if(!a.length)empty("لا توجد سيناريوهات محاكاة منشورة حتى الآن.");else root.append(g);}
const pages={dashboard,study,gamification,profile,subjects,subject,chapter,lesson,library,bookmarks,"study-planner":planner,"daily-challenge":challenge,"quick-revision":revision,exams,exam,"exam-result":result,simulation,community,group:community,messages,notifications,leaderboard};
function clearInitialLoader(){root.querySelectorAll(".platform-empty").forEach(n=>{const text=n.textContent.trim();if(text==="جاري التحميل..."||text.startsWith("جاري تحميل"))n.remove();});}
setLoaderProgress(8,"بنستقبل بيانات تسجيل الدخول...");
onAuthStateChanged(auth,async u=>{if(!u){if(!blockedAccount)location.replace("login");return;}setLoaderProgress(20,"تم التحقق من الحساب، بنراجع بيانات الطالب...");if(!u.emailVerified){location.replace("verify-email");return;}user=u;try{const r=doc(db,"users",u.uid),profileSnap=await getDoc(r);if(!profileSnap.exists()){failLoader();clearInitialLoader();location.replace("register");return;}if(profileSnap.data()?.status==="suspended"||profileSnap.data()?.active===false){blockedAccount=true;failLoader();clearInitialLoader();await signOut(auth);location.replace("account-suspended.html");return;}setLoaderProgress(42,"بنحدد سنتك الدراسية ونجهّز مساحتك...");stopUserStatusWatch?.();stopUserStatusWatch=onSnapshot(r,snap=>{if(snap.exists()&&(snap.data()?.status==="suspended"||snap.data()?.active===false)){blockedAccount=true;stopUserStatusWatch?.();signOut(auth).finally(()=>location.replace("account-suspended.html"));}});gradeId=profileSnap.data()?.gradeId||"";if(!gradeId){failLoader();clearInitialLoader();location.replace("register");return;}const pub=doc(db,"publicProfiles",u.uid),ps=await getDoc(pub);if(!ps.exists())await setDoc(pub,{displayName:u.displayName||"طالب",xp:0,updatedAt:serverTimestamp()});setLoaderProgress(68,"بنحمّل محتوى الصفحة من قاعدة البيانات...");shell();await (pages[page]||dashboard)();try{await showDailyChallengePopup();}catch(challengeError){console.warn('Daily challenge popup skipped:',challengeError);}setLoaderProgress(92,"بنرتّب المحتوى ونعرضه بشكل مناسب...");document.dispatchEvent(new Event("bawabet:page-ready"));finishLoader();}catch(e){console.error(e);failLoader();clearInitialLoader();msg("تعذر تحميل الصفحة. تحقق من اتصال الإنترنت وصلاحيات الحساب، ثم أعد المحاولة.");document.dispatchEvent(new Event("bawabet:page-ready"));}});
