import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const projectId = process.env.FIREBASE_PROJECT_ID || "bawabet-altamreed";
const rawCredentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (!rawCredentials) throw new Error("Missing FIREBASE_SERVICE_ACCOUNT_JSON GitHub Actions secret.");

let serviceAccount;
try {
  serviceAccount = JSON.parse(rawCredentials);
} catch {
  throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid service-account JSON.");
}
initializeApp({ credential: cert(serviceAccount), projectId });
const db = getFirestore();
const manifest = JSON.parse(await readFile("content/programmatic-library.json", "utf8"));

async function walk(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await walk(absolute));
    else if (/\.pdf$/i.test(entry.name)) found.push(absolute);
  }
  return found.sort((a, b) => a.localeCompare(b));
}

const gradesSnap = await db.collection("grades").get();
const grades = gradesSnap.docs.map(document => ({ id: document.id, ...document.data() }));
let synced = 0;

for (const source of manifest.sources) {
  const grade = grades.find(item => Number(item.order) === Number(source.gradeOrder) && item.active !== false);
  if (!grade) throw new Error(\`No active grade with order \${source.gradeOrder} was found.\`);

  const subjectPattern = new RegExp(source.subjectPattern, "i");
  const subjectSnap = await db.collection("subjects").where("gradeId", "==", grade.id).get();
  const subjects = subjectSnap.docs.map(document => ({ id: document.id, ...document.data() }));
  const subject = subjects.find(item => subjectPattern.test(item.title || ""));
  if (!subject) {
    throw new Error(\`Subject "\${source.subjectTitle}" was not found in grade "\${grade.name}". Create it in the admin panel first.\`);
  }

  for (const file of await walk(source.directory)) {
    const relativePath = file.split(path.sep).join("/");
    const fileStat = await stat(file);
    const documentId = "programmatic-" + createHash("sha256").update(relativePath).digest("hex").slice(0, 32);
    const fileName = path.basename(file);
    const title = path.basename(file, path.extname(file)).replace(/_/g, " ").trim();
    const encodedPath = relativePath.split("/").map(encodeURIComponent).join("/");
    const url = manifest.siteBaseUrl.replace(/\/$/, "") + "/" + encodedPath;
    const ref = db.collection("library").doc(documentId);
    const existing = await ref.get();

    await ref.set({
      gradeId: grade.id,
      subjectId: subject.id,
      subjectTitle: subject.title,
      chapterId: "",
      chapterTitle: title,
      title,
      description: "",
      type: "PDF",
      url,
      storagePath: "",
      fileName,
      fileSize: fileStat.size,
      published: true,
      sourceType: "github",
      sourcePath: relativePath,
      updatedAt: FieldValue.serverTimestamp(),
      ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() })
    }, { merge: true });

    synced++;
    console.log(\`Synced \${relativePath} -> grade \${grade.name} / \${subject.title}\`);
  }
}

console.log(\`Successfully synced \${synced} programmatic PDF files into Firestore.\`);
