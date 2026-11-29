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
assert.match(rules, /match \/examAttempts\/\{id\}\{allow create:if[\s\S]*?status=="pending"[\s\S]*?keys\(\)\.hasOnly\(\["uid","examId","examTitle","answers","questionCount","status","duration","submittedAt","autoSubmitted"\]\)/,
  "Students may only create pending exam attempts without grades or XP.");
assert.match(rules, /match \/challengeResponses\/\{id\}\{allow create:if[\s\S]*?status=="pending"[\s\S]*?keys\(\)\.hasOnly\(\["uid","challengeId","selectedIndex","status","submittedAt"\]\)/,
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
