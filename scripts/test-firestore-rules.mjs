import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from "@firebase/rules-unit-testing";
import {
  collection, doc, getDoc, setDoc, updateDoc, runTransaction, Timestamp
} from "firebase/firestore";

const projectId = "demo-bawabet";
const rules = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
const env = await initializeTestEnvironment({
  projectId,
  firestore: { rules }
});
const now = Date.now();
const past = Timestamp.fromDate(new Date(now - 86400000));
const future = Timestamp.fromDate(new Date(now + 30 * 86400000));
const stamp = Timestamp.now();

async function seed() {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "admins", "admin"), { active: true });
    await setDoc(doc(db, "grades", "g1"), { active: true, name: "Grade 1" });
    await setDoc(doc(db, "users", "student"), { uid: "student", gradeId: "g1" });
    await setDoc(doc(db, "publicProfiles", "student"), { displayName: "Student", xp: 0 });
    await setDoc(doc(db, "exams", "core-exam"), {
      title: "Core Exam", gradeId: "g1", published: true,
      questions: [{ text: "Q1", choices: ["A", "B"] }, { text: "Q2", choices: ["A", "B"] }]
    });
    await setDoc(doc(db, "examAnswerKeys", "core-exam"), { correctIndexes: [1, 0] });
    await setDoc(doc(db, "dailyChallenges", "daily-1"), {
      title: "Daily", gradeId: "g1", published: true, choices: ["A", "B"], rewardXp: 10
    });
    await setDoc(doc(db, "challengeAnswerKeys", "daily-1"), { correctIndex: 1 });

    await setDoc(doc(db, "teachers", "teacher"), {
      uid: "teacher", academySlug: "teacher-academy", active: true, status: "active",
      subscriptionStartAt: past, subscriptionEndAt: future
    });
    await setDoc(doc(db, "teacherClasses", "class-a"), {
      teacherUid: "teacher", name: "Class A", active: true
    });
    await setDoc(doc(db, "teacherClasses", "class-b"), {
      teacherUid: "teacher", name: "Class B", active: true
    });
    await setDoc(doc(db, "teacherSubjects", "subject-a"), {
      teacherUid: "teacher", classId: "class-a", name: "Subject A"
    });
    await setDoc(doc(db, "teacherSubjects", "subject-b"), {
      teacherUid: "teacher", classId: "class-b", name: "Subject B"
    });
    await setDoc(doc(db, "academyMemberships", "student_teacher"), {
      studentUid: "student", teacherUid: "teacher", classId: "class-a",
      groupId: "", status: "active", inviteCode: "seed", joinedAt: stamp
    });
    await setDoc(doc(db, "academyProfiles", "teacher-academy"), {
      teacherUid: "teacher", slug: "teacher-academy", studentCount: 1, maxStudents: 2, classCount: 2, maxClasses: 3
    });
    await setDoc(doc(db, "teachers", "teacher-expired"), {
      uid: "teacher-expired", active: true, status: "active",
      subscriptionStartAt: future, subscriptionEndAt: future
    });
    await setDoc(doc(db, "teacherClasses", "class-expired"), {
      teacherUid: "teacher-expired", name: "Expired Class", active: true
    });
    await setDoc(doc(db, "academyMemberships", "student_teacher-expired"), {
      studentUid: "student", teacherUid: "teacher-expired", classId: "class-expired",
      groupId: "", status: "active", inviteCode: "seed-expired", joinedAt: stamp
    });
    await setDoc(doc(db, "teacherContent", "content-expired"), {
      teacherUid: "teacher-expired", classId: "class-expired", subjectId: "none",
      title: "Expired", active: true, body: "Expired subscription content"
    });
    await setDoc(doc(db, "teachers", "teacher-two"), {
      uid: "teacher-two", academySlug: "academy-two", active: true, status: "active",
      subscriptionStartAt: past, subscriptionEndAt: future
    });
    await setDoc(doc(db, "teacherClasses", "class-c"), {
      teacherUid: "teacher-two", name: "Class C", active: true
    });
    await setDoc(doc(db, "academyProfiles", "academy-two"), {
      teacherUid: "teacher-two", slug: "academy-two", studentCount: 0, maxStudents: 5, classCount: 1, maxClasses: 5
    });
    await setDoc(doc(db, "teacherExams", "exam-a"), {
      teacherUid: "teacher", classId: "class-a", subjectId: "subject-a",
      title: "Exam A", published: true, duration: 30,
      questions: [{ text: "Q1", choices: ["A", "B"] }, { text: "Q2", choices: ["A", "B"] }]
    });
    await setDoc(doc(db, "teacherExams", "exam-b"), {
      teacherUid: "teacher", classId: "class-b", subjectId: "subject-b",
      title: "Exam B", published: true, duration: 30,
      questions: [{ text: "Q1", choices: ["A", "B"] }]
    });
    await setDoc(doc(db, "teacherExamAnswerKeys", "exam-a"), {
      teacherUid: "teacher", examId: "exam-a", answerIndexes: [1, 0]
    });
    await setDoc(doc(db, "teacherContent", "content-a"), {
      teacherUid: "teacher", classId: "class-a", subjectId: "subject-a",
      title: "A", active: true, body: "A"
    });
    await setDoc(doc(db, "teacherContent", "content-b"), {
      teacherUid: "teacher", classId: "class-b", subjectId: "subject-b",
      title: "B", active: true, body: "B"
    });
    await setDoc(doc(db, "teacherPosts", "post-a"), {
      teacherUid: "teacher", classId: "class-a", body: "A"
    });
    await setDoc(doc(db, "teacherPosts", "post-b"), {
      teacherUid: "teacher", classId: "class-b", body: "B"
    });
    await setDoc(doc(db, "teacherLiveSessions", "live-a"), {
      teacherUid: "teacher", classId: "class-a", status: "scheduled"
    });
    await setDoc(doc(db, "teacherLiveSessions", "live-b"), {
      teacherUid: "teacher", classId: "class-b", status: "scheduled"
    });
    await setDoc(doc(db, "academyInvites", "ONE-USE"), {
      teacherUid: "teacher", academySlug: "teacher-academy", classId: "class-a", className: "Class A",
      groupId: "", groupName: "", active: true, uses: 0, maxUses: 1,
      expiresAt: future
    });
    await setDoc(doc(db, "academyInvites", "TWO-ACADEMY"), {
      teacherUid: "teacher-two", academySlug: "academy-two", classId: "class-c",
      className: "Class C", groupId: "", groupName: "", active: true,
      uses: 0, maxUses: 1, expiresAt: future
    });
    await setDoc(doc(db, "academyInvites", "NO-USE"), {
      teacherUid: "teacher", academySlug: "teacher-academy", classId: "class-a", className: "Class A",
      groupId: "", groupName: "", active: true, uses: 0, maxUses: 0,
      expiresAt: future
    });
  });
}

