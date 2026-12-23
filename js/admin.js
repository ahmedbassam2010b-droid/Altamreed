import {app,auth,db} from "./config.js";
import {getStorage,ref as storageRef,uploadBytes,getDownloadURL,deleteObject} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";
const storage=getStorage(app);
import {onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {collection,addDoc,getDocs,doc,getDoc,setDoc,deleteDoc,serverTimestamp,updateDoc,runTransaction,query,where,writeBatch} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {getExamXp,getCurrentWeekKey} from "./gamification.js";
const $=s=>document.querySelector(s),el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!==undefined)n.textContent=x;return n;},status=$("#adminStatus"),workspace=$("#adminWorkspace");
function report(t,state="info"){status.textContent=t;status.dataset.state=state;}function val(id){return $("#"+id)?.value?.trim()||"";}function checked(id){return !!$("#"+id)?.checked;}function failed(e){console.error(e);report("تعذر تنفيذ العملية. راجع صلاحيات Firestore. "+(e.code||""),"error");}
async function allowed(u){const s=await getDoc(doc(db,"admins",u.uid));return s.exists()&&s.data().active!==false;}
let gradesCache=[];
let editingExamId=null;
function resetExamEditor(){editingExamId=null;const form=$("#examForm");form?.reset();$("#questionsContainer")?.replaceChildren();const submit=form?.querySelector('button[type="submit"]')||[...(form?.querySelectorAll("button")||[])].filter(b=>!b.type||b.type==="submit").at(-1);if(submit)submit.textContent="إنشاء الاختبار";$("#cancelExamEdit")?.remove();const heading=form?.closest(".admin-panel")?.querySelector("h2");if(heading)heading.textContent="إنشاء اختبار";updateExamImportStatus("لم يتم استيراد أسئلة من ملف بعد.");}
async function openExamEditor(id,data){try{const [keySnap,subjectsSnap]=await Promise.all([getDoc(doc(db,"examAnswerKeys",id)),getDocs(collection(db,"subjects"))]);if(!keySnap.exists())return report("مفتاح الإجابات غير موجود؛ لم يتم فتح محرر الاختبار حتى لا تضيع الإجابات الصحيحة.","error");const keys=keySnap.data().correctIndexes||[],questions=data.questions||[];if(!questions.length||keys.length!==questions.length)return report("بيانات الأسئلة أو مفتاح الإجابات غير مكتملة؛ لم يتم تعديل الاختبار.","error");$("#examGrade").value=data.gradeId||"";const subjectSelect=$("#examSubject");subjectSelect.replaceChildren(new Option("اختر تصنيف الاختبار",""));subjectsSnap.docs.forEach(d=>{const x=d.data();if(x.gradeId===(data.gradeId||""))subjectSelect.add(new Option(x.title||"تصنيف",d.id));});subjectSelect.value=data.subjectId||"";await refreshExamChapters();$("#examChapter").value=data.chapterId||"";$("#examTitle").value=data.title||"";$("#examDescription").value=data.description||"";$("#examDuration").value=String(data.duration||30);$("#examRewardXp").value=String(data.rewardXp??20);$("#examPassPercent").value=String(data.passPercent??data.xpMinPercent??"");$("#examPublished").checked=data.published===true;$("#questionsContainer").replaceChildren();questions.forEach((q,i)=>{addQuestion();const editor=$("#questionsContainer").lastElementChild;editor.querySelector(".q-text").value=q.text||"";const add=editor.querySelector(".q-add-choice"),choices=Array.isArray(q.choices)?q.choices:[];while(editor.querySelectorAll(".q-choice").length<choices.length)add.click();[...editor.querySelectorAll(".q-choice")].forEach((input,j)=>input.value=choices[j]||"");editor.querySelector(".q-correct").value=String(Number(keys[i])||0);editor.querySelector(".q-points").value=String(q.points||1);});editingExamId=id;const form=$("#examForm"),submit=form.querySelector('button[type="submit"]')||[...form.querySelectorAll("button")].filter(b=>!b.type||b.type==="submit").at(-1);if(submit)submit.textContent="حفظ تعديلات الاختبار";if(!$("#cancelExamEdit")){const cancel=el("button","btn btn-secondary","إلغاء التعديل");cancel.type="button";cancel.id="cancelExamEdit";cancel.onclick=()=>{resetExamEditor();report("تم إلغاء وضع التعديل.");};submit?.before(cancel);}const heading=form.closest(".admin-panel")?.querySelector("h2");if(heading)heading.textContent="تعديل الاختبار";form.scrollIntoView({behavior:"smooth",block:"start"});report("تم تحميل بيانات الاختبار. راجع الأسئلة والإجابات والشابتر قبل الحفظ.","success");}catch(e){failed(e);}}
function refreshQuestionCorrectOptions(w){const select=w.querySelector(".q-correct"),current=select.value,count=w.querySelectorAll(".q-choice").length;select.replaceChildren();for(let i=0;i<count;i++)select.add(new Option(["الأول","الثاني","الثالث","الرابع","الخامس","السادس","السابع","الثامن"][i]||String(i+1),String(i)));select.value=Number(current)<count?current:"0";}
function addQuestion(){const w=el("fieldset","question-editor");w.innerHTML='<legend>سؤال</legend><label>نص السؤال<textarea class="q-text" required maxlength="1000"></textarea></label><div class="q-choices"></div><button type="button" class="btn btn-secondary q-add-choice">+ إضافة اختيار</button><label>الإجابة الصحيحة<select class="q-correct"></select></label><label>درجة السؤال<input class="q-points" type="number" min="1" max="100" step="1" value="1" required></label><button type="button" class="btn btn-danger q-remove-question">حذف السؤال</button>';const box=w.querySelector(".q-choices");function addChoice(){const count=box.querySelectorAll(".q-choice").length;if(count>=4)return report("الحد الأقصى 4 اختيارات للسؤال الواحد.","error");const label=el("label","","الاختيار "+(count+1)),input=el("input");input.className="q-choice";input.required=true;label.append(input);box.append(label);refreshQuestionCorrectOptions(w);}for(let i=0;i<2;i++)addChoice();w.querySelector(".q-add-choice").onclick=addChoice;w.querySelector(".q-remove-question").onclick=()=>w.remove();$("#questionsContainer").append(w);}

