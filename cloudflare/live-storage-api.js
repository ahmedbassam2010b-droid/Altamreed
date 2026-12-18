const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8",...headers}});
const cors=(origin)=>({
 "access-control-allow-origin":origin,
 "access-control-allow-methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS",
 "access-control-allow-headers":"authorization,content-type,range",
 "access-control-expose-headers":"content-length,content-range,accept-ranges,etag",
 "vary":"Origin"
});
function allowedOrigin(origin){return /^https:\/\/(?:www\.)?bawabet-altamreed\.com$/.test(origin)||/^https:\/\/[a-z0-9-]+\.bawabet-altamreed\.com$/.test(origin);}
async function authenticate(request,env){
 const token=(request.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token)throw new Error("يلزم تسجيل الدخول أولًا.");
 const response=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+encodeURIComponent(env.FIREBASE_API_KEY),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({idToken:token})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.users?.[0]?.localId)throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى.");
 return {uid:data.users[0].localId,name:data.users[0].displayName||data.users[0].email||"مستخدم",emailVerified:data.users[0].emailVerified===true,token};
}
async function firestoreDoc(path,user,env){
 const url="https://firestore.googleapis.com/v1/projects/"+env.FIREBASE_PROJECT_ID+"/databases/(default)/documents/"+path.split("/").map(encodeURIComponent).join("/");
 const response=await fetch(url,{headers:{authorization:"Bearer "+user.token}});
 if(response.status===404)return null;
 if(!response.ok)throw new Error("تعذر التحقق من صلاحيات الحساب وقواعد Firestore.");
 return response.json();
}
const field=(doc,name)=>doc?.fields?.[name];
const stringArray=(doc,name)=>field(doc,name)?.arrayValue?.values?.map(v=>v.stringValue).filter(v=>typeof v==="string")||[];
const str=(doc,name)=>field(doc,name)?.stringValue||"";
const bool=(doc,name)=>field(doc,name)?.booleanValue===true;
const time=(doc,name)=>Date.parse(field(doc,name)?.timestampValue||"");
async function activeTeacher(uid,user,env){
 const doc=await firestoreDoc("teachers/"+uid,user,env),now=Date.now();
 if(!doc||!bool(doc,"active")||str(doc,"status")!=="active"||!Number.isFinite(time(doc,"subscriptionStartAt"))||!Number.isFinite(time(doc,"subscriptionEndAt"))||time(doc,"subscriptionStartAt")>now||time(doc,"subscriptionEndAt")<=now)throw new Error("اشتراك المدرس غير نشط أو منتهي.");
 return doc;
}
function b64url(bytes){let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");}
function base64urlJson(value){return b64url(new TextEncoder().encode(JSON.stringify(value)));}
async function livekitToken({identity,name,roomName,canPublish,teacher,admin=false,roomCreate=false,ttlSeconds=21600},env){
 const apiKey=env.LIVEKIT_API_KEY,secret=env.LIVEKIT_API_SECRET;
 if(!apiKey||!secret)throw new Error("إعداد خادم البث المستضاف غير مكتمل على Worker.");
 const enc=new TextEncoder();
 const b64url=bytes=>{let s="";for(const x of bytes)s+=String.fromCharCode(x);return btoa(s).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");};
 const part=value=>b64url(enc.encode(JSON.stringify(value)));
 const now=Math.floor(Date.now()/1000),header=part({alg:"HS256",typ:"JWT"});
 const payload=part({iss:apiKey,sub:identity,name:String(name||"مستخدم").slice(0,80),nbf:now-5,exp:now+ttlSeconds,video:{roomJoin:true,room:roomName,canPublish:!!canPublish,canSubscribe:true,canPublishData:true,...(teacher?{canPublishSources:["camera","microphone","screen_share","screen_share_audio"]}:{}),...(admin?{roomAdmin:true}:{}),...(roomCreate?{roomCreate:true}:{})}});
 const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const input=header+"."+payload,signature=await crypto.subtle.sign("HMAC",key,enc.encode(input));
 return input+"."+b64url(new Uint8Array(signature));
}
async function livekitAdminRequest(env,roomName,identity,permission){
 const token=await livekitToken({identity:"bawabet-moderator",name:"Bawabet Moderator",roomName,canPublish:false,admin:true,roomCreate:true,ttlSeconds:300},env);
 const base=String(env.LIVEKIT_API_URL||"").replace(/\/$/,"");
 if(!base)throw new Error("لم يتم ضبط LIVEKIT_API_URL على Worker.");
 const response=await fetch(base+"/twirp/livekit.RoomService/UpdateParticipant",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({room:roomName,identity,permission})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.message||"تعذر تحديث صلاحيات مشاركة الطالب.");
 return data;
}

async function livekitDeleteRoom(env,roomName){
 const token=await livekitToken({identity:"bawabet-moderator",name:"Bawabet Moderator",roomName,canPublish:false,admin:true,ttlSeconds:300},env);
 const base=String(env.LIVEKIT_API_URL||"").replace(/\/$/,"");
 if(!base)throw new Error("لم يتم ضبط LIVEKIT_API_URL على Worker.");
 const response=await fetch(base+"/twirp/livekit.RoomService/DeleteRoom",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({room:roomName})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.message||"تعذر إغلاق غرفة البث على الخادم.");
 return data;
}

async function markSessionEnded(sessionId,user,env){
 const base="https://firestore.googleapis.com/v1/projects/"+env.FIREBASE_PROJECT_ID+"/databases/(default)/documents/teacherLiveSessions/"+encodeURIComponent(sessionId);
 const url=base+"?updateMask.fieldPaths=status&updateMask.fieldPaths=endedAt";
 const response=await fetch(url,{method:"PATCH",headers:{authorization:"Bearer "+user.token,"content-type":"application/json"},body:JSON.stringify({fields:{status:{stringValue:"ended"},endedAt:{timestampValue:new Date().toISOString()}}})});
 if(!response.ok)throw new Error("تعذر حفظ حالة إنهاء المحاضرة في Firestore.");
 return response.json();
}

function safeName(name){return String(name||"file").normalize("NFKC").replace(/[^a-zA-Z0-9._-]+/g,"_").slice(-100)||"file";}
async function signTicket(key,exp,env){
 const secret=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.DOWNLOAD_SIGNING_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const bytes=await crypto.subtle.sign("HMAC",secret,new TextEncoder().encode(key+"\n"+exp));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
async function verifyTicket(key,exp,sig,env){
 if(!key||!/^\d+$/.test(exp)||Number(exp)<Date.now()||Number(exp)>Date.now()+11*60*1000)return false;
 const expected=await signTicket(key,exp,env);
 if(expected.length!==sig.length)return false;
 let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^sig.charCodeAt(i);
 return diff===0;
}

function examFsValue(v,key){if(Array.isArray(v))return {arrayValue:{values:v.map(item=>Number.isInteger(item)?{integerValue:String(item)}:{stringValue:String(item)})}};if(typeof v==="string"&&/(At|Date)$/.test(key)&&Number.isFinite(Date.parse(v)))return {timestampValue:new Date(v).toISOString()};if(typeof v==="string")return {stringValue:v};if(typeof v==="boolean")return {booleanValue:v};if(typeof v==="number")return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};return {nullValue:null};}
function examFsFields(obj){const fields={};for(const [k,v] of Object.entries(obj))if(v!==undefined&&v!==null)fields[k]=examFsValue(v,k);return fields;}
function examFsRead(doc,key){const v=doc?.fields?.[key];if(!v)return null;if("stringValue"in v)return v.stringValue;if("integerValue"in v)return Number(v.integerValue);if("doubleValue"in v)return v.doubleValue;if("booleanValue"in v)return v.booleanValue;return null;}
function examDocName(env,path){return "projects/"+env.FIREBASE_PROJECT_ID+"/databases/(default)/documents/"+path;}
function examPemBytes(pem){const clean=String(pem||"").replace(/\\n/g,"\n").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"");const raw=atob(clean),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes;}
async function examServiceToken(env){if(!env.FIREBASE_SERVICE_ACCOUNT_EMAIL||!env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY)throw new Error("خدمة التصحيح التلقائي لم تُفعّل بعد على الخادم.");const now=Math.floor(Date.now()/1000),enc=new TextEncoder(),encode=x=>b64url(enc.encode(JSON.stringify(x))),head=encode({alg:"RS256",typ:"JWT"}),claims=encode({iss:env.FIREBASE_SERVICE_ACCOUNT_EMAIL,scope:"https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/cloud-platform",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600}),unsigned=head+"."+claims,key=await crypto.subtle.importKey("pkcs8",examPemBytes(env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]),signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(unsigned)),assertion=unsigned+"."+b64url(new Uint8Array(signature)),response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:"grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion="+encodeURIComponent(assertion)}),data=await response.json().catch(()=>({}));if(!response.ok||!data.access_token)throw new Error("تعذر الاتصال الآمن بقاعدة بيانات التصحيح.");return data.access_token;}
async function examServiceGet(path,token,env){const response=await fetch("https://firestore.googleapis.com/v1/"+examDocName(env,path),{headers:{authorization:"Bearer "+token}});if(response.status===404)return null;if(!response.ok)throw new Error("تعذر قراءة بيانات الاختبار من قاعدة البيانات.");return response.json();}
async function submitAutoGradedExam(request,env){
 const user=await authenticate(request,env);if(!user.emailVerified)throw new Error("أكد بريدك الإلكتروني قبل دخول الاختبار.");
 const body=await request.json(),examId=String(body.examId||"");if(!/^[A-Za-z0-9_-]{1,150}$/.test(examId)||!Array.isArray(body.answers)||body.answers.length<1||body.answers.length>200)throw new Error("بيانات تسليم الاختبار غير صحيحة.");
 const studentDoc=await firestoreDoc("users/"+user.uid,user,env);if(!studentDoc)throw new Error("ملف الطالب غير موجود.");const gradeId=str(studentDoc,"gradeId");if(!gradeId)throw new Error("لم يتم تحديد الصف الدراسي لحسابك.");
 const token=await examServiceToken(env),passPath="examPasses/"+examId+"_"+user.uid;
 const [exam,key,grade,profile,existingPass]=await Promise.all([examServiceGet("exams/"+examId,token,env),examServiceGet("examAnswerKeys/"+examId,token,env),examServiceGet("grades/"+gradeId,token,env),examServiceGet("publicProfiles/"+user.uid,token,env),examServiceGet(passPath,token,env)]);
 if(existingPass)throw new Error("لقد اجتزت هذا الاختبار بالفعل، ولا يمكن إعادة المحاولة.");
 if(!exam||!bool(exam,"published")||!bool(exam,"autoGrade"))throw new Error("الاختبار غير منشور أو لا يدعم التصحيح التلقائي.");
 if(str(exam,"gradeId")!==gradeId||!grade||!bool(grade,"active"))throw new Error("الاختبار غير مخصص لصفك الدراسي.");
 if(!/(second|2nd|year\s*2|grade\s*2|ثاني|الثاني)/i.test(str(grade,"name")))throw new Error("نظام التصحيح التلقائي متاح حاليًا للصف الثاني الثانوي التمريض فقط.");
 const subjectId=str(exam,"subjectId");if(!subjectId)throw new Error("الاختبار غير مرتبط بمادة.");
 const subject=await examServiceGet("subjects/"+subjectId,token,env);if(!subject||str(subject,"gradeId")!==gradeId)throw new Error("مادة الاختبار لا تتبع صفك الدراسي.");
 const normalize=x=>String(x||"").toLowerCase().replace(/[^a-z]/g,""),allowed=new Set(["medical surgical nursing practice","medical surgical nursing theoretical","community health nursing","general surgery","internal medicine"].map(normalize));
 if(!allowed.has(normalize(str(subject,"title"))))throw new Error("هذه المادة غير مفعلة في نظام الاختبارات الحالي.");
 const questions=exam.fields?.questions?.arrayValue?.values||[],correctIndexes=key?.fields?.correctIndexes?.arrayValue?.values?.map(v=>Number(v.integerValue))||[];
 if(!questions.length||questions.length!==body.answers.length||correctIndexes.length!==questions.length)throw new Error("مفتاح الإجابة أو عدد الأسئلة غير مكتمل.");
 let score=0,maxScore=0,correctCount=0;const answers=[];
 for(let i=0;i<questions.length;i++){const q=questions[i].mapValue?.fields||{},choices=q.choices?.arrayValue?.values||[],points=Number(q.points?.integerValue||q.points?.doubleValue||1),selected=Number(body.answers[i]),correct=correctIndexes[i];if(choices.length<2||choices.length>4||!Number.isInteger(correct)||correct<0||correct>=choices.length||!Number.isFinite(points)||points<=0||points>100||!Number.isInteger(selected)||selected< -1||selected>=choices.length)throw new Error("توجد بيانات سؤال أو إجابة غير صالحة.");maxScore+=points;if(selected===correct){score+=points;correctCount++;}answers.push(selected);}
 const percentage=maxScore?Math.round(score/maxScore*100):0,rewardXp=Math.max(0,Math.min(1000,Number(examFsRead(exam,"rewardXp"))||0)),minPercent=Math.max(0,Math.min(100,Number(examFsRead(exam,"xpMinPercent"))||0)),eligible=rewardXp>0&&percentage>=minPercent,attemptId=crypto.randomUUID().replace(/-/g,""),now=new Date().toISOString(),title=str(exam,"title")||"اختبار";
 const xpPath="xpTransactions/exam_"+examId+"_"+user.uid,alreadyAwarded=await examServiceGet(xpPath,token,env),xpAwarded=eligible&&!alreadyAwarded?rewardXp:0;
 const passed=percentage>=60;
 const attempt={uid:user.uid,examId,subjectId:str(exam,"subjectId"),examTitle:title,answers,questionCount:questions.length,duration:Math.max(0,Math.min(240,Number(body.duration)||0)),autoSubmitted:body.autoSubmitted===true,status:"graded",score,maxScore,percentage,correctCount,passed,passingPercent:60,xpAwarded,submittedAt:now,gradedAt:now};
 const result={uid:user.uid,examId,subjectId:str(exam,"subjectId"),examTitle:title,score,maxScore,percentage,correctCount,questionCount:questions.length,passed,passingPercent:60,xpAwarded,createdAt:now};
 const base="https://firestore.googleapis.com/v1/projects/"+env.FIREBASE_PROJECT_ID+"/databases/(default)/documents:commit";
 const attemptName=examDocName(env,"examAttempts/"+attemptId),resultName=examDocName(env,"examResults/"+attemptId),profileName=examDocName(env,"publicProfiles/"+user.uid),xpName=examDocName(env,xpPath);
 const cairoParts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()),part=t=>Number(cairoParts.find(x=>x.type===t)?.value||0),weekDate=new Date(Date.UTC(part("year"),part("month")-1,part("day"))),weekDay=weekDate.getUTCDay()||7;weekDate.setUTCDate(weekDate.getUTCDate()+4-weekDay);const weekStart=new Date(Date.UTC(weekDate.getUTCFullYear(),0,1)),weekNumber=Math.ceil((((weekDate-weekStart)/86400000)+1)/7),xpWeekKey=weekDate.getUTCFullYear()+"-W"+String(weekNumber).padStart(2,"0"),previousWeek=profile?examFsRead(profile,"xpWeekKey"):"",previousWeekly=profile?Number(examFsRead(profile,"weeklyXp"))||0:0;
 async function commit(includeXp){const writes=[{update:{name:attemptName,fields:examFsFields(attempt)},currentDocument:{exists:false}},{update:{name:resultName,fields:examFsFields(result)},currentDocument:{exists:false}}];if(passed)writes.push({update:{name:examDocName(env,passPath),fields:examFsFields({uid:user.uid,examId,examTitle:title,percentage,passingPercent:60,attemptId,passedAt:now})},currentDocument:{exists:false}});if(includeXp){if(!profile)throw new Error("ملف نقاط الطالب غير مهيأ؛ افتح الملف الشخصي ثم أعد المحاولة.");writes.push({update:{name:xpName,fields:examFsFields({uid:user.uid,amount:rewardXp,sourceType:"exam",sourceId:examId,reason:"مكافأة اختبار: "+title,percentage,createdAt:now})},currentDocument:{exists:false}},{update:{name:profileName,fields:{weeklyXp:{integerValue:String((previousWeek===xpWeekKey?previousWeekly:0)+rewardXp)},xpWeekKey:{stringValue:xpWeekKey}}},updateMask:{fieldPaths:["weeklyXp","xpWeekKey"]},updateTransforms:[{fieldPath:"xp",increment:{integerValue:String(rewardXp)}},{fieldPath:"updatedAt",setToServerValue:"REQUEST_TIME"}]});}const response=await fetch(base,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({writes})});if(!response.ok){const error=new Error("تعذر حفظ نتيجة الاختبار بأمان.");error.status=response.status;throw error;}}
 try{await commit(xpAwarded>0);}catch(error){if(xpAwarded>0&&error.status===409){attempt.xpAwarded=0;result.xpAwarded=0;await commit(false);}else throw error;}
 return {attemptId,score,maxScore,percentage,correctCount,questionCount:questions.length,xpAwarded:attempt.xpAwarded};
}