async function testCoreAssessments() {
  const student = env.authenticatedContext("student").firestore();
  const admin = env.authenticatedContext("admin").firestore();

  await assertSucceeds(updateDoc(doc(admin, "academyProfiles", "teacher-academy"), {
    studentCount: 1, maxStudents: 2, classCount: 2, maxClasses: 3
  }));
  await assertFails(getDoc(doc(student, "examAnswerKeys", "core-exam")));
  await assertFails(getDoc(doc(student, "challengeAnswerKeys", "daily-1")));
  await assertSucceeds(getDoc(doc(student, "challengeResponses", "daily-1_student")));
  await assertFails(updateDoc(doc(student, "publicProfiles", "student"), { xp: 40, updatedAt: stamp }));
  await assertFails(setDoc(doc(student, "xpTransactions", "student-forged"), {
    uid: "student", amount: 40, sourceType: "exam", reason: "forged"
  }));

  await assertFails(setDoc(doc(student, "examAttempts", "core-attempt"), {
    uid: "student", examId: "core-exam", examTitle: "Core Exam",
    answers: [1, 0], questionCount: 2, status: "graded", duration: 30,
    score: 2, maxScore: 2, percentage: 100, xpAwarded: 40,
    submittedAt: stamp, autoSubmitted: false
  }));
  await assertSucceeds(setDoc(doc(admin, "examAttempts", "core-attempt"), {
    uid: "student", examId: "core-exam", examTitle: "Core Exam",
    answers: [1, 0], questionCount: 2, status: "graded", duration: 30,
    score: 2, maxScore: 2, percentage: 100, xpAwarded: 40,
    submittedAt: stamp, autoSubmitted: false
  }));
  await assertFails(setDoc(doc(student, "examAttempts", "forged-attempt"), {
    uid: "student", examId: "core-exam", examTitle: "Core Exam",
    answers: [1, 0], questionCount: 2, status: "graded", duration: 30,
    score: 2, maxScore: 2, percentage: 100, xpAwarded: 40,
    submittedAt: stamp, autoSubmitted: false
  }));
  await assertSucceeds(setDoc(doc(student, "challengeResponses", "daily-1_student"), {
    uid: "student", challengeId: "daily-1", selectedIndex: 1,
    status: "pending", submittedAt: stamp
  }));
  await assertFails(setDoc(doc(student, "challengeResponses", "daily-1_student-forged"), {
    uid: "student", challengeId: "daily-1", selectedIndex: 1,
    isCorrect: true, xpAwarded: 40, status: "reviewed", submittedAt: stamp
  }));
  await assertSucceeds(getDoc(doc(admin, "examAnswerKeys", "core-exam")));
  await assertSucceeds(getDoc(doc(admin, "challengeAnswerKeys", "daily-1")));
  await assertSucceeds(updateDoc(doc(admin, "examAttempts", "core-attempt"), {
    status: "reviewed", score: 2, maxScore: 2, percentage: 100,
    xpAwarded: 40, reviewedAt: stamp
  }));
  await assertSucceeds(setDoc(doc(admin, "examResults", "core-attempt"), {
    uid: "student", examId: "core-exam", score: 2, maxScore: 2, percentage: 100
  }));
  await assertSucceeds(updateDoc(doc(admin, "publicProfiles", "student"), { xp: 40, updatedAt: stamp }));
  await assertSucceeds(setDoc(doc(admin, "xpTransactions", "exam_core-attempt"), {
    uid: "student", amount: 40, sourceType: "exam", reason: "Approved exam"
  }));
  await assertSucceeds(updateDoc(doc(admin, "challengeResponses", "daily-1_student"), {
    status: "reviewed", isCorrect: true, xpAwarded: 10, reviewedAt: stamp
  }));
}

