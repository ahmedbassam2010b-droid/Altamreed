import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const rules = read("firestore.rules");
const platform = read("js/platform.js");
const admin = read("js/admin.js");

assert.match(rules, /match \/examAnswerKeys\/\{id\}\{allow read,write:if isAdmin\(\);\}/,
  "Exam answer keys must be admin-only.");
assert.match(rules, /match \/challengeAnswerKeys\/\{id\}\{allow read,write:if isAdmin\(\);\}/,
  "Challenge answer keys must be admin-only.");
assert.match(rules, /match \/examAttempts\/\{id\}\{[\s\S]*?allow create:if[\s\S]*?status=="pending"[\s\S]*?keys\(\)\.hasOnly\(\["uid","examId","examTitle","answers","questionCount","status","duration","submittedAt","autoSubmitted"\]\)/,
  "Students may only create pending exam attempts without grades or XP.");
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
assert.match(examCode, /status:"pending"/, "Exam submissions must remain pending review.");

const challengeStart = platform.indexOf("async function challenge()");
const challengeEnd = platform.indexOf("async function", challengeStart + 10);
assert.ok(challengeStart >= 0 && challengeEnd > challengeStart, "Challenge handler must exist.");
const challengeCode = platform.slice(challengeStart, challengeEnd);
assert.doesNotMatch(challengeCode, /challengeAnswerKeys|correctIndex|xpTransactions|publicProfiles/,
  "The student challenge client must not read answer keys or award XP.");
assert.match(challengeCode, /status:"pending"/, "Challenge submissions must remain pending review.");

assert.match(admin, /async function gradeAttempt\(/, "Admin exam review handler must exist.");
assert.match(admin, /async function reviewChallengeResponse\(/, "Admin challenge review handler must exist.");
console.log("Assessment security checks passed.");

const academyRules = rules.slice(rules.indexOf("function academyExists"));
const teacherDashboard = read("js/teacher-dashboard.js");
const studentAcademy = read("js/student-academy.js");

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
assert.match(rules, /request\.resource\.data\.read is bool/,
  "Notification read state must be boolean.");
assert.match(teacherDashboard, /maxUses/,
  "Teacher dashboard must configure invite redemption limits.");
assert.match(teacherDashboard, /g\.classId!==c\.id/,
  "Teacher dashboard must prevent selecting a group from another class.");
assert.match(teacherDashboard, /activeMemberCount=list\.length/,
  "Teacher dashboard must report real active student counts.");
assert.match(studentAcademy, /runTransaction\(db,async transaction=>/,
  "Academy joining must be performed as one atomic transaction.");
assert.match(studentAcademy, /where\("classId","==",m\.classId\)/,
  "Academy student queries must include the student's class.");
assert.match(studentAcademy, /!u\.emailVerified/,
  "Unverified accounts must not access academy student pages.");
console.log("Academy isolation and invitation checks passed.");