function currentWeekKey(){return getCurrentWeekKey();}
async function commitReview({uid,sourceType,sourceId,amount,reason,percentage,mutate}){const profileRef=doc(db,"publicProfiles",uid),txId=(sourceType+"_"+sourceId).replace(/[\\/#?]/g,"_"),txRef=doc(db,"xpTransactions",txId),week=currentWeekKey();await runTransaction(db,async transaction=>{const [profileSnap,txSnap]=await Promise.all([transaction.get(profileRef),transaction.get(txRef)]);if(txSnap.exists())throw new Error("XP_ALREADY_AWARDED");if(amount>0&&!profileSnap.exists())throw new Error("PUBLIC_PROFILE_MISSING");if(mutate)mutate(transaction);if(amount>0){const profile=profileSnap.data(),weekly=(profile.xpWeekKey===week?Number(profile.weeklyXp)||0:0)+amount;transaction.set(txRef,{uid,amount,sourceType,sourceId,reason,percentage:percentage??null,createdAt:serverTimestamp()});transaction.update(profileRef,{xp:(Number(profile.xp)||0)+amount,weeklyXp:weekly,xpWeekKey:week,updatedAt:serverTimestamp()});}});}
async function gradeAttempt(id,data){try{if(data.status!=="pending")return report("هذه المحاولة ليست قيد المراجعة أو سبق اعتمادها.","error");const [examSnap,keySnap]=await Promise.all([getDoc(doc(db,"exams",data.examId)),getDoc(doc(db,"examAnswerKeys",data.examId))]);if(!examSnap.exists()||!keySnap.exists())return report("تعذر العثور على الاختبار أو مفتاح إجابته.","error");const qs=examSnap.data().questions||[],keys=keySnap.data().correctIndexes||[];if(!qs.length||keys.length!==qs.length||!Array.isArray(data.answers)||data.answers.length!==qs.length||keys.some((v,i)=>!Number.isInteger(Number(v))||Number(v)<0||Number(v)>=(qs[i].choices||[]).length))return report("بيانات الاختبار أو مفتاح الإجابة غير مكتملة؛ لم يتم اعتماد الدرجة.","error");const review=qs.map((q,i)=>{const correctIndex=Number(keys[i]),selected=Number(data.answers?.[i]),points=Number(q.points)||1;return {question:q.text,selected,correctIndex,correct:selected===correctIndex,points};});const score=review.reduce((n,q)=>n+(q.correct?q.points:0),0),maxScore=review.reduce((n,q)=>n+q.points,0),percentage=maxScore?Math.round(score/maxScore*100):0,amount=getExamXp(percentage);await commitReview({uid:data.uid,sourceType:"exam",sourceId:id,amount,reason:"مكافأة نتيجة اختبار: "+(data.examTitle||examSnap.data().title||"اختبار"),percentage,mutate:transaction=>{transaction.set(doc(db,"examResults",id),{uid:data.uid,examId:data.examId,examTitle:data.examTitle||examSnap.data().title||"اختبار",score,maxScore,percentage,createdAt:serverTimestamp()});transaction.update(doc(db,"examAttempts",id),{status:"reviewed",score,maxScore,percentage,xpAwarded:amount,reviewedAt:serverTimestamp()});}});report("تم اعتماد النتيجة"+(amount?" وصرف "+amount+" XP":"؛ لا توجد مكافأة لهذه النسبة")+".","success");await refresh();}catch(e){if(e.message==="XP_ALREADY_AWARDED")report("تم صرف مكافأة هذه المحاولة بالفعل؛ لم يتم تكرارها.","error");else failed(e);}}
async function reviewChallengeResponse(id,data){try{if(data.status!=="pending")return report("إجابة التحدي تمت مراجعتها بالفعل أو ليست قيد المراجعة.","error");const [keySnap,challengeSnap]=await Promise.all([getDoc(doc(db,"challengeAnswerKeys",data.challengeId)),getDoc(doc(db,"dailyChallenges",data.challengeId))]);if(!keySnap.exists()||!challengeSnap.exists())return report("تعذر العثور على التحدي أو مفتاح إجابته.","error");const correctIndex=Number(keySnap.data().correctIndex),choices=challengeSnap.data().choices||[];if(!Number.isInteger(correctIndex)||correctIndex<0||correctIndex>=choices.length||!Number.isInteger(Number(data.selectedIndex))||Number(data.selectedIndex)<0||Number(data.selectedIndex)>=choices.length)return report("بيانات إجابة التحدي غير صالحة؛ لم يتم اعتمادها.","error");const correct=Number(data.selectedIndex)===correctIndex,amount=correct?Math.max(0,Math.min(40,Math.round(Number(challengeSnap.data().rewardXp??10)||0))):0;await commitReview({uid:data.uid,sourceType:"challenge",sourceId:id,amount,reason:"إجابة صحيحة في التحدي اليومي",mutate:transaction=>transaction.update(doc(db,"challengeResponses",id),{status:"reviewed",isCorrect:correct,xpAwarded:amount,reviewedAt:serverTimestamp()})});report(correct?"إجابة صحيحة؛ تم اعتماد "+amount+" XP.":"تمت مراجعة الإجابة؛ لا توجد نقاط لهذه المحاولة.","success");await refresh();}catch(e){if(e.message==="XP_ALREADY_AWARDED")report("سبق اعتماد مكافأة هذا التحدي.","error");else failed(e);}}
async function reviewTaskSubmission(id,data,approve){try{if(!approve){await updateDoc(doc(db,"gamificationSubmissions",id),{status:"rejected",reviewedAt:serverTimestamp()});report("تم رفض طلب إنجاز المهمة.","success");await refresh();return;}const taskSnap=await getDoc(doc(db,"gamificationTasks",data.taskId));if(!taskSnap.exists())return report("المهمة الأصلية غير موجودة.","error");const task=taskSnap.data(),amount=Math.max(0,Math.min(100,Number(task.rewardXp)||0));if(!amount)return report("قيمة مكافأة المهمة غير صحيحة.","error");await commitReview({uid:data.uid,sourceType:"task",sourceId:id,amount,reason:"إتمام مهمة تعليمية: "+(task.title||"مهمة"),mutate:transaction=>transaction.update(doc(db,"gamificationSubmissions",id),{status:"approved",xpAwarded:amount,reviewedAt:serverTimestamp()})});report("تم اعتماد المهمة وصرف "+amount+" XP.","success");await refresh();}catch(e){if(e.message==="XP_ALREADY_AWARDED")report("سبق صرف مكافأة هذه المهمة.","error");else failed(e);}}
async function reviewSimulationSubmission(id,data,approve){
 try{
  if(data.status!=="pending")return report("تمت مراجعة هذا الطلب بالفعل.","error");
  if(!approve){await updateDoc(doc(db,"simulationSubmissions",id),{status:"rejected",xpAwarded:0,reviewedAt:serverTimestamp()});report("تم رفض طلب المحاكاة.","success");await refresh();return;}
  const raw=prompt("حدد مكافأة XP بعد مراجعة الأداء (من 0 إلى 100):","20");
  if(raw===null)return;
  const amount=Number(raw);
  if(!Number.isInteger(amount)||amount<0||amount>100)return report("أدخل رقمًا صحيحًا من 0 إلى 100 XP.","error");
  const sourceId="hand-hygiene-lesson-03_"+data.uid;
  await commitReview({uid:data.uid,sourceType:"simulation",sourceId,amount,reason:"إتمام محاكاة Hand Hygiene — Fundamentals Lesson 03",mutate:transaction=>transaction.update(doc(db,"simulationSubmissions",id),{status:"approved",xpAwarded:amount,reviewedAt:serverTimestamp()})});
  report(amount?"تم اعتماد المحاكاة وصرف "+amount+" XP.":"تم اعتماد المحاكاة دون مكافأة XP.","success");
  await refresh();
 }catch(e){if(e.message==="XP_ALREADY_AWARDED")report("سبق صرف مكافأة هذه المحاكاة لهذا الطالب؛ لم يتم تكرارها.","error");else failed(e);}
}
async function openStudentEditor(uid,data){
 const dialog=el("dialog","admin-student-dialog"),form=el("form","admin-form"),title=el("h2","","تعديل بيانات الطالب"),name=el("input"),email=el("input"),grade=el("select"),state=el("select"),extra=el("textarea"),msg=el("p","muted","تعديل البريد يحدّث بريد تسجيل الدخول في Firebase أيضًا. الحقول الإضافية بصيغة JSON وتُحفظ كما هي.");
 name.value=data.displayName||"";name.required=true;name.maxLength=100;
 email.type="email";email.value=data.email||"";email.required=true;
 grade.add(new Option("اختر الصف",""));gradesCache.filter(g=>g.active!==false).forEach(g=>grade.add(new Option(g.name,g.id)));grade.value=data.gradeId||"";
 state.add(new Option("نشط","active"));state.add(new Option("موقوف","suspended"));state.value=data.status==="suspended"?"suspended":"active";
 const protectedKeys=new Set(["uid","displayName","email","gradeId","gradeName","status","createdAt","updatedAt","statusChangedAt","suspensionReason"]);
 const other={};Object.entries(data).forEach(([k,v])=>{if(protectedKeys.has(k)||v===undefined||typeof v==="function")return;if(v&&typeof v==="object"&&typeof v.toDate==="function")return;try{other[k]=JSON.parse(JSON.stringify(v));}catch{}});
 extra.value=JSON.stringify(other,null,2);extra.rows=9;
 const field=(label,input)=>{const wrap=el("label","",label);wrap.append(input);form.append(wrap);};
 form.append(title,msg);field("اسم الطالب",name);field("البريد الإلكتروني",email);field("الصف الدراسي",grade);field("حالة الحساب",state);field("بيانات إضافية (JSON)",extra);
 const actions=el("div","admin-top-actions"),save=el("button","btn btn-primary","حفظ التعديلات"),cancel=el("button","btn btn-secondary","إلغاء");save.type="submit";cancel.type="button";cancel.onclick=()=>dialog.close();actions.append(save,cancel);form.append(actions);dialog.append(form);document.body.append(dialog);dialog.showModal();
 form.onsubmit=async event=>{event.preventDefault();if(!name.value.trim()||!email.validity.valid||!gradesCache.some(g=>g.id===grade.value&&g.active!==false))return report("راجع الاسم والبريد والصف المختار.","error");let extraFields;try{extraFields=JSON.parse(extra.value||"{}");if(!extraFields||Array.isArray(extraFields)||typeof extraFields!=="object")throw new Error();}catch{return report("البيانات الإضافية يجب أن تكون كائن JSON صالحًا.","error");}
 const blocked=["uid","email","displayName","gradeId","gradeName","status","createdAt","updatedAt","admins","xp","weeklyXp","xpWeekKey"];if(Object.keys(extraFields).some(k=>blocked.includes(k)))return report("لا يمكن تعديل الحقول المحمية داخل البيانات الإضافية.","error");
 save.disabled=true;try{const token=await auth.currentUser.getIdToken(),response=await fetch("https://api.bawabet-altamreed.com/api/admin/student",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({uid,email:email.value.trim(),displayName:name.value.trim(),disabled:state.value==="suspended"})}),result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"تعذر تحديث حساب تسجيل الدخول.");
 const selected=gradesCache.find(g=>g.id===grade.value);await updateDoc(doc(db,"users",uid),{...extraFields,displayName:name.value.trim(),email:email.value.trim().toLowerCase(),gradeId:selected.id,gradeName:selected.name,status:state.value,statusChangedAt:serverTimestamp(),updatedAt:serverTimestamp()});
 const pub=doc(db,"publicProfiles",uid),snap=await getDoc(pub);if(snap.exists())await updateDoc(pub,{displayName:name.value.trim(),leaderboardHidden:state.value==="suspended"?true:snap.data().leaderboardHidden===true,updatedAt:serverTimestamp()});
 dialog.close();dialog.remove();report("تم تحديث بيانات الطالب والبريد والصف والحالة.","success");await refresh();
 }catch(e){console.error(e);report(e.message||"تعذر حفظ بيانات الطالب.","error");save.disabled=false;}
 };
 dialog.addEventListener("close",()=>dialog.remove(),{once:true});
}
async function listing(name,target,label){const box=$(target);if(!box)return;box.replaceChildren();const s=await getDocs(collection(db,name));if(s.empty){box.append(el("p","muted","لا توجد عناصر."));return;}s.docs.forEach(d=>{const data=d.data(),r=el("article","admin-item");r.append(el("strong","",label(data)),el("small","",d.id));const detail=data.body||data.content||data.question||data.description;if(detail)r.append(el("p","muted",String(detail).slice(0,220)));if(Array.isArray(data.answers))r.append(el("p","muted","إجابات الطالب (ترقيم الاختيار يبدأ من 1): "+data.answers.map(x=>Number(x)+1).join("، ")));if(name==="challengeResponses"&&Number.isInteger(data.selectedIndex))r.append(el("p","muted","اختيار الطالب: "+(data.selectedIndex+1)));if(["subjects","lessons","exams","library","revisionCards","dailyChallenges","simulations"].includes(name)&&!data.gradeId){const gradeSelect=el("select");gradeSelect.add(new Option("تحديد الصف",""));gradesCache.filter(g=>g.active!==false).forEach(g=>gradeSelect.add(new Option(g.name,g.id)));const assign=el("button","btn btn-secondary","ربط بالصف");assign.onclick=async()=>{if(!gradeSelect.value)return report("اختر الصف أولًا.","error");try{await updateDoc(doc(db,name,d.id),{gradeId:gradeSelect.value,updatedAt:serverTimestamp()});report("تم ربط المحتوى بالصف.","success");await refresh();}catch(e){failed(e);}};r.append(gradeSelect,assign);}if(typeof data.published==="boolean"){const t=el("button","btn btn-secondary",data.published?"إلغاء النشر":"نشر");t.onclick=async()=>{try{const patch={published:!data.published,updatedAt:serverTimestamp()};if(name==="dailyChallenges")patch.publishedAt=!data.published?serverTimestamp():null;await updateDoc(doc(db,name,d.id),patch);report("تم تحديث حالة النشر.","success");await refresh();}catch(e){failed(e);}};r.append(t);}if(name==="exams"){const edit=el("button","btn btn-secondary","تعديل");edit.onclick=()=>openExamEditor(d.id,data);r.append(edit);}
if(name==="users"){
 const state=el("p","muted",data.status==="suspended"?"حالة الحساب: موقوف": "حالة الحساب: نشط");
 r.append(state);
 const hide=el("button","btn btn-secondary","...");
 hide.textContent="جارٍ تحميل حالة الظهور";
 const suspend=el("button","btn btn-danger",data.status==="suspended"?"إعادة تفعيل الحساب":"إيقاف حساب الطالب");
 Promise.resolve().then(async()=>{
  try{
   const profileSnap=await getDoc(doc(db,"publicProfiles",d.id));
   const hidden=profileSnap.exists()&&profileSnap.data().leaderboardHidden===true;
   hide.textContent=hidden?"إظهار في المتصدرين":"إخفاء من المتصدرين";
   hide.onclick=async()=>{
    try{
     if(profileSnap.exists())await updateDoc(doc(db,"publicProfiles",d.id),{leaderboardHidden:!hidden,updatedAt:serverTimestamp()});
     else await setDoc(doc(db,"publicProfiles",d.id),{displayName:data.displayName||"طالب",xp:0,leaderboardHidden:true,updatedAt:serverTimestamp()});
     report(hidden?"تم إظهار الطالب في لوحة المتصدرين.":"تم إخفاء الطالب من لوحة المتصدرين.","success");await refresh();
    }catch(e){failed(e);}
   };
  }catch(e){hide.textContent="تعذر تحميل حالة المتصدرين";failed(e);}
 });
 suspend.onclick=async()=>{
  const stopping=data.status!=="suspended";
  if(!confirm(stopping?"سيتم منع الطالب من دخول المنصة وإخفاؤه من المتصدرين. هل تريد المتابعة؟":"سيتم إعادة تفعيل حساب الطالب. هل تريد المتابعة؟"))return;
  try{
   const reason=stopping?(prompt("سبب إيقاف الحساب (اختياري):","")||"قرار إداري"):"";
   await updateDoc(doc(db,"users",d.id),{status:stopping?"suspended":"active",suspensionReason:stopping?reason:"",statusChangedAt:serverTimestamp(),updatedAt:serverTimestamp()});
   if(stopping){
    const profileRef=doc(db,"publicProfiles",d.id),profileSnap=await getDoc(profileRef);
    if(profileSnap.exists())await updateDoc(profileRef,{leaderboardHidden:true,updatedAt:serverTimestamp()});
    else await setDoc(profileRef,{displayName:data.displayName||"طالب",xp:0,leaderboardHidden:true,updatedAt:serverTimestamp()});
   }
   report(stopping?"تم إيقاف حساب الطالب وإخفاؤه من المتصدرين.":"تمت إعادة تفعيل حساب الطالب. ويمكن إظهاره في المتصدرين من الزر الآخر.","success");await refresh();
  }catch(e){failed(e);}
 };
 r.append(hide,suspend);
}
if(name==="examAttempts"&&data.status==="pending"){const g=el("button","btn btn-primary","مراجعة وتصحيح");g.onclick=()=>gradeAttempt(d.id,data);r.append(g);}if(name==="simulationSubmissions"&&data.status==="pending"){const approve=el("button","btn btn-primary","مراجعة واعتماد XP");approve.onclick=()=>reviewSimulationSubmission(d.id,data,true);const reject=el("button","btn btn-danger","رفض الطلب");reject.onclick=()=>reviewSimulationSubmission(d.id,data,false);r.append(el("p","muted","النتيجة: "+data.score+"% — الخطوات: "+data.completedSteps+"/"+data.totalSteps+" — الزمن: "+data.elapsedSeconds+" ثانية"));if(Array.isArray(data.mistakes)&&data.mistakes.length)r.append(el("p","muted","ملاحظات المحاولة: "+data.mistakes.map(x=>x.message).join("؛ ")));r.append(approve,reject);}if(name==="simulationSubmissions"&&data.status!=="pending")r.append(el("small","",data.status==="approved"?"تم الاعتماد — "+(data.xpAwarded||0)+" XP":"تم الرفض"));if(name==="gamificationSubmissions"&&data.status==="pending"){const approve=el("button","btn btn-primary","اعتماد وصرف المكافأة");approve.onclick=()=>reviewTaskSubmission(d.id,data,true);const reject=el("button","btn btn-danger","رفض الطلب");reject.onclick=()=>reviewTaskSubmission(d.id,data,false);r.append(approve,reject);}if(name==="gamificationSubmissions"&&data.status!=="pending")r.append(el("small","",data.status==="approved"?"تم الاعتماد — "+(data.xpAwarded||0)+" XP":"مرفوض"));if(name==="challengeResponses"&&data.status==="pending"){const g=el("button","btn btn-primary","مراجعة واعتماد");g.onclick=()=>reviewChallengeResponse(d.id,data);r.append(g);}if(name==="examAttempts"&&(data.status==="graded"||data.status==="reviewed"))r.append(el("small","", "النتيجة: "+(data.score||0)+"/"+(data.maxScore||0)+" • "+(data.xpAwarded||0)+" XP"));if(name==="examAttempts"&&data.status==="reviewed"&&Number(data.xpAwarded)>0)r.append(el("small","", "المكافأة: "+data.xpAwarded+" XP"));if(name==="challengeResponses"&&(data.status==="graded"||data.status==="reviewed"))r.append(el("small","",data.isCorrect?"إجابة صحيحة — "+(data.xpAwarded||0)+" XP":"إجابة غير صحيحة — 0 XP"));if(["subjects","chapters","lessons","users"].includes(name)){const edit=el("button","btn btn-secondary",name==="users"?"تعديل بيانات الطالب":"تعديل");edit.onclick=async()=>{try{if(name==="subjects"){const title=prompt("اسم المادة:",data.title||"");if(title===null)return;const description=prompt("وصف المادة:",data.description||"");if(description===null)return;const term=prompt("الفصل الدراسي:",data.term||"");if(term===null)return;const gradeId=prompt("معرّف الصف الدراسي:",data.gradeId||"");if(gradeId===null)return;if(!gradesCache.some(g=>g.id===gradeId&&g.active!==false))return report("معرّف الصف غير صحيح أو غير نشط.","error");await updateDoc(doc(db,name,d.id),{title:title.trim(),description:description.trim(),term:term.trim(),gradeId,year:gradesCache.find(g=>g.id===gradeId).name,grade:gradesCache.find(g=>g.id===gradeId).name,updatedAt:serverTimestamp()});}
else if(name==="chapters"){const title=prompt("اسم الفصل:",data.title||"");if(title===null)return;const description=prompt("وصف الفصل:",data.description||"");if(description===null)return;const order=Number(prompt("ترتيب الفصل:",String(data.order||1)));if(!Number.isInteger(order)||order<1)return report("الترتيب يجب أن يكون رقمًا صحيحًا موجبًا.","error");await updateDoc(doc(db,name,d.id),{title:title.trim(),description:description.trim(),order,updatedAt:serverTimestamp()});}
else if(name==="lessons"){const title=prompt("عنوان الدرس:",data.title||"");if(title===null)return;const content=prompt("محتوى الدرس:",data.content||"");if(content===null)return;const order=Number(prompt("ترتيب الدرس:",String(data.order||1)));if(!Number.isInteger(order)||order<1)return report("الترتيب يجب أن يكون رقمًا صحيحًا موجبًا.","error");await updateDoc(doc(db,name,d.id),{title:title.trim(),content,order,updatedAt:serverTimestamp()});}
else {openStudentEditor(d.id,data);return;}
report("تم حفظ التعديلات.","success");await refresh();}catch(e){failed(e);}};r.append(edit);}if(name!=="xpTransactions"){const b=el("button","btn btn-danger",name==="users"?"حذف الطالب":"حذف");b.onclick=async()=>{try{if(name==="chapters"){await deleteChapterCascade(d.id,data);return;}if(name==="users"){if(!confirm("سيتم حذف حساب تسجيل الدخول وملف الطالب وإخفاء ملفه العام. ستظل محاولات ونتائج الاختبارات وسجلات XP محفوظة كسجلات تاريخية. لا يمكن التراجع عن حذف الحساب. هل تريد المتابعة؟"))return;const token=await auth.currentUser.getIdToken(),response=await fetch("https://api.bawabet-altamreed.com/api/admin/student?uid="+encodeURIComponent(d.id),{method:"DELETE",headers:{authorization:"Bearer "+token}}),result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"تعذر حذف حساب الطالب.");report("تم حذف حساب الطالب مع الاحتفاظ بمحاولاته ونتائجه وسجلات XP.", "success");await refresh();return;}if(!confirm("تأكيد الحذف؟"))return;await deleteDoc(doc(db,name,d.id));r.remove();}catch(e){console.error(e);report(e.message||"تعذر تنفيذ الحذف.","error");}};r.append(b);}box.append(r);});}
async function deleteChapterCascade(chapterId,chapterData){
 const all=await getDocs(query(collection(db,"chapters"),where("subjectId","==",chapterData.subjectId),where("gradeId","==",chapterData.gradeId)));
 const normalize=t=>String(t||"").normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("ar");
 const aliases=all.docs.filter(d=>normalize(d.data().title)===normalize(chapterData.title));
 const ids=new Set(aliases.map(d=>d.id));ids.add(chapterId);
 const exams=await getDocs(query(collection(db,"exams"),where("subjectId","==",chapterData.subjectId)));
 const related=exams.docs.filter(d=>ids.has(d.data().chapterId)||(d.data().gradeId===chapterData.gradeId&&normalize(d.data().chapterTitle)===normalize(chapterData.title)));
 const title=chapterData.title||"هذا الشابتر";
 if(!confirm("حذف الشابتر: "+title+"\nسيتم حذف "+ids.size+" سجل شابتر و"+related.length+" اختبارًا ومفاتيح إجاباتها.\\nستظل محاولات الطلاب ونتائجهم وسجلات XP محفوظة.\\nهل أنت متأكد؟"))return;
 const refs=[...aliases.map(d=>d.ref),...related.flatMap(d=>[d.ref,doc(db,"examAnswerKeys",d.id)])];
 await batchDeleteRefs(refs);
 report("تم حذف الشابتر «"+title+"» وكل سجلاته واختباراته ومفاتيحها. السجلات التاريخية محفوظة.","success");await refresh();
}
async function refreshChapterManager(){
 const grade=$("#chapterManagerGrade"),subject=$("#chapterManagerSubject"),box=$("#chapterManagerList");if(!grade||!subject||!box)return;
 const [grades,subjects]=await Promise.all([getDocs(collection(db,"grades")),getDocs(collection(db,"subjects"))]);
 const selectedGrade=grade.value,selectedSubject=subject.value;
 grade.replaceChildren(new Option("اختر الصف",""));grades.docs.map(d=>({id:d.id,...d.data()})).filter(x=>x.active!==false).forEach(x=>grade.add(new Option(x.name,x.id)));if(selectedGrade)grade.value=selectedGrade;
 subject.replaceChildren(new Option("اختر المادة",""));subjects.docs.map(d=>({id:d.id,...d.data()})).filter(x=>x.gradeId===grade.value).forEach(x=>subject.add(new Option(x.title||"مادة",x.id)));if(selectedSubject)subject.value=selectedSubject;
 box.replaceChildren();if(!grade.value||!subject.value){box.append(el("p","muted","اختر الصف والمادة لعرض الشباتر."));return;}
 const snap=await getDocs(query(collection(db,"chapters"),where("gradeId","==",grade.value),where("subjectId","==",subject.value)));
 const groups=new Map(),norm=t=>String(t||"").normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("ar");
 snap.docs.forEach(d=>{const key=norm(d.data().title)||d.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(d);});
 if(!groups.size){box.append(el("p","muted","لا توجد شباتر مسجلة لهذه المادة."));return;}
 [...groups.values()].sort((a,b)=>(Number(a[0].data().order)||999)-(Number(b[0].data().order)||999)).forEach(items=>{
  const data=items[0].data(),row=el("article","admin-item");row.append(el("strong","",data.title||"شابتر"),el("small","",items.length+" سجل مرتبط"));
  const edit=el("button","btn btn-secondary","تعديل الشابتر");edit.onclick=async()=>{const title=prompt("اسم الشابتر:",data.title||"");if(title===null)return;if(!title.trim())return report("اكتب اسم الشابتر.","error");const description=prompt("وصف الشابتر:",data.description||"");if(description===null)return;const order=Number(prompt("ترتيب الشابتر:",String(data.order||1)));if(!Number.isInteger(order)||order<1)return report("الترتيب يجب أن يكون رقمًا صحيحًا موجبًا.","error");try{await Promise.all(items.map(d=>updateDoc(d.ref,{title:title.trim(),description:description.trim(),order,updatedAt:serverTimestamp()})));report("تم تعديل الشابتر وسجلاته المكررة.","success");await refreshChapterManager();await refresh();}catch(e){failed(e);}};
  const del=el("button","btn btn-danger","حذف الشابتر واختباراته");del.onclick=()=>deleteChapterCascade(items[0].id,data);row.append(edit,del);box.append(row);
 });
}
async function refreshGrades(){const snapshot=await getDocs(collection(db,"grades"));const grades=snapshot.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));gradesCache=grades;const ids=["examGrade","resourceGrade","revisionGrade","challengeGrade","simulationGrade","gamificationTaskGrade"];ids.forEach(id=>{const s=$("#"+id);if(!s)return;s.replaceChildren(new Option("اختر الصف",""));grades.filter(g=>g.active!==false).forEach(g=>s.add(new Option(g.name,g.id)));});const box=$("#gradesList");if(box){box.replaceChildren();if(!grades.length)box.append(el("p","muted","لم تتم إضافة صفوف بعد."));grades.forEach(g=>{const row=el("div","admin-item");row.append(el("strong","",g.name||"صف بدون اسم"));const edit=el("button","btn btn-secondary","تعديل الاسم");edit.onclick=async()=>{const name=prompt("اكتب اسم الصف الجديد:",g.name||"");if(!name||!name.trim())return;try{await updateDoc(doc(db,"grades",g.id),{name:name.trim(),updatedAt:serverTimestamp()});report("تم تعديل الصف.","success");await refresh();}catch(e){failed(e);}};const toggle=el("button","btn btn-secondary",g.active===false?"تفعيل":"إيقاف");toggle.onclick=async()=>{try{await updateDoc(doc(db,"grades",g.id),{active:g.active===false,updatedAt:serverTimestamp()});report("تم تحديث حالة الصف.","success");await refresh();}catch(e){failed(e);}};row.append(edit,toggle);box.append(row);});}return grades;}
async function refresh(){
 const grades=await refreshGrades();
 const subjects=await getDocs(collection(db,"subjects"));
 const examSelect=$("#examSubject");if(examSelect){examSelect.replaceChildren(new Option("اختر تصنيف الاختبار",""));subjects.docs.forEach(d=>{const x=d.data();if(x.gradeId===val("examGrade")||!val("examGrade"))examSelect.add(new Option(x.title||"تصنيف",d.id));});}
 await refreshExamChapters();
 await refreshChapterManager();
 const resourceSubject=$("#resourceSubject");if(resourceSubject){const selected=resourceSubject.value;resourceSubject.replaceChildren(new Option("اختر المادة",""));subjects.docs.forEach(d=>{const x=d.data();if(x.gradeId===val("resourceGrade"))resourceSubject.add(new Option(x.title||"مادة",d.id));});if(selected)resourceSubject.value=selected;await refreshLibraryChapters();}
 await listing("exams","#examsList",d=>d.title||"اختبار");
 await listing("examAttempts","#examAttemptsList",d=>(d.examTitle||"محاولة اختبار")+" — "+(d.status==="graded"?"تم التصحيح تلقائيًا":d.status==="reviewed"?"تمت المراجعة":"قيد المراجعة"));
 await listing("challengeResponses","#challengeResponsesList",d=>"إجابة تحدٍ — "+(d.status||"قيد المراجعة"));
 await listing("library","#libraryList",d=>d.title||"مورد");
 await listing("users","#usersList",d=>(d.displayName||"طالب")+" — "+(d.email||""));
 await listing("messages","#messagesList",d=>(d.subject||"رسالة")+" — "+(d.email||d.uid||""));
 await listing("communityPosts","#communityList",d=>d.displayName||"مشاركة");
 await listing("notifications","#notificationsList",d=>d.title||"إشعار");
 await listing("revisionCards","#revisionList",d=>d.title||"مراجعة");
 await listing("dailyChallenges","#challengesList",d=>d.title||"تحدٍ");
 await listing("simulations","#simulationsList",d=>d.title||"محاكاة");
 await listing("xpTransactions","#xpTransactionsList",d=>(d.reason||"مكافأة XP")+" — "+(d.amount||0)+" نقطة");
 await listing("gamificationTasks","#gamificationTasksList",d=>(d.title||"مهمة")+" — "+(d.rewardXp||0)+" XP");
 await listing("simulationSubmissions","#simulationSubmissionsList",d=>"محاكاة Hand Hygiene — "+(d.status||"قيد المراجعة"));
 await listing("gamificationSubmissions","#gamificationSubmissionsList",d=>"طلب إنجاز — "+(d.status||"قيد المراجعة"));
}


