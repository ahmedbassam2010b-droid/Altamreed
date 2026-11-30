const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8",...headers}});
const cors=(origin)=>({
 "access-control-allow-origin":origin,
 "access-control-allow-methods":"GET,POST,PUT,OPTIONS",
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
 return {uid:data.users[0].localId,name:data.users[0].displayName||data.users[0].email||"مستخدم",token};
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
async function handleApi(request,url,env,origin){
 const headers=cors(origin);
 if(!env.FIREBASE_API_KEY||!env.FIREBASE_PROJECT_ID)throw new Error("إعدادات Firebase غير مكتملة على Worker.");
 if(url.pathname.startsWith("/api/live/")&&(!env.LIVEKIT_API_KEY||!env.LIVEKIT_API_SECRET||!env.LIVEKIT_WS_URL||!env.LIVEKIT_API_URL))throw new Error("إعداد خادم البث LiveKit غير مكتمل على Worker.");
 if(url.pathname.startsWith("/api/files/")&&(!env.FILES||!env.DOWNLOAD_SIGNING_SECRET))throw new Error("إعداد تخزين R2 غير مكتمل على Worker.");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(!allowedOrigin(origin))return json({error:"Origin not allowed"},403,headers);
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
