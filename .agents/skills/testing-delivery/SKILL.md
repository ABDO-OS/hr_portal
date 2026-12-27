---
name: testing-delivery
description: ضمان الجودة، الاختبارات الفعلية، منع regressions، توثيق كل Phase بتقرير Markdown صادق قبل الانتقال.
---

# Testing & delivery

اقرأ AGENTS.md وdocs/ROADMAP.md وdocs/phase-reports/TEMPLATE.md. لا تبدأ Phase جديدة إلا بطلب.

## Verification gates
- مراجعة diff والـ changed files وdependencies. لا credentials أو PII أو workbooks أو console logs في git، no broad grants.
- شغل scripts الفعلية في package.json: typecheck, lint, test, build. استخدم package manager الموجود. اختبارات جديدة تغطي حالات سلوك لا snapshots شكلية فقط. سجل command/status/key counts بدقة. إذا فشل بسبب بيئة أو network/credentials، اذكر الفشل ولا تضع Passed.
- unit: pure mapping/date/formatters/validators، null/zero/negative؛ component: interaction/accessibility/loading/empty/error؛ integration: mocks للخدمات مع نجاح وفشل وrole وrace؛ E2E: separate approved test accounts/browser.
- Auth tests: unlinked/inactive/role mismatch/no session/direct route، stale cached account، reset/deactivate real only approved. لا إنشاء accounts أو إدخال records بالحياة الفعلية لاختبار غير مسموح.
- UI: screen widths 360/390/768/1280/1440، RTL، keyboard/focus، theme، long names، mobile dialogs/table، حالات البيانات. افحص بصرياً إذا توفر browser؛ إذا غير متاح سجل Not Run (ليس Passed).
- Export/import: synthetic Excel only، normalize codes، invalid dates/file limits، stale token، blocked، double click، no changes، عدم التسريب. لا live commit دون موافقة.
- لا تختزل 391 DB assertions أو 24 Edge mocks القديمة كاختبارات جديدة. اعرض results لهذه المرحلة فقط وما rerun بالفعل. لا تتنبأ بنجاح الإنتاج.
- إذا تعطل شيء أصلح ضمن النطاق ثم أعد الاختبار؛ لا تسكت errors. الاختبارات المفقودة تبقى Not Run/Blocked، وسببها وخطوة إغلاقها.

## Delivery
- تقرير واحد لكل مرحلة docs/phase-reports/PHASE-XX.md يحتوي on completion/partial stop، من TEMPLATE.md. احتفظ بالتقرير وحدّثه في نفس الملف عند إعادة المحاولة مع changelog، لا report كل prompt.
- status Completed فقط إذا كل شروط قبول المرحلة نجحت؛ Partial/Blocked لو بعض شروطها ناقصة. يمكن توثيق live acceptance كـ gate منفصل صراحة إذا كان خارج قبول تلك المرحلة، لا ادعاء اختبار حقيقي. Phase 09 release مشروطة بالقبول الحقيقي.
- حدّث فقط صف الحالة في ROADMAP.md بعد الاختبار. أضف قرار معتمد في docs المناسبة؛ لا تكرر AGENTS.md في التقرير.
- ملخص عربي: نطاق، أهم ما تم، cmds/pass/fail/Not Run، ملفات، blockers/risks، ما يحتاج موافقة، التالي. لا deploy أو git commit/push تلقائياً دون طلب.