function setupAdminNavigation(){
 const root=$("#adminWorkspace");if(!root||root.dataset.navigationReady==="1")return;root.dataset.navigationReady="1";
 const oldNav=root.querySelector(".admin-section-nav");if(oldNav)oldNav.remove();
 const oldGrids=[...root.querySelectorAll(":scope > .admin-grid")];
 const panels=oldGrids.flatMap(g=>[...g.querySelectorAll(":scope > .admin-panel")]);
 const groups=[
  {id:"overview",title:"نظرة عامة",icon:"⌂",match:()=>false},
  {id:"students",title:"الطلاب والحسابات",icon:"♙",match:t=>/إدارة حسابات الطلاب|رسائل الطلاب/.test(t)},
  {id:"library",title:"المكتبة التعليمية",icon:"▤",match:t=>/المكتبة|مورد للمكتبة/.test(t)},
  {id:"chapters",title:"إدارة الشباتر",icon:"▧",match:t=>/^إدارة الشباتر$/.test(t)},
  {id:"exams",title:"الاختبارات والتصحيح",icon:"✓",match:t=>/اختبار|نتائج الاختبارات|إجابات التحديات/.test(t)},
  {id:"grades",title:"الصفوف الدراسية",icon:"▦",match:t=>/إدارة الصفوف/.test(t)},
  {id:"rewards",title:"النقاط والإنجازات",icon:"★",match:t=>/XP|الخبرة|المهام التعليمية|طلبات إنجاز|بطاقة مراجعة|بطاقات المراجعة/.test(t)},
  {id:"activities",title:"التحديات والمحاكاة",icon:"✦",match:t=>/التحدي اليومي|التحديات اليومية|سيناريو|محاولات المحاكاة/.test(t)},
  {id:"community",title:"المجتمع والإشعارات",icon:"◉",match:t=>/مشاركات المجتمع|نشر إشعار|الإشعارات المنشورة/.test(t)}
 ];
 const shell=document.createElement("div");shell.className="admin-layout";
 const sidebar=document.createElement("aside");sidebar.className="admin-sidebar";sidebar.id="adminSidebar";
 const brand=document.createElement("div");brand.className="admin-side-brand";brand.innerHTML="<span class='admin-brand-mark'>✚</span><span><b>بوابة التمريض</b><small>ADMIN CONTROL</small></span>";sidebar.append(brand);
 const nav=document.createElement("nav");nav.className="admin-side-nav";nav.setAttribute("aria-label","أقسام الإدارة");
 const main=document.createElement("main");main.className="admin-main";
 const views=new Map();
 groups.forEach(g=>{const view=document.createElement("section");view.className="admin-view";view.dataset.view=g.id;const head=document.createElement("div");head.className="admin-view-heading";head.innerHTML="<span>"+g.icon+"</span><div><h2>"+g.title+"</h2><p>إدارة "+g.title+" والتحكم في إعداداتها</p></div>";const grid=document.createElement("div");grid.className="admin-grid admin-view-grid";view.append(head,grid);main.append(view);views.set(g.id,{view,grid});});
 panels.forEach(panel=>{const title=panel.querySelector("h2")?.textContent||"";const group=groups.find(g=>g.match(title))||groups[6];views.get(group.id).grid.append(panel);});
 oldGrids.forEach(g=>g.remove());
 const overview=views.get("overview").view;const stats=document.createElement("div");stats.className="admin-overview-cards";stats.innerHTML="<article><span>إدارة الطلاب</span><b>الحسابات والمتصدرون</b><small>بحث وتحكم مباشر</small></article><article><span>المحتوى</span><b>المكتبة التعليمية</b><small>إضافة ومراجعة الملفات</small></article><article><span>التقييم</span><b>الاختبارات والتصحيح</b><small>متابعة المحاولات والنتائج</small></article><article><span>التحفيز</span><b>النقاط والإنجازات</b><small>XP والمهام والتحديات</small></article>";overview.querySelector(".admin-view-heading").after(stats);
 groups.filter(g=>g.id!=="overview").forEach((g,index)=>{const btn=document.createElement("button");btn.type="button";btn.className="admin-side-link";btn.dataset.target=g.id;btn.innerHTML="<span>"+g.icon+"</span><b>"+g.title+"</b><i>"+(views.get(g.id).grid.children.length)+"</i>";btn.onclick=()=>open(g.id);nav.append(btn);});
 const ov=document.createElement("button");ov.type="button";ov.className="admin-side-link active";ov.dataset.target="overview";ov.innerHTML="<span>⌂</span><b>الرئيسية</b>";ov.onclick=()=>open("overview");nav.prepend(ov);
 const sideFoot=document.createElement("div");sideFoot.className="admin-side-foot";sideFoot.innerHTML="<span>صلاحيات المدير</span><small>الوصول حسب دور الإدارة المعتمد</small>";sidebar.append(nav,sideFoot);
 const contentTop=document.createElement("div");contentTop.className="admin-content-top";contentTop.innerHTML="<div><strong>مساحة الإدارة</strong><small>اختر القسم من القائمة الجانبية</small></div><span class='admin-secure-pill'>● اتصال آمن</span>";main.prepend(contentTop);
 shell.append(sidebar,main);root.append(shell);
 const overlay=document.createElement("button");overlay.type="button";overlay.className="admin-sidebar-overlay";overlay.setAttribute("aria-label","إغلاق القائمة");root.append(overlay);
 function close(){sidebar.classList.remove("open");overlay.classList.remove("show");$("#adminMenuToggle")?.setAttribute("aria-expanded","false");}
 function open(id){views.forEach((v,key)=>v.view.hidden=key!==id);nav.querySelectorAll(".admin-side-link").forEach(b=>b.classList.toggle("active",b.dataset.target===id));close();const active=views.get(id)?.view;active?.scrollIntoView({behavior:"smooth",block:"start"});}
 $("#adminMenuToggle")?.addEventListener("click",()=>{sidebar.classList.toggle("open");overlay.classList.toggle("show");$("#adminMenuToggle").setAttribute("aria-expanded",sidebar.classList.contains("open")?"true":"false");});
 overlay.onclick=close;open("overview");
 const users=$("#usersList");if(users){const tools=document.createElement("div");tools.className="admin-user-tools";tools.innerHTML="<label for='adminStudentSearch'>ابحث عن طالب بالاسم أو البريد أو UID</label><input id='adminStudentSearch' type='search' placeholder='اكتب اسم الطالب أو البريد الإلكتروني...'><small>يمكنك إخفاء الطالب من المتصدرين أو إيقاف حسابه من بطاقة الطالب.</small>";users.before(tools);$("#adminStudentSearch").addEventListener("input",e=>{const q=e.target.value.trim().toLowerCase();users.querySelectorAll(".admin-item").forEach(card=>card.hidden=!card.textContent.toLowerCase().includes(q));});}
}