async function testAcademyIsolationAndExams() {
  const student = env.authenticatedContext("student").firestore();
  const teacher = env.authenticatedContext("teacher").firestore();
  const memberRef = doc(teacher, "academyMemberships", "student_teacher");
  const profileRef = doc(teacher, "academyProfiles", "teacher-academy");
  await assertSucceeds(runTransaction(teacher, async tx => {
    const profile = await tx.get(profileRef);
    tx.update(profileRef, { studentCount: profile.data().studentCount - 1, lastSeatChangeStudentUid: "student", updatedAt: stamp });
    tx.update(memberRef, { status: "suspended", updatedAt: stamp });
  }));
  await assertFails(getDoc(doc(student, "teacherContent", "content-a")));
  await assertSucceeds(runTransaction(teacher, async tx => {
    const profile = await tx.get(profileRef);
    tx.update(profileRef, { studentCount: profile.data().studentCount + 1, lastSeatChangeStudentUid: "student", updatedAt: stamp });
    tx.update(memberRef, { status: "active", updatedAt: stamp });
  }));
  await assertSucceeds(getDoc(doc(student, "teacherContent", "content-a")));
  await assertSucceeds(runTransaction(teacher, async tx => {
    const profileRef = doc(teacher, "academyProfiles", "teacher-academy");
    const profile = await tx.get(profileRef);
    const classRef = doc(teacher, "teacherClasses", "class-a3");
    tx.set(classRef, {
      teacherUid: "teacher", academySlug: "teacher-academy",
      name: "Class A3", active: true
    });
    tx.update(profileRef, { classCount: profile.data().classCount + 1, updatedAt: stamp });
  }));
  await assertFails(runTransaction(teacher, async tx => {
    const profileRef = doc(teacher, "academyProfiles", "teacher-academy");
    const profile = await tx.get(profileRef);
    const classRef = doc(teacher, "teacherClasses", "class-a4");
    tx.set(classRef, {
      teacherUid: "teacher", academySlug: "teacher-academy",
      name: "Class A4", active: true
    });
    tx.update(profileRef, { classCount: profile.data().classCount + 1, updatedAt: stamp });
  }));
  await assertSucceeds(getDoc(doc(student, "teacherExams", "exam-a")));
  await assertFails(getDoc(doc(student, "teacherExams", "exam-b")));
  await assertSucceeds(getDoc(doc(student, "teacherExamAttempts", "exam-a_student")));
  await assertSucceeds(getDoc(doc(student, "teacherConversations", "student_teacher")));
  await assertSucceeds(getDoc(doc(student, "teacherDailyAttendance", "student_teacher_2026-11-29")));
  await assertSucceeds(setDoc(doc(student, "teacherDailyAttendance", "student_teacher_2026-11-29"), {
    studentUid: "student", teacherUid: "teacher", classId: "class-a",
    className: "Class A", dateKey: "2026-11-29", status: "present",
    source: "student-self-checkin", checkedInAt: stamp
  }));
  await assertFails(updateDoc(doc(student, "teacherDailyAttendance", "student_teacher_2026-11-29"), {
    status: "absent"
  }));
  await assertSucceeds(getDoc(doc(student, "teacherContent", "content-a")));
  await assertFails(getDoc(doc(student, "teacherContent", "content-b")));
  await assertFails(getDoc(doc(student, "teacherContent", "content-expired")));
  await assertSucceeds(getDoc(doc(student, "teacherPosts", "post-a")));
  await assertFails(getDoc(doc(student, "teacherPosts", "post-b")));
  await assertSucceeds(getDoc(doc(student, "teacherLiveSessions", "live-a")));
  await assertFails(getDoc(doc(student, "teacherLiveSessions", "live-b")));
  await assertSucceeds(updateDoc(doc(teacher, "teacherLiveSessions", "live-a"), {
    status: "ended", endedAt: stamp
  }));
  await assertFails(updateDoc(doc(student, "teacherLiveSessions", "live-a"), {
    status: "ended", endedAt: stamp
  }));
  await assertFails(getDoc(doc(student, "teacherExamAnswerKeys", "exam-a")));
  await assertSucceeds(getDoc(doc(teacher, "teacherExamAnswerKeys", "exam-a")));

  const attemptRef = doc(student, "teacherExamAttempts", "exam-a_student");
  await assertSucceeds(setDoc(attemptRef, {
    teacherUid: "teacher", studentUid: "student", examId: "exam-a",
    examTitle: "Exam A", classId: "class-a", className: "Class A",
    answers: [1, 0], status: "submitted", submittedAt: stamp
  }));
  await assertSucceeds(updateDoc(doc(teacher, "teacherExamAttempts", "exam-a_student"), {
    score: 2, maxScore: 2, feedback: "Good", status: "graded", gradedAt: stamp
  }));
  await assertFails(updateDoc(doc(teacher, "teacherExamAttempts", "exam-a_student"), {
    score: 1, maxScore: 2, feedback: "Changed", status: "graded", gradedAt: stamp
  }));
  await assertSucceeds(setDoc(doc(teacher, "teacherGrades", "grade-a"), {
    teacherUid: "teacher", studentUid: "student", classId: "class-a",
    className: "Class A", assessmentName: "Quiz", score: 8, maxScore: 10,
    notes: "", gradedAt: stamp
  }));
  await assertSucceeds(getDoc(doc(student, "teacherGrades", "grade-a")));
  await assertFails(setDoc(doc(student, "teacherGrades", "forged-grade"), {
    teacherUid: "teacher", studentUid: "student", classId: "class-a",
    score: 10, maxScore: 10
  }));
}

