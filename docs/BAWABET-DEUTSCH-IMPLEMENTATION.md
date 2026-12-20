# Bawabet Deutsch Academy — implementation notes

## Integration
- Uses the existing Firebase app from `js/config.js` and the existing Firebase Authentication session.
- Does not create a second account system.
- Uses dedicated Firestore collections: `deutschLessons`, `deutschProgress`.
- General German and nursing German are separate tracks.
- Learning progress is separate from the nursing platform XP collections.

## Pages
- `/deutsch.html`: academy landing page and published lesson directory.
- `/deutsch-lesson.html?id=<lessonId>`: lesson viewer and progress action.
- `/deutsch-admin.html`: admin-only lesson editor, publication and deletion.

## Content and media
- Lessons are authored in the admin editor. Audio and video fields accept URLs only; only assets owned by Bawabet or explicitly licensed for the intended use should be published.
- No third-party course videos or copyrighted course material are copied.
- No audio is fabricated by the application. A media pipeline and licensed voice model still need to be selected and tested before mass production.
- German language and nursing content must be reviewed before public release; the software does not certify linguistic or clinical correctness.

## Firestore
The accompanying rules additions isolate student progress by UID and restrict lesson writes to active administrators. Deploy the updated rules separately in Firebase Console/CLI and test with student/admin accounts before public launch.

## Current delivery boundary
This is a first integrated software slice, not a complete A1–B2 curriculum or a complete nursing German media library. It provides the reusable platform shell and management flow. Curriculum authoring, audio/video production, security deployment, browser QA and device testing remain release gates.