$("#chapterManagerGrade")?.addEventListener("change",async()=>{const s=$("#chapterManagerSubject");if(s)s.value="";await refreshChapterManager();});
$("#chapterManagerSubject")?.addEventListener("change",refreshChapterManager);
setupAdminNavigation();
$("#adminLogout").onclick=async()=>{await signOut(auth);location.replace("admin-login");};$("#addQuestion").onclick=addQuestion;
$("#gamificationTaskForm").onsubmit=async e=>{e.preventDefault();const gradeId=val("gamificationTaskGrade"),rewardXp=Number(val("gamificationTaskXp"));if(!gradesCache.some(g=>g.id===gradeId&&g.active!==false)||!Number.isInteger(rewardXp)||rewardXp<1||rewardXp>100)return report("اختر صفًا نشطًا وحدد مكافأة من 1 إلى 100 XP.","error");try{await addDoc(collection(db,"gamificationTasks"),{title:val("gamificationTaskTitle"),description:val("gamificationTaskDescription"),gradeId,rewardXp,published:checked("gamificationTaskPublished"),createdAt:serverTimestamp()});e.target.reset();report("تم حفظ المهمة التعليمية.","success");await refresh();}catch(x){failed(x);}};
$("#manualXpForm").onsubmit=async e=>{e.preventDefault();const uid=val("manualXpUid"),amount=Number(val("manualXpAmount")),reason=val("manualXpReason");if(!uid||!Number.isInteger(amount)||amount<1||amount>500||reason.length<5)return report("أدخل UID صحيحًا ومكافأة من 1 إلى 500 وسببًا واضحًا.","error");try{const profileRef=doc(db,"publicProfiles",uid),txId=doc(collection(db,"xpTransactions")).id,txRef=doc(db,"xpTransactions",txId);await runTransaction(db,async transaction=>{const profileSnap=await transaction.get(profileRef);if(!profileSnap.exists())throw new Error("PUBLIC_PROFILE_MISSING");const profile=profileSnap.data(),week=currentWeekKey(),weekly=(profile.xpWeekKey===week?Number(profile.weeklyXp)||0:0)+amount;transaction.update(profileRef,{xp:(Number(profile.xp)||0)+amount,weeklyXp:weekly,xpWeekKey:week,updatedAt:serverTimestamp()});transaction.set(txRef,{uid,amount,sourceType:"manual",sourceId:txId,reason,createdAt:serverTimestamp()});});e.target.reset();report("تم تسجيل المكافأة وإضافة "+amount+" XP مع حفظ سجلها.","success");}catch(x){failed(x);}};
$("#gradeForm").onsubmit=async e=>{e.preventDefault();const name=val("gradeName");if(name.length<3)return report("اكتب اسم الصف بشكل صحيح.","error");try{await addDoc(collection(db,"grades"),{name,active:true,order:Number(val("gradeOrder"))||1,createdAt:serverTimestamp()});e.target.reset();report("تمت إضافة الصف الدراسي.","success");await refresh();}catch(x){failed(x);}};
const examImportStatus=$("#examImportStatus");
function updateExamImportStatus(message,state="info"){if(examImportStatus){examImportStatus.textContent=message;examImportStatus.dataset.state=state;}}
$("#importExamQuestions")?.addEventListener("click",async()=>{
 const file=$("#examQuestionsFile")?.files?.[0];
 if(!file)return updateExamImportStatus("اختر ملف JSON أولًا.","error");
 if(file.size>1024*1024)return updateExamImportStatus("حجم ملف الأسئلة أكبر من 1 ميجابايت.","error");
 try{
  const parsed=JSON.parse(await file.text());
  const batch=Array.isArray(parsed)?parsed:parsed?.questions;
  if(!Array.isArray(batch)||batch.length<1||batch.length>10)throw new Error("يجب أن يحتوي الملف على من سؤال واحد إلى 10 أسئلة.");
  const normalized=batch.map((q,i)=>{
   const text=String(q?.text??"").trim();
   const choices=Array.isArray(q?.choices)?q.choices.map(x=>String(x??"").trim()):[];
   const correctIndex=Number(q?.correctIndex),points=Number(q?.points);
   if(!text||text.length>1000)throw new Error("نص السؤال رقم "+(i+1)+" فارغ أو أطول من 1000 حرف.");
   if(choices.length<2||choices.length>4||choices.some(x=>!x||x.length>500))throw new Error("السؤال رقم "+(i+1)+" يجب أن يحتوي على اختيارين إلى أربعة اختيارات مكتملة.");
   if(!Number.isInteger(correctIndex)||correctIndex<0||correctIndex>=choices.length)throw new Error("رقم الإجابة الصحيحة في السؤال "+(i+1)+" غير صالح. correctIndex يبدأ من صفر.");
   if(!Number.isInteger(points)||points<1||points>100)throw new Error("درجة السؤال رقم "+(i+1)+" يجب أن تكون رقمًا صحيحًا من 1 إلى 100.");
   return {text,choices,correctIndex,points};
  });
  normalized.forEach(q=>{
   addQuestion();
   const editor=$("#questionsContainer").lastElementChild;
   const textInput=editor.querySelector(".q-text");textInput.value=q.text;
   const addChoiceButton=editor.querySelector(".q-add-choice");
   while(editor.querySelectorAll(".q-choice").length<q.choices.length)addChoiceButton.click();
   [...editor.querySelectorAll(".q-choice")].forEach((input,i)=>input.value=q.choices[i]);
   editor.querySelector(".q-correct").value=String(q.correctIndex);
   editor.querySelector(".q-points").value=String(q.points);
  });
  const total=$("#questionsContainer").querySelectorAll(".question-editor").length;
  updateExamImportStatus("تم استيراد "+normalized.length+" أسئلة بنجاح. إجمالي الأسئلة في الاختبار الآن: "+total+". يمكنك رفع الدفعة التالية أو مراجعة الأسئلة قبل الحفظ.","success");
  $("#examQuestionsFile").value="";
 }catch(error){updateExamImportStatus("لم يتم استيراد الملف: "+(error.message||"صيغة الملف غير صحيحة."),"error");}
});
$("#clearExamQuestions")?.addEventListener("click",()=>{
 if(!confirm("سيتم مسح جميع أسئلة الاختبار الموجودة في المحرر. هل تريد المتابعة؟"))return;
 $("#questionsContainer")?.replaceChildren();
 updateExamImportStatus("تم مسح جميع الأسئلة من المحرر.");
});
$("#examForm").onsubmit=async e=>{
 e.preventDefault();
 const questions=[...document.querySelectorAll(".question-editor")].map(w=>({text:w.querySelector(".q-text").value.trim(),choices:[...w.querySelectorAll(".q-choice")].map(i=>i.value.trim()),points:Number(w.querySelector(".q-points").value),correctIndex:Number(w.querySelector(".q-correct").value)}));
 if(!questions.length||questions.some(q=>!q.text||q.choices.length<2||q.choices.length>4||q.choices.some(c=>!c)||!Number.isInteger(q.correctIndex)||q.correctIndex<0||q.correctIndex>=q.choices.length||!Number.isInteger(q.points)||q.points<1||q.points>100))return report("أكمل سؤالًا واحدًا على الأقل، واكتب اختيارين على الأقل لكل سؤال وحدد الإجابة الصحيحة والدرجة.","error");
 try{const examSubjectId=val("examSubject"),subjectSnap=await getDoc(doc(db,"subjects",examSubjectId));
 if(!subjectSnap.exists())return report("اختر تصنيف اختبار صحيحًا.","error");
 const subject=subjectSnap.data(),gradeId=val("examGrade");if(subject.gradeId!==gradeId)return report("التصنيف المختار لا يتبع الصف الدراسي المحدد.","error");
 const rewardXp=Number(val("examRewardXp")),passPercent=Number(val("examPassPercent")),duration=Number(val("examDuration"));
 if(!Number.isInteger(rewardXp)||rewardXp<0||rewardXp>1000||!Number.isInteger(passPercent)||passPercent<0||passPercent>100||!Number.isInteger(duration)||duration<1||duration>240)return report("حدد نسبة نجاح صحيحة من 0 إلى 100، وراجع مدة الاختبار وقيمة XP.","error");
 const examChapterId=val("examChapter"),chapterSnap=await getDoc(doc(db,"chapters",examChapterId));
 if(!chapterSnap.exists())return report("اختر شابترًا صحيحًا للمادة.", "error");
 const chapter=chapterSnap.data();if(chapter.subjectId!==examSubjectId||chapter.gradeId!==gradeId)return report("الشابتر المختار لا يتبع المادة والصف المحددين.", "error");
 const publicQuestions=questions.map(({text,choices,points})=>({text,choices,points})),correctIndexes=questions.map(q=>q.correctIndex);
 const examPayload={gradeId,title:val("examTitle"),description:val("examDescription"),subjectId:examSubjectId,subjectTitle:subject.title,chapterId:examChapterId,chapterTitle:chapter.title,duration,rewardXp,passPercent,autoGrade:true,questions:publicQuestions,published:checked("examPublished"),updatedAt:serverTimestamp()};
 if(editingExamId){
  const examId=editingExamId;
  const pending=await getDocs(query(collection(db,"examAttempts"),where("examId","==",examId),where("status","==","pending")));
  if(!pending.empty&&!confirm("يوجد "+pending.size+" محاولة قيد المراجعة لهذا الاختبار. سيتم الاحتفاظ بالمحاولات والنتائج المسجلة كما هي، لكن تغيير الأسئلة أو مفتاح الإجابة قد يؤثر على تصحيح المحاولات المعلقة. هل تريد حفظ التعديلات؟"))return;
  await updateDoc(doc(db,"exams",examId),examPayload);
  await setDoc(doc(db,"examAnswerKeys",examId),{examId,correctIndexes,updatedAt:serverTimestamp()},{merge:true});
  resetExamEditor();
  report("تم تعديل الاختبار بنجاح مع الاحتفاظ بنفس المعرّف والمحاولات والنتائج السابقة.","success");
 }else{
  const created=await addDoc(collection(db,"exams"),{...examPayload,createdAt:serverTimestamp()});
  await setDoc(doc(db,"examAnswerKeys",created.id),{examId:created.id,correctIndexes,createdAt:serverTimestamp()});
  report("تم إنشاء الاختبار. التصحيح الفوري مؤمّن على الخادم، ومكافأة XP محفوظة حسب إعداداتك.","success");
  e.target.reset();$("#questionsContainer").replaceChildren();
 }
 await refresh();
 }catch(x){failed(x);}
};
async function refreshExamChapters(){const select=$("#examChapter");if(!select)return;select.replaceChildren(new Option("اختر الشابتر",""));const subjectId=val("examSubject"),gradeId=val("examGrade");if(!subjectId||!gradeId)return;const snap=await getDocs(query(collection(db,"chapters"),where("subjectId","==",subjectId)));const chapters=snap.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.gradeId===gradeId).sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)||String(a.title||"").localeCompare(String(b.title||""),"ar"));chapters.forEach(c=>select.add(new Option(c.title||"شابتر",c.id)));if(!chapters.length)select.add(new Option("لا توجد شباتر — أضف شابترًا",""));}
$("#examGrade")?.addEventListener("change",async()=>{const select=$("#examSubject");if(!select)return;select.replaceChildren(new Option("اختر المادة",""));const snap=await getDocs(collection(db,"subjects"));snap.docs.forEach(d=>{const x=d.data();if(x.gradeId===val("examGrade"))select.add(new Option(x.title||"مادة",d.id));});await refreshExamChapters();});
$("#examSubject")?.addEventListener("change",refreshExamChapters);
$("#addExamChapter")?.addEventListener("click",async()=>{const subjectId=val("examSubject"),gradeId=val("examGrade");if(!subjectId||!gradeId)return report("اختر الصف والمادة أولًا.","error");const title=prompt("اكتب اسم الشابتر:");if(!title?.trim())return;try{const subject=await getDoc(doc(db,"subjects",subjectId));if(!subject.exists()||subject.data().gradeId!==gradeId)return report("المادة لا تتبع الصف المحدد.","error");const existing=await getDocs(query(collection(db,"chapters"),where("subjectId","==",subjectId)));if(existing.docs.some(d=>String(d.data().title||"").trim().toLowerCase()===title.trim().toLowerCase()))return report("هذا الشابتر موجود بالفعل في المادة.","error");const created=await addDoc(collection(db,"chapters"),{gradeId,subjectId,title:title.trim(),subjectTitle:subject.data().title||"",published:true,order:existing.size+1,createdAt:serverTimestamp()});await refreshExamChapters();$("#examChapter").value=created.id;report("تمت إضافة الشابتر وربطه بالمادة.","success");}catch(e){failed(e);}});
async function refreshLibraryChapters(){const select=$("#resourceChapter");if(!select)return;select.replaceChildren(new Option("ملفات عامة / بدون فصل",""));const subjectId=val("resourceSubject");if(!subjectId)return;const snap=await getDocs(query(collection(db,"chapters"),where("subjectId","==",subjectId)));snap.docs.forEach(d=>select.add(new Option(d.data().title||"فصل",d.id)));}
$("#resourceGrade")?.addEventListener("change",async()=>{const s=$("#resourceSubject");if(!s)return;s.replaceChildren(new Option("اختر المادة",""));$("#resourceChapter")?.replaceChildren(new Option("ملفات عامة / بدون فصل",""));const all=await getDocs(collection(db,"subjects"));all.docs.forEach(d=>{if(d.data().gradeId===val("resourceGrade"))s.add(new Option(d.data().title||"مادة",d.id));});await refreshLibraryChapters();});
$("#resourceSubject")?.addEventListener("change",refreshLibraryChapters);
$("#addLibraryChapter")?.addEventListener("click",async()=>{const title=prompt("اسم الفصل الجديد:");if(!title?.trim())return;try{const subjectId=val("resourceSubject"),gradeId=val("resourceGrade");if(!subjectId||!gradeId)return report("اختر الصف والمادة أولًا.","error");const subject=await getDoc(doc(db,"subjects",subjectId));if(!subject.exists()||subject.data().gradeId!==gradeId)return report("المادة المختارة لا تتبع الصف المحدد.","error");const created=await addDoc(collection(db,"chapters"),{gradeId,subjectId,title:title.trim(),subjectTitle:subject.data()?.title||"",published:true,createdAt:serverTimestamp()});await refreshLibraryChapters();$("#resourceChapter").value=created.id;report("تم إنشاء الفصل.","success");}catch(e){failed(e);}});
$("#libraryForm").onsubmit=async e=>{e.preventDefault();const file=$("#resourceFile")?.files?.[0],gradeId=val("resourceGrade"),subjectId=val("resourceSubject");if(!file||!gradeId||!subjectId)return report("اختر الصف والمادة والملف أولًا.","error");if(file.size>100*1024*1024)return report("الحد الأقصى لحجم الملف 100 ميجابايت.","error");try{report("جاري رفع الملف...");const subject=await getDoc(doc(db,"subjects",subjectId));if(!subject.exists()||subject.data().gradeId!==gradeId)return report("المادة المختارة لا تتبع الصف المحدد. اختر المادة من جديد.","error");const subjectTitle=subject.data().title||"";const chapterId=val("resourceChapter"),chapter=chapterId?await getDoc(doc(db,"chapters",chapterId)):null;if(chapterId&&(!chapter?.exists()||chapter.data().gradeId!==gradeId||chapter.data().subjectId!==subjectId))return report("الفصل المختار لا يتبع المادة والصف المحددين.","error");const chapterTitle=chapter?.exists()?chapter.data().title||"":"";const safe=file.name.replace(/[^\p{L}\p{N}._-]+/gu,"_").slice(-120),path="library/"+gradeId+"/"+subjectId+"/"+Date.now()+"_"+safe,object=storageRef(storage,path);await uploadBytes(object,file,{contentType:file.type||"application/octet-stream",customMetadata:{uploadedBy:auth.currentUser.uid,gradeId,subjectId}});const url=await getDownloadURL(object);await addDoc(collection(db,"library"),{gradeId,subjectId,subjectTitle,chapterId,chapterTitle,title:val("resourceTitle"),description:val("resourceDescription"),type:val("resourceType")||file.type||"ملف",url,storagePath:path,fileName:file.name,fileSize:file.size,published:checked("resourcePublished"),createdAt:serverTimestamp()});e.target.reset();report("تم رفع الملف وحفظه في المكتبة.","success");await refresh();}catch(x){failed(x);}};

