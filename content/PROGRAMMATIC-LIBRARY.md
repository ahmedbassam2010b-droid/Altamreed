# رفع ملفات المكتبة برمجيًا وربطها بـ Firestore

## طريقة العمل
- ارفع ملفات PDF الأصلية داخل مجلد المادة المناسب تحت `content/`.
- يكتشف GitHub Actions ملفات PDF تلقائيًا عند كل Push إلى `main`.
- ينشئ/يحدّث النظام مستندًا في مجموعة Firestore `library` لكل ملف.
- يستخدم معرّفًا ثابتًا مشتقًا من مسار الملف حتى لا تتكرر المستندات مع كل نشر.
- يربط الملف بمعرّف الصف والمادة الفعليين، ويجعله منشورًا.
- عداد لوحة الطالب والمكتبة يقرآن من Firestore فقط؛ لا توجد أرقام ملفات مضافة يدويًا في JavaScript.

## إضافة مادة برمجية جديدة
أضف مجلد المادة إلى `content/` ثم أضف تعريفًا واحدًا لها في `content/programmatic-library.json`:
- `directory`: مسار المجلد.
- `gradeOrder`: ترتيب الصف كما هو مسجل في مجموعة `grades`.
- `subjectPattern`: تعبير يطابق اسم المادة في مجموعة `subjects`.
- `subjectTitle`: اسم وصفي للمادة.

بعد ذلك أي PDF جديد داخل المجلد سيُزامَن تلقائيًا؛ لا تحتاج لإضافة كل ملف إلى كود العداد أو إلى قائمة JavaScript.

## إعداد الأمان لمرة واحدة
في GitHub افتح:
Settings → Secrets and variables → Actions → New repository secret

أنشئ السر باسم:
`FIREBASE_SERVICE_ACCOUNT_JSON`

واجعل قيمته محتوى JSON كاملًا لحساب خدمة مخصص لمشروع Firebase `bawabet-altamreed`، بصلاحية الكتابة إلى Firestore. لا تضع هذا المفتاح داخل المستودع أو ملفات الموقع أو ترسله في المحادثات.

بعد حفظ السر، شغّل Workflow:
Actions → Sync programmatic library files to Firestore → Run workflow

ثم راجع سجل التشغيل للتأكد من نجاح المزامنة. أي رفع ملفات لاحق إلى `content/` سيشغّل المزامنة تلقائيًا.