async function testAtomicInvitations() {
  const student2 = env.authenticatedContext("student2").firestore();
  const inviteRef = doc(student2, "academyInvites", "ONE-USE");
  const membershipRef = doc(student2, "academyMemberships", "student2_teacher");

  await assertSucceeds(runTransaction(student2, async tx => {
    const invite = await tx.get(inviteRef);
    assert.equal(invite.exists(), true);
    const membership = await tx.get(membershipRef);
    assert.equal(membership.exists(), false);
    const profileRef = doc(student2, "academyProfiles", "teacher-academy");
    const profile = await tx.get(profileRef);
    assert.equal(profile.data().studentCount, 1);
    tx.set(membershipRef, {
      studentUid: "student2", teacherUid: "teacher", classId: "class-a",
      groupId: "", className: "Class A", groupName: "", status: "active",
      inviteCode: "ONE-USE", joinedAt: stamp
    });
    tx.update(inviteRef, { uses: invite.data().uses + 1 });
    tx.update(profileRef, { studentCount: profile.data().studentCount + 1, updatedAt: stamp });
  }));

  const student3 = env.authenticatedContext("student3").firestore();
  await assertFails(runTransaction(student3, async tx => {
    const invite = await tx.get(doc(student3, "academyInvites", "ONE-USE"));
    const membership = doc(student3, "academyMemberships", "student3_teacher");
    tx.set(membership, {
      studentUid: "student3", teacherUid: "teacher", classId: "class-a",
      groupId: "", className: "Class A", groupName: "", status: "active",
      inviteCode: "ONE-USE", joinedAt: stamp
    });
    tx.update(doc(student3, "academyInvites", "ONE-USE"), { uses: invite.data().uses + 1 });
  }));
  await assertFails(updateDoc(doc(student2, "academyInvites", "ONE-USE"), { uses: 2 }));

  await assertFails(runTransaction(student3, async tx => {
    const invite = await tx.get(doc(student3, "academyInvites", "NO-USE"));
    const profileRef = doc(student3, "academyProfiles", "teacher-academy");
    const profile = await tx.get(profileRef);
    const membership = doc(student3, "academyMemberships", "student3_teacher");
    tx.set(membership, {
      studentUid: "student3", teacherUid: "teacher", classId: "class-a",
      groupId: "", className: "Class A", groupName: "", status: "active",
      inviteCode: "NO-USE", joinedAt: stamp
    });
    tx.update(doc(student3, "academyInvites", "NO-USE"), { uses: invite.data().uses + 1 });
    tx.update(profileRef, { studentCount: profile.data().studentCount + 1, updatedAt: stamp });
  }));
  await assertFails(setDoc(doc(student3, "academyMemberships", "student3_teacher"), {
    studentUid: "student3", teacherUid: "teacher", classId: "class-a",
    groupId: "", className: "Class A", groupName: "", status: "active",
    inviteCode: "NO-USE", joinedAt: stamp
  }));
  await assertSucceeds(runTransaction(student2, async tx => {
    const inviteRef2 = doc(student2, "academyInvites", "TWO-ACADEMY");
    const invite2 = await tx.get(inviteRef2);
    const membership2 = doc(student2, "academyMemberships", "student2_teacher-two");
    const old2 = await tx.get(membership2);
    const profileRef2 = doc(student2, "academyProfiles", "academy-two");
    const profile2 = await tx.get(profileRef2);
    assert.equal(old2.exists(), false);
    tx.set(membership2, {
      studentUid: "student2", teacherUid: "teacher-two", classId: "class-c",
      groupId: "", className: "Class C", groupName: "", status: "active",
      inviteCode: "TWO-ACADEMY", joinedAt: stamp
    });
    tx.update(inviteRef2, { uses: invite2.data().uses + 1 });
    tx.update(profileRef2, { studentCount: profile2.data().studentCount + 1, updatedAt: stamp });
  }));
  await assertSucceeds(getDoc(doc(student2, "academyMemberships", "student2_teacher-two")));
}