async function batchDeleteRefs(refs){for(let i=0;i<refs.length;i+=400){const batch=writeBatch(db);refs.slice(i,i+400).forEach(r=>batch.delete(r));await batch.commit();}}
async function deleteLibraryDocs(docs){for(const d of docs){const path=d.data().storagePath;if(path){try{await deleteObject(storageRef(storage,path));}catch(e){console.warn("Storage object missing or inaccessible",e);}}}await batchDeleteRefs(docs.map(d=>d.ref));}
$("#cleanupInternalLibrary")?.addEventListener("click",async()=>{if(!confirm("سيتم حذف ملفات المكتبة التي تخص الطب الباطن من جميع الصفوف. هل تريد المتابعة؟"))return;try{const [subjects,library]=await Promise.all([getDocs(collection(db,"subjects")),getDocs(collection(db,"library"))]);const ids=subjects.docs.filter(d=>/internal\s*medicine|طب\s*الباطن|باطنه/i.test(d.data().title||"")).map(d=>d.id);const docs=library.docs.filter(d=>ids.includes(d.data().subjectId)||/internal\s*medicine|طب\s*الباطن|باطنه/i.test([d.data().subjectTitle,d.data().category,d.data().groupTitle].join(" ")));await deleteLibraryDocs(docs);report("تم حذف "+docs.length+" ملفًا من مكتبة الطب الباطن عبر جميع الصفوف.","success");await refresh();}catch(e){failed(e);}});
$("#cleanupAnatomyFirst")?.addEventListener("click",async()=>{if(!confirm("سيتم حذف الفصول والدروس والملفات وبطاقات المراجعة والاختبارات المرتبطة بمادة Anatomy في الصف الأول فقط. ستبقى المادة نفسها وحسابات الطلاب ومحاولات ونتائج الاختبارات محفوظة. هل تريد المتابعة؟"))return;try{const grade=gradesCache.find(g=>Number(g.order)===1)||gradesCache.find(g=>/الأول|اول|first/i.test(g.name||""));if(!grade)throw new Error("FIRST_GRADE_NOT_FOUND");const subjects=await getDocs(query(collection(db,"subjects"),where("gradeId","==",grade.id)));const anatomy=subjects.docs.filter(d=>/anatomy|تشريح/i.test(d.data().title||""));if(!anatomy.length)throw new Error("ANATOMY_SUBJECT_NOT_FOUND");let deleted=0;for(const subject of anatomy){for(const name of ["chapters","lessons","library","revisionCards","exams"]){const snap=await getDocs(query(collection(db,name),where("subjectId","==",subject.id)));if(name==="library")await deleteLibraryDocs(snap.docs);else await batchDeleteRefs(snap.docs.map(d=>d.ref));deleted+=snap.size;if(name==="exams"){for(const exam of snap.docs){try{await deleteDoc(doc(db,"examAnswerKeys",exam.id));}catch(e){console.warn("Answer key missing",e);}}}}}report("تم تفريغ محتوى Anatomy للصف الأول. عدد السجلات المحذوفة: "+deleted+". المادة نفسها ما زالت موجودة.","success");await refresh();}catch(e){if(e.message==="FIRST_GRADE_NOT_FOUND")report("تعذر تحديد الصف الأول. لم يتم حذف أي شيء.","error");else if(e.message==="ANATOMY_SUBJECT_NOT_FOUND")report("لم يتم العثور على مادة Anatomy في الصف الأول. لم يتم حذف أي شيء.","error");else failed(e);}});