function gameFsValue(v){if(Array.isArray(v))return {arrayValue:{values:v.map(item=>typeof item==="number"?{integerValue:String(item)}:{stringValue:String(item)})}};if(typeof v==="string")return {stringValue:v};if(typeof v==="boolean")return {booleanValue:v};if(typeof v==="number")return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};return {nullValue:null};}
function gameFsFields(obj){const fields={};for(const [k,v] of Object.entries(obj))if(v!==undefined)fields[k]=gameFsValue(v);return fields;}
function gameRead(doc,key){const v=doc?.fields?.[key];if(!v)return 0;if("integerValue"in v)return Number(v.integerValue);if("doubleValue"in v)return v.doubleValue;if("stringValue"in v)return v.stringValue;return 0;}
async function gameGet(path,token,env){return examServiceGet(path,token,env);}
async function gamePatch(path,fields,token,env){const mask=Object.keys(fields).map(k=>"updateMask.fieldPaths="+encodeURIComponent(k)).join("&");const response=await fetch("https://firestore.googleapis.com/v1/"+examDocName(env,path)+(mask?"?"+mask:""),{method:"PATCH",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({fields:gameFsFields(fields)})});if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error?.message||"تعذر حفظ نقاط الألعاب.");}return response.json();}
async function awardGame(request,env){
 const user=await authenticate(request,env);if(!user.emailVerified)throw new Error("أكد بريدك الإلكتروني قبل اللعب.");
 const body=await request.json(),gameId=String(body.gameId||""),score=Number(body.score),seconds=Number(body.seconds),sessionId=String(body.sessionId||"");
 const allowed=new Set(["2048","sudoku","mines","nonogram","block","memory","simon","difference","sliding","snake","xo","brick","tetris","match3","jigsaw","bubble","runner"]);
 if(!allowed.has(gameId)||!Number.isFinite(score)||score<0||score>1000000||!Number.isInteger(seconds)||seconds<8||seconds>3600||!/^[A-Za-z0-9-]{20,50}$/.test(sessionId))throw new Error("بيانات الجولة غير صالحة.");
 const student=await firestoreDoc("users/"+user.uid,user,env);if(!student)throw new Error("ملف الطالب غير موجود.");
 const token=await examServiceToken(env),now=new Date(),day=now.toISOString().slice(0,10),week=(()=>{const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));const dayNo=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-dayNo);const start=new Date(Date.UTC(d.getUTCFullYear(),0,1));return d.getUTCFullYear()+"-W"+String(Math.ceil((((d-start)/86400000)+1)/7)).padStart(2,"0");})(),month=day.slice(0,7);
 const profilePath="gameProfiles/"+user.uid,limitPath="gameDailyLimits/"+user.uid+"_"+day,transactionPath="gameTransactions/"+user.uid+"_"+sessionId;
 const [profile,limitDoc,prior]=await Promise.all([gameGet(profilePath,token,env),gameGet(limitPath,token,env),gameGet(transactionPath,token,env)]);
 if(prior)throw new Error("تم تسجيل هذه الجولة بالفعل.");
 const raw=Math.max(1,Math.min(15,Math.floor(Math.log2(score+1)*2)));
 const used=gameRead(limitDoc,gameId),usedTotal=gameRead(limitDoc,"totalAwarded"),awarded=Math.max(0,Math.min(raw,120-used,300-usedTotal));
 const total=gameRead(profile,"gameXp")+awarded,level=Math.floor(Math.sqrt(total/100))+1;
 const gamesPlayed=gameRead(profile,"gamesPlayed")+1,bestScore=Math.max(gameRead(profile,"bestScore"),Math.floor(score));
 const displayName=str(student,"displayName")||user.name;const achievements=[];if(gamesPlayed>=1)achievements.push("أول جولة");if(gamesPlayed>=10)achievements.push("عاشق الألعاب");if(gamesPlayed>=50)achievements.push("لاعب محترف");if(total>=100)achievements.push("جامع النقاط");if(total>=500)achievements.push("نجم الألعاب");
 await gamePatch(profilePath,{uid:user.uid,displayName,gameXp:total,level,gamesPlayed,bestScore,achievements,weeklyGameXp:(gameRead(profile,"weekKey")===week?gameRead(profile,"weeklyGameXp"):0)+awarded,monthlyGameXp:(gameRead(profile,"monthKey")===month?gameRead(profile,"monthlyGameXp"):0)+awarded,weekKey:week,monthKey:month,lastPlayedAt:now.toISOString()},token,env);
 await gamePatch(limitPath,{uid:user.uid,day,totalAwarded:usedTotal+awarded,...{[gameId]:used+awarded}},token,env);
 await gamePatch(transactionPath,{uid:user.uid,gameId,score:Math.floor(score),seconds,awarded,createdAt:now.toISOString()},token,env);
 return {success:true,gameXp:total,level,gamesPlayed,bestScore,awarded,dailyRemaining:Math.max(0,120-used-awarded)};
}