async function testAcademyMessaging() {
  const student = env.authenticatedContext("student").firestore();
  const teacher = env.authenticatedContext("teacher").firestore();
  const outsider = env.authenticatedContext("outsider").firestore();
  const conversationId = "student_teacher";
  await assertSucceeds(setDoc(doc(student, "teacherConversations", conversationId), {
    teacherUid: "teacher", studentUid: "student",
    participantUids: ["student", "teacher"], lastMessage: "Hello",
    createdAt: stamp, updatedAt: stamp
  }));
  await assertFails(setDoc(doc(student, "teacherConversations", "student_teacher_outsider"), {
    teacherUid: "teacher", studentUid: "student",
    participantUids: ["student", "teacher", "outsider"], lastMessage: "Leak",
    createdAt: stamp, updatedAt: stamp
  }));
  await assertSucceeds(setDoc(doc(student, "teacherMessages", "message-1"), {
    conversationId, teacherUid: "teacher", studentUid: "student",
    senderUid: "student", participantUids: ["student", "teacher"],
    body: "Hello", createdAt: stamp
  }));
  await assertSucceeds(setDoc(doc(student, "teacherNotifications", "notice-1"), {
    recipientUid: "teacher", senderUid: "student", teacherUid: "teacher",
    title: "New message", body: "Hello", conversationId, read: false, createdAt: stamp
  }));
  await assertSucceeds(getDoc(doc(teacher, "teacherMessages", "message-1")));
  await assertFails(getDoc(doc(outsider, "teacherMessages", "message-1")));
  await assertSucceeds(updateDoc(doc(teacher, "teacherNotifications", "notice-1"), { read: true }));
  await assertFails(updateDoc(doc(teacher, "teacherNotifications", "notice-1"), { read: "yes" }));
  await assertSucceeds(setDoc(doc(teacher, "teacherNotifications", "notice-student"), {
    recipientUid: "student", senderUid: "teacher", teacherUid: "teacher",
    title: "Teacher reply", body: "New message", conversationId, read: false, createdAt: stamp
  }));
  await assertSucceeds(updateDoc(doc(student, "teacherNotifications", "notice-student"), { read: true }));
  await assertFails(setDoc(doc(student, "teacherNotifications", "self-notice"), {
    recipientUid: "student", senderUid: "student", teacherUid: "teacher",
    title: "Invalid", body: "Invalid", conversationId, read: false, createdAt: stamp
  }));
}

try {
  await seed();
  await testCoreAssessments();
  await testAcademyIsolationAndExams();
  await testAtomicInvitations();
  await testAcademyMessaging();
  console.log("Firestore rules emulator tests passed.");
} finally {
  await env.cleanup();
}