$("#noticeForm").onsubmit=async e=>{e.preventDefault();try{await addDoc(collection(db,"notifications"),{title:val("noticeTitle"),body:val("noticeBody"),published:checked("noticePublished"),createdAt:serverTimestamp()});e.target.reset();report("تم نشر الإشعار.","success");}catch(x){failed(x);}};
$("#revisionForm").onsubmit=async e=>{e.preventDefault();try{await addDoc(collection(db,"revisionCards"),{gradeId:val("revisionGrade"),title:val("revisionTitle"),content:val("revisionContent"),published:checked("revisionPublished"),createdAt:serverTimestamp()});e.target.reset();report("تم حفظ بطاقة المراجعة.","success");}catch(x){failed(x);}};
$("#challengeForm").onsubmit=async e=>{e.preventDefault();const choices=[0,1,2,3].map(i=>val("challengeChoice"+i));if(choices.some(x=>!x))return report("أكمل الاختيارات الأربعة.","error");try{const created=await addDoc(collection(db,"dailyChallenges"),{gradeId:val("challengeGrade"),title:val("challengeTitle"),question:val("challengeQuestion"),choices,rewardXp:Math.max(0,Math.min(40,val("challengeRewardXp")===""?10:Number(val("challengeRewardXp")))),publishedAt:checked("challengePublished")?serverTimestamp():null,published:false,createdAt:serverTimestamp()});await setDoc(doc(db,"challengeAnswerKeys",created.id),{challengeId:created.id,correctIndex:Number(val("challengeCorrect")),createdAt:serverTimestamp()});if(checked("challengePublished"))await updateDoc(doc(db,"dailyChallenges",created.id),{published:true});e.target.reset();report("تم حفظ التحدي. سيظهر للطلاب لمدة 24 ساعة من وقت نشره، ومكافأته XP محددة في النموذج.","success");}catch(x){failed(x);}};
$("#simulationForm").onsubmit=async e=>{e.preventDefault();try{const steps=val("simulationSteps").split(/\\r?\\n/).map(x=>x.trim()).filter(Boolean);if(!steps.length)return report("أضف خطوة واحدة على الأقل.","error");await addDoc(collection(db,"simulations"),{gradeId:val("simulationGrade"),title:val("simulationTitle"),description:val("simulationDescription"),steps,published:checked("simulationPublished"),createdAt:serverTimestamp()});e.target.reset();report("تم حفظ سيناريو المحاكاة.","success");}catch(x){failed(x);}};
onAuthStateChanged(auth,async u=>{if(!u){location.replace("admin-login");return;}try{if(!(await allowed(u))){report("هذا الحساب غير مصرح له بدخول الإدارة.","error");await signOut(auth);return;}workspace.hidden=false;report("تم التحقق من صلاحيات المدير.","success");await refresh();}catch(e){failed(e);}});


