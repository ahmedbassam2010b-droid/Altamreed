import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const rules = read("firestore.rules");
const platform = read("js/platform.js");
const gradingWorker = read("cloudflare/live-storage-api.js");
const admin = read("js/admin.js");

assert.match(rules, /match \/examAnswerKeys\/\{id\}\{allow read,write:if isAdmin\(\);\}/,
  "Exam answer keys must be admin-only.");
assert.match(rules, /match \/challengeAnswerKeys\/\{id\}\{allow read,write:if isAdmin\(\);\}/,
  "Challenge answer keys must be admin-only.");
assert.match(rules, /match \/examAttempts\/\{id\}\{[\s\S]*?allow create,update,delete:if isAdmin\(\);/,
  "Only the trusted grading service/admin may create or change exam attempts.");

assert.match(rules, /match \/challengeResponses\/\{id\}\{[\s\S]*?allow create:if[\s\S]*?status=="pending"[\s\S]*?keys\(\)\.hasOnly\(\["uid","challengeId","selectedIndex","status","submittedAt"\]\)/,
  "Students may only submit an ungraded challenge response.");
assert.match(rules, /match \/xpTransactions\/\{id\}\{[\s\S]*?allow create:if isAdmin\(\)/,
  "Only admins may create XP transactions.");
assert.doesNotMatch(rules, /owns\(uid\)[^;]*affectedKeys\(\)\.hasOnly\(\['xp','updatedAt'\]\)/,
  "Students must not directly increase their XP.");

const examStart = platform.indexOf("async function exam()");
const examEnd = platform.indexOf("async function result()", examStart);
assert.ok(examStart >= 0 && examEnd > examStart, "Exam and result handlers must exist.");
const examCode = platform.slice(examStart, examEnd);
assert.doesNotMatch(examCode, /examAnswerKeys|correctIndexes|getExamXp|xpTransactions|publicProfiles/,
  "The student exam client must not read answer keys or award scores/XP.");
assert.match(examCode, /api\.bawabet-altamreed\.com\/api\/exams\/submit/, "Student exam submissions must go through the trusted grading Worker.");
assert.match(platform, /status==="graded"/, "Student results must display the automatically graded status.");

const challengeStart = platform.indexOf("async function challenge()");
const challengeEnd = platform.indexOf("async function", challengeStart + 10);
assert.ok(challengeStart >= 0 && challengeEnd > challengeStart, "Challenge handler must exist.");
const challengeCode = platform.slice(challengeStart, challengeEnd);
assert.doesNotMatch(challengeCode, /challengeAnswerKeys|correctIndex|xpTransactions|publicProfiles/,
  "The student challenge client must not read answer keys or award XP.");
assert.match(challengeCode, /status:"pending"/, "Challenge submissions must remain pending review.");

assert.match(admin, /function refreshQuestionCorrectOptions\(/, "Question editor must support dynamic answer choices.");
assert.match(admin, /if\(count>=4\)return report\("الحد الأقصى 4 اختيارات/, "Admin question editor must limit questions to four choices.");
assert.match(admin, /q\.choices\.length>4/, "Admin form validation must enforce the four-choice limit.");
assert.match(gradingWorker, /choices\.length>4/, "Trusted grading must independently enforce the four-choice limit.");
assert.match(admin, /examRewardXp/, "Admins must configure exam XP rewards.");
assert.match(admin, /examPassPercent/, "Admins must configure an independent passing percentage for each exam.");
assert.match(admin, /autoGrade:true/, "New exams must be marked for server-side automatic grading.");
assert.match(admin, /async function reviewChallengeResponse\(/, "Admin challenge review handler must exist.");
assert.match(gradingWorker, /url\.pathname==="\/api\/exams\/submit"/, "Automatic exam submissions must use the Worker API.");
assert.match(gradingWorker, /examServiceToken\(/, "Answer keys must be read by a trusted service account.");
assert.match(gradingWorker, /examAnswerKeys\//, "The trusted grading Worker must read the private answer key.");
assert.match(gradingWorker, /status:"graded"/, "The trusted Worker must store final graded attempts.");
assert.match(gradingWorker, /xpTransactions\/exam_/, "XP must be awarded at most once per student and exam.");
assert.match(gradingWorker, /examPasses\//, "A successful exam must create a server-owned pass lock.");
assert.match(gradingWorker, /passPercent=examFsRead\(exam,"passPercent"\)\?\?examFsRead\(exam,"xpMinPercent"\)/, "Legacy exams must retain their saved per-exam threshold until migrated.");
assert.match(gradingWorker, /passed=percentage>=passPercent/, "The server must use the passing percentage configured on each exam.");
assert.match(gradingWorker, /Math\.round\(rewardXp\*percentage\/100\)/, "Successful students must receive XP proportional to their achieved percentage.");
assert.match(gradingWorker, /passingPercent:passPercent/, "The configured passing percentage must be saved with the result.");
assert.match(gradingWorker, /if\(existingPass\)throw new Error\(/, "The grading Worker must reject submissions after a student has passed.");
assert.match(gradingWorker, /examPasses\/.*?currentDocument:\{exists:false\}/s, "The pass lock must be created atomically and only once.");
assert.match(platform, /async function exams\(\)[\s\S]*?own\("examAttempts"\)/, "The exam list must derive passed state from the student's attempts.");
assert.match(platform, /examPasses/, "The exam page must check the server-owned pass lock before opening.");
assert.match(platform, /a\.passingPercent!==undefined/, "The student UI must derive passed state from each attempt’s configured passing percentage.");
assert.match(platform, /إعادة المحاولة/, "Failed students must be able to retry the exam.");
assert.match(rules, /match \/examPasses\/\{id\}[\s\S]*?resource\.data\.uid==request\.auth\.uid/, "Students may read only their own pass lock.");
console.log("Assessment security checks passed.");

const academyRules = rules.slice(rules.indexOf("function academyExists"));
const teacherDashboard = read("js/teacher-dashboard.js");
const studentAcademy = read("js/student-academy.js");
const teachersAdmin = read("js/teachers-admin.js");

assert.match(rules, /function academyMemberOfClass\(teacherUid,classId\)/,
  "Academy access must be scoped to the student's enrolled class.");
assert.match(rules, /match \/academyInvites\/\{code\}[\s\S]*?request\.resource\.data\.uses==resource\.data\.get\("uses",0\)\+1/,
  "Invitation redemption must increment the use counter exactly once.");
assert.match(rules, /existsAfter\([\s\S]*?academyMemberships[\s\S]*?getAfter\([\s\S]*?inviteCode/,
  "Invitation use increments must be atomic with membership creation.");
assert.match(rules, /!exists\([\s\S]*?academyMemberships/,
  "An existing membership must not be reusable to consume invite uses.");
assert.match(rules, /maxUses/,
  "Invitation rules must support maximum redemption counts.");
assert.match(rules, /match \/teacherExams\/\{id\}[\s\S]*?academyMemberOfClass\(resource\.data\.teacherUid,resource\.data\.classId\)/,
  "Students may only read published exams for their enrolled class.");
assert.match(rules, /match \/teacherPosts\/\{id\}[\s\S]*?academyMemberOfClass\(resource\.data\.teacherUid,resource\.data\.classId\)/,
  "Students may only read posts for their enrolled class.");
assert.match(rules, /match \/teacherLiveSessions\/\{id\}[\s\S]*?academyMemberOfClass\(resource\.data\.teacherUid,resource\.data\.classId\)/,
  "Students may only read live sessions for their enrolled class.");
assert.match(rules, /resource\.data\.status=="submitted"[\s\S]*?request\.resource\.data\.status=="graded"/,
  "Teacher exam attempts may be graded only once.");
assert.match(rules, /get\(\/databases\/\$\(database\)\/documents\/teacherConversations\/\$\(request\.resource\.data\.conversationId\)\)\.data\.participantUids==request\.resource\.data\.participantUids/,
  "Messages must use the exact participant list of their conversation.");
assert.match(rules, /participantUids\.size\(\)==2/,
  "Academy conversations must be limited to the teacher and the enrolled student.");
assert.match(teacherDashboard, /تحديد كمقروء/,
  "Teachers must be able to mark notifications as read.");
assert.match(studentAcademy, /تحديد كمقروء/,
  "Academy students must be able to mark notifications as read.");
assert.match(rules, /request\.resource\.data\.read is bool/,
  "Notification read state must be boolean.");
assert.match(teacherDashboard, /runTransaction\(db,async transaction=>\{const profile=await transaction\.get\(profileRef\)/,
  "Teacher class creation must enforce class limits transactionally.");
assert.match(rules, /classCount<=resource\.data\.get\("maxClasses",10\)/,
  "Firestore must enforce the teacher class subscription limit.");
assert.match(teacherDashboard, /academySlug:teacher\.academySlug/,
  "Teacher-created classes and invitation records must be tied to their academy.");
assert.match(teacherDashboard, /maxUses/,
  "Teacher dashboard must configure invite redemption limits.");
assert.match(teacherDashboard, /g\.classId!==c\.id/,
  "Teacher dashboard must prevent selecting a group from another class.");
assert.match(teacherDashboard, /async function changeMembershipStatus\(/,
  "Teachers must be able to suspend and reactivate academy students.");
assert.match(teacherDashboard, /studentCount:count-1/,
  "Suspending a student must release an academy seat.");
assert.match(teachersAdmin, /saveLimits/,
  "Administrators must be able to manage academy subscription limits.");
assert.match(teacherDashboard, /activeMemberCount=list\.filter\(m=>m\.status==="active"\)\.length/,
  "Teacher dashboard must report real active student counts.");
assert.match(studentAcademy, /runTransaction\(db,async transaction=>/,
  "Academy joining must be performed as one atomic transaction.");
assert.match(studentAcademy, /where\("classId","==",m\.classId\)/,
  "Academy student queries must include the student's class.");
assert.match(studentAcademy, /maxStudents/,
  "Academy joins must enforce the academy-wide student limit.");
assert.match(studentAcademy, /transaction\.update\(profileRef,\{studentCount:studentCount\+1/,
  "Academy student counts must be incremented in the join transaction.");
assert.match(teacherDashboard, /academySlug:teacher\.academySlug/,
  "Invitation records must identify their academy for capacity enforcement.");
assert.match(rules, /studentCount<=resource\.data\.get\("maxStudents",100\)/,
  "Firestore must enforce the academy-wide student capacity.");
assert.match(rules, /getAfter\([\s\S]*?academyProfiles[\s\S]*?studentCount/,
  "Membership creation must be atomic with the academy capacity counter.");
assert.match(studentAcademy, /!u\.emailVerified/,
  "Unverified accounts must not access academy student pages.");
console.log("Academy isolation and invitation checks passed.");

const liveWorker = read("cloudflare/live-storage-api.js");
const liveRoom = read("js/live-room.js");
assert.match(liveWorker, /url\.pathname==="\/api\/live\/join"/,
  "LiveKit join must use the authenticated Worker endpoint.");
assert.match(liveWorker, /str\(membership,"classId"\)!==classId/,
  "LiveKit join must verify the student's active class membership.");
assert.match(liveWorker, /url\.pathname==="\/api\/live\/permissions"[\s\S]*?str\(session,"teacherUid"\)!==user\.uid/,
  "Only the owning teacher may approve or revoke student publishing.");
assert.match(liveWorker, /url\.pathname==="\/api\/live\/end"[\s\S]*?str\(session,"teacherUid"\)!==user\.uid[\s\S]*?markSessionEnded[\s\S]*?livekitDeleteRoom/,
  "Only the owning teacher may end a LiveKit session.");
assert.match(liveWorker, /canPublish:!!canPublish[\s\S]*?teacher\?\{canPublishSources:[\s\S]*?\}:\{\}/,
  "Student LiveKit tokens must not grant publish sources before approval.");
assert.match(liveWorker, /roomCreate:true[\s\S]*?ttlSeconds:300/,
  "The short-lived LiveKit deletion token must have the roomCreate grant.");
assert.match(liveWorker, /exp:now\+ttlSeconds/,
  "LiveKit access token duration must be explicit and configurable.");
assert.doesNotMatch(liveWorker, /JAAS_APP_ID|jaasToken/,
  "The active live API must not depend on the old JaaS token path.");
assert.match(liveRoom, /destinationIdentities/,
  "A denied raised-hand request must be sent to the requesting student only.");
assert.match(liveRoom, /hand-denied/,
  "Students must receive feedback when their raised-hand request is declined.");
assert.match(liveRoom, /liveEnd/,
  "The teacher live-room UI must expose the end-session action.");
assert.match(liveRoom, /liveScreen/,
  "The teacher live-room UI must expose screen sharing.");
console.log("LiveKit authorization and classroom UI checks passed.");