async function handleApi(request,url,env,origin){
 const headers=cors(origin);
 if(!env.FIREBASE_API_KEY||!env.FIREBASE_PROJECT_ID)throw new Error("إعدادات Firebase غير مكتملة على Worker.");
 if(url.pathname.startsWith("/api/live/")&&(!env.LIVEKIT_API_KEY||!env.LIVEKIT_API_SECRET||!env.LIVEKIT_WS_URL||!env.LIVEKIT_API_URL))throw new Error("إعداد خادم البث LiveKit غير مكتمل على Worker.");
 if(url.pathname.startsWith("/api/files/")&&(!env.FILES||!env.DOWNLOAD_SIGNING_SECRET))throw new Error("إعداد تخزين R2 غير مكتمل على Worker.");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(!allowedOrigin(origin))return json({error:"Origin not allowed"},403,headers);
 if(url.pathname==="/api/admin/student"&&(request.method==="POST"||request.method==="DELETE")){
   const admin=await authenticate(request,env),adminDoc=await firestoreDoc("admins/"+admin.uid,admin,env);
   if(!adminDoc||field(adminDoc,"active")?.booleanValue===false)throw new Error("هذه العملية متاحة لمدير نشط فقط.");
   const body=request.method==="POST"?await request.json():{},targetUid=String(request.method==="DELETE"?url.searchParams.get("uid")||"":body.uid||"");
   if(!/^[A-Za-z0-9_-]{10,150}$/.test(targetUid)||targetUid===admin.uid)throw new Error("معرّف الطالب غير صالح.");
   const targetAdmin=await firestoreDoc("admins/"+targetUid,admin,env);
   if(targetAdmin&&field(targetAdmin,"active")?.booleanValue!==false)throw new Error("لا يمكن تعديل أو حذف حساب مدير.");
   const serviceToken=await examServiceToken(env),authUrl="https://identitytoolkit.googleapis.com/admin/v2/projects/"+encodeURIComponent(env.FIREBASE_PROJECT_ID)+"/accounts/"+encodeURIComponent(targetUid);
   if(request.method==="DELETE"){
    const authResponse=await fetch(authUrl,{method:"DELETE",headers:{authorization:"Bearer "+serviceToken}});
    if(!authResponse.ok&&authResponse.status!==404){const err=await authResponse.json().catch(()=>({}));throw new Error(err.error?.message||"تعذر حذف حساب الدخول. تحقق من صلاحية Firebase Authentication Admin لحساب الخدمة.");}
    const userDelete=await fetch("https://firestore.googleapis.com/v1/"+examDocName(env,"users/"+targetUid),{method:"DELETE",headers:{authorization:"Bearer "+serviceToken}});
    if(!userDelete.ok&&userDelete.status!==404)throw new Error("تعذر حذف ملف الطالب من Firestore.");
    const profileUrl="https://firestore.googleapis.com/v1/"+examDocName(env,"publicProfiles/"+targetUid)+"?updateMask.fieldPaths=displayName&updateMask.fieldPaths=leaderboardHidden&updateMask.fieldPaths=deleted";
    const profileResponse=await fetch(profileUrl,{method:"PATCH",headers:{authorization:"Bearer "+serviceToken,"content-type":"application/json"},body:JSON.stringify({fields:{displayName:{stringValue:"طالب محذوف"},leaderboardHidden:{booleanValue:true},deleted:{booleanValue:true}}})});
    if(!profileResponse.ok&&profileResponse.status!==404)throw new Error("تعذر إخفاء ملف الطالب من المتصدرين.");
    return json({success:true,historyPreserved:true},200,headers);
   }
   const email=String(body.email||"").trim().toLowerCase(),displayName=String(body.displayName||"").trim();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||displayName.length<2||displayName.length>100)throw new Error("الاسم أو البريد الإلكتروني غير صالح.");
   const authResponse=await fetch(authUrl,{method:"PATCH",headers:{authorization:"Bearer "+serviceToken,"content-type":"application/json"},body:JSON.stringify({email,displayName,disabled:body.disabled===true})});
   const authData=await authResponse.json().catch(()=>({}));
   if(!authResponse.ok)throw new Error(authData.error?.message||"تعذر تحديث البريد الإلكتروني في Firebase Authentication.");
   return json({success:true,email,displayName},200,headers);
  }
  if(url.pathname==="/api/exams/submit"&&request.method==="POST"){const result=await submitAutoGradedExam(request,env);return json(result,200,headers);}
 if(url.pathname==="/api/games/award"&&request.method==="POST"){const result=await awardGame(request,env);return json(result,200,headers);}
 if(url.pathname==="/api/live/create"&&request.method==="POST"){
  const user=await authenticate(request,env),body=await request.json();
  await activeTeacher(user.uid,user,env);
  const meetingId=crypto.randomUUID().replace(/-/g,"");
  return json({meetingId,provider:"livekit"},200,headers);
 }
 if(url.pathname==="/api/live/join"&&request.method==="POST"){
  const user=await authenticate(request,env),body=await request.json(),sessionId=String(body.sessionId||"");
  if(!/^[A-Za-z0-9_-]{10,150}$/.test(sessionId))throw new Error("بيانات المحاضرة غير صحيحة.");
  const session=await firestoreDoc("teacherLiveSessions/"+sessionId,user,env);
  if(!session)throw new Error("المحاضرة غير موجودة.");
  const teacherUid=str(session,"teacherUid"),classId=str(session,"classId"),meetingId=str(session,"meetingId");
  if(!teacherUid||!classId||!meetingId)throw new Error("بيانات البث غير مكتملة.");
  if(str(session,"provider")!=="livekit")throw new Error("هذه المحاضرة أُنشئت بنظام سابق. أنشئ محاضرة جديدة بنظام البث الحالي.");
  const isTeacher=user.uid===teacherUid;
  if(isTeacher) await activeTeacher(teacherUid,user,env);
  if(!isTeacher){
   const membership=await firestoreDoc("academyMemberships/"+user.uid+"_"+teacherUid,user,env);
   if(!membership||str(membership,"status")!=="active"||str(membership,"classId")!==classId)throw new Error("هذه المحاضرة مخصصة لطلاب الصف المرتبط بعضويتك النشطة فقط.");
   const allowedSubjects=stringArray(membership,"allowedSubjectIds"),sessionSubject=str(session,"subjectId");
   if(field(membership,"allowedSubjectIds")&&!allowedSubjects.includes(sessionSubject))throw new Error("هذه المحاضرة ليست ضمن المواد المسموح بها في عضويتك.");
  }
  const start=time(session,"startsAt"),duration=Number(field(session,"durationMinutes")?.integerValue||90),sessionStatus=str(session,"status");
  if(!Number.isFinite(start))throw new Error("موعد المحاضرة غير مضبوط. اطلب من المدرس إعادة جدولتها.");
  if(!Number.isFinite(duration)||duration<15||duration>240)throw new Error("مدة المحاضرة غير صحيحة.");
  if(sessionStatus==="ended")throw new Error("أنهى المدرس هذه المحاضرة.");
  if(Date.now()<start-15*60*1000)throw new Error("المحاضرة لم يحن موعد فتحها بعد.");
  if(Date.now()>start+(duration+30)*60*1000)throw new Error("انتهى وقت الانضمام لهذه المحاضرة.");
  const roomName="bawabet-"+meetingId;
  const token=await livekitToken({identity:user.uid,name:body.displayName||user.name,roomName,canPublish:isTeacher,teacher:isTeacher},env);
  return json({token,serverUrl:env.LIVEKIT_WS_URL,roomName,title:str(session,"title"),role:isTeacher?"teacher":"student",displayName:String(body.displayName||user.name).slice(0,80)},200,headers);
 }
 if(url.pathname==="/api/live/permissions"&&request.method==="POST"){
  const user=await authenticate(request,env),body=await request.json(),sessionId=String(body.sessionId||""),studentUid=String(body.studentUid||""),allow=body.allow===true;
  if(!/^[A-Za-z0-9_-]{10,150}$/.test(sessionId)||!/^[A-Za-z0-9_-]{10,150}$/.test(studentUid))throw new Error("بيانات المشاركة غير صحيحة.");
  const session=await firestoreDoc("teacherLiveSessions/"+sessionId,user,env);
  if(!session||str(session,"teacherUid")!==user.uid)throw new Error("إدارة المشاركات متاحة لمدرس المحاضرة فقط.");
  if(str(session,"provider")!=="livekit"||str(session,"status")==="ended")throw new Error("هذه المحاضرة غير متاحة لإدارة المشاركات.");
  const classId=str(session,"classId"),meetingId=str(session,"meetingId");
  if(!classId||!/^[A-Za-z0-9_-]{10,150}$/.test(meetingId))throw new Error("بيانات قاعة المحاضرة غير مكتملة.");
  if(studentUid===user.uid)throw new Error("لا يمكن تغيير صلاحيات المدرس من قائمة الطلاب.");
  const membership=await firestoreDoc("academyMemberships/"+studentUid+"_"+user.uid,user,env);
  if(!membership||str(membership,"status")!=="active"||str(membership,"classId")!==classId)throw new Error("هذا الحساب ليس طالبًا نشطًا في صف المحاضرة.");
  await activeTeacher(user.uid,user,env);
  const roomName="bawabet-"+meetingId;
  await livekitAdminRequest(env,roomName,studentUid,{canPublish:allow,canSubscribe:true,canPublishData:true,canPublishSources:allow?["camera","microphone"]:[]});
  return json({success:true,allowed:allow},200,headers);
 }
 if(url.pathname==="/api/live/end"&&request.method==="POST"){
  const user=await authenticate(request,env),body=await request.json(),sessionId=String(body.sessionId||"");
  if(!/^[A-Za-z0-9_-]{10,150}$/.test(sessionId))throw new Error("بيانات المحاضرة غير صحيحة.");
  const session=await firestoreDoc("teacherLiveSessions/"+sessionId,user,env);
  if(!session||str(session,"teacherUid")!==user.uid)throw new Error("إنهاء المحاضرة متاح لمدرسها فقط.");
  if(str(session,"provider")!=="livekit")throw new Error("هذه المحاضرة ليست على نظام LiveKit.");
  if(str(session,"status")==="ended")return json({success:true,alreadyEnded:true},200,headers);
  const meetingId=str(session,"meetingId");
  if(!/^[A-Za-z0-9_-]{10,150}$/.test(meetingId))throw new Error("بيانات قاعة المحاضرة غير مكتملة.");
  await activeTeacher(user.uid,user,env);
  await markSessionEnded(sessionId,user,env);
  let roomClosed=true;
  try{await livekitDeleteRoom(env,"bawabet-"+meetingId);}catch(error){roomClosed=false;}
  return json({success:true,roomClosed},200,headers);
 }
 if(url.pathname==="/api/files/start"&&request.method==="POST"){
  const user=await authenticate(request,env),body=await request.json();
  await activeTeacher(user.uid,user,env);
  const classId=String(body.classId||"");
  const klass=await firestoreDoc("teacherClasses/"+classId,user,env);
  if(!klass||str(klass,"teacherUid")!==user.uid)throw new Error("الصف غير تابع لأكاديميتك.");
  const size=Number(body.size||0);
  if(!Number.isSafeInteger(size)||size<1||size>50*1024*1024*1024)throw new Error("حجم الملف غير مدعوم. الحد الأقصى 5 جيجابايت.");
  const name=safeName(body.fileName),type=String(body.contentType||"application/octet-stream").slice(0,120);
  const allowedTypes=new Set(["application/pdf","image/png","image/jpeg","image/webp","image/gif","image/avif","video/mp4","video/webm","video/quicktime","video/x-matroska","application/zip","application/octet-stream","text/plain","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]);
  if(!allowedTypes.has(type))throw new Error("نوع الملف غير مدعوم. ارفع PDF أو صورة أو فيديو أو ملف Office.");
  const key="teachers/"+user.uid+"/"+classId+"/"+crypto.randomUUID()+"-"+name;
  const upload=await env.FILES.createMultipartUpload(key,{httpMetadata:{contentType:type},customMetadata:{teacherUid:user.uid,classId,originalName:String(body.fileName||name).slice(0,180)}});
  return json({key,uploadId:upload.uploadId},200,headers);
 }
 if(url.pathname==="/api/files/part"&&request.method==="PUT"){
  const user=await authenticate(request,env);await activeTeacher(user.uid,user,env);
  const key=url.searchParams.get("key")||"",uploadId=url.searchParams.get("uploadId")||"",partNumber=Number(url.searchParams.get("partNumber"));
  if(!key.startsWith("teachers/"+user.uid+"/")||!uploadId||!Number.isInteger(partNumber)||partNumber<1||partNumber>10000)throw new Error("بيانات رفع الملف غير صحيحة.");
  const upload=env.FILES.resumeMultipartUpload(key,uploadId),part=await upload.uploadPart(partNumber,request.body);
  return json({partNumber,etag:part.etag},200,headers);
 }
 if(url.pathname==="/api/files/complete"&&request.method==="POST"){
  const user=await authenticate(request,env),body=await request.json();await activeTeacher(user.uid,user,env);
  const key=String(body.key||""),uploadId=String(body.uploadId||""),parts=body.parts;
  if(!key.startsWith("teachers/"+user.uid+"/")||!uploadId||!Array.isArray(parts)||!parts.length||parts.length>10000)throw new Error("بيانات إكمال الرفع غير صحيحة.");
  const upload=env.FILES.resumeMultipartUpload(key,uploadId);
  const result=await upload.complete(parts.map(p=>({partNumber:Number(p.partNumber),etag:String(p.etag)})));
  return json({key,size:result.size,etag:result.etag},200,headers);
 }
 if(url.pathname==="/api/files/ticket"&&request.method==="POST"){
  const user=await authenticate(request,env),body=await request.json(),contentId=String(body.contentId||"");
  const content=await firestoreDoc("teacherContent/"+contentId,user,env);
  if(!content)throw new Error("الملف غير موجود أو لا تملك صلاحية الوصول إليه.");
  const key=str(content,"storageKey");
  if(!key)throw new Error("هذا المحتوى لا يستخدم تخزين الملفات الجديد.");
  const exp=String(Date.now()+10*60*1000),sig=await signTicket(key,exp,env);
  return json({url:"https://api.bawabet-altamreed.com/api/files/stream?key="+encodeURIComponent(key)+"&exp="+exp+"&sig="+sig},200,headers);
 }
 if(url.pathname==="/api/files/stream"&&request.method==="GET"){
  const key=url.searchParams.get("key")||"",exp=url.searchParams.get("exp")||"",sig=url.searchParams.get("sig")||"";
  if(!key.startsWith("teachers/")||!await verifyTicket(key,exp,sig,env))return new Response("رابط الملف غير صالح أو انتهت صلاحيته.",{status:403});
  const range=request.headers.get("range"),head=await env.FILES.head(key);if(!head)return new Response("الملف غير موجود.",{status:404});
  let object,status=200,extra={},responseSize=head.size;
  if(range){
   const match=/^bytes=(\d*)-(\d*)$/.exec(range);if(!match)return new Response("Invalid range",{status:416});
   const suffix=!match[1]&&match[2],start=suffix?Math.max(0,head.size-Number(match[2])):(match[1]?Number(match[1]):0);
   const end=suffix?head.size-1:(match[2]?Number(match[2]):head.size-1);
   if(start<0||end<start||start>=head.size)return new Response(null,{status:416});
   const last=Math.min(end,head.size-1);object=await env.FILES.get(key,{range:{offset:start,length:last-start+1}});status=206;
   extra["content-range"]="bytes "+start+"-"+last+"/"+head.size;responseSize=last-start+1;
  }else object=await env.FILES.get(key);
  const name=head.customMetadata?.originalName||key.split("/").pop();
  const contentType=head.httpMetadata?.contentType||"application/octet-stream",inline=contentType==="application/pdf"||contentType.startsWith("image/")||contentType.startsWith("video/")||contentType==="text/plain";
  const outHeaders={"content-type":contentType,"content-length":String(responseSize),"accept-ranges":"bytes","x-content-type-options":"nosniff","cache-control":"private, no-store","content-disposition":(inline?"inline":"attachment")+"; filename*=UTF-8''"+encodeURIComponent(name),...extra};
  return new Response(object.body,{status,headers:outHeaders});
 }
 return json({error:"Not found"},404,headers);
}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("origin")||"";
 try{
  if(url.pathname.startsWith("/api/"))return await handleApi(request,url,env,origin);
  return json({error:"Not found"},404,cors(origin));
 }catch(error){return json({error:error.message||"حدث خطأ غير متوقع."},400,cors(origin));}
}};
