---
name: engineering
description: قواعد هندسة البرمجيات الإلزامية لكل مرحلة في بوابة الموظفين؛ فحص المستودع، النظافة، فصل المسؤوليات، وإدارة التغيير.
---

# هندسة البرمجيات

اقرأ AGENTS.md و docs/ARCHITECTURE.md و docs/ROADMAP.md. إذا كانت مهمة واجهة اقرأ shared-ui وarabic-responsive-ui؛ وإذا كانت API اقرأ supabase-integration وreact-data. لا تتوسع خارج المرحلة.

## قبل أي تعديل
- اعرض الملفات الحالية وgit status وpackage.json وlockfile؛ اقرأ الـ implementation الحالي قبل استبداله. استخدم البحث عن اسم المكوّن والوظيفة والـ enum لتجنب التكرار.
- حدد الشروط المتوقفة على المرحلة السابقة. لا implement placeholders كأنها production، لا تخفِ blocker. تحقق من الإصدارات باستخدام الوثائق الرسمية عند الحاجة.
- خطة صغيرة: feature/كل FE ID/الملفات المتوقع تغييرها/معايير التحقق. لا refactor واسع ليس له علاقة.
- لا تغير backend، account، permissions، secrets، deployment دون إذن.

## Clean code
- TypeScript strict، DTOs مطابقين للـ API، typed props وhooks. لا any، ts-ignore، eslint-disable عام، casts غير مبررة، empty catch.
- أسماء وصفية قصيرة باللغة الإنجليزية. functions بمسؤولية واحدة. Pure logic خارج render عندما يساعد على الاختبار. لا branching معقد داخل JSX.
- التكرار: ابحث → استخدم → وسّع API للمكوّن بتوافق خلفي → استخرج فقط إذا كان reuse حقيقياً. لا تصنع نسخة لكل صفحة أو abstractions عامة فوق كل خدمة.
- direct composition > prop config ضخم. لا prop drilling عميق أو context شامل إذا أمكن state قريب؛ use memo فقط عند حاجة مثبتة.
- انقل domain-specific logic إلى feature، primitives إلى shared. لا circular imports أو dependencies عكسية. لا duplicate package للتواريخ/الأيقونات/النماذج.
- اختبر boundary values والأخطاء والتغيرات؛ لا disable checks أو استبدال tests بmock فارغ. تعامل مع network وrace conditions.
- لا تترك console.log debug أو TODO خفي؛ TODO مبرر مع مكان متابعة في التقرير.
- اجعل التغييرات قابلة للمراجعة؛ لا format المستودع كله بلا طلب، لا تغيّر public contract بلا موافقة.

## مراجعة الخروج
- diff شامل، no dead code/imports، accessibility، no auth/data leak، no duplicate components.
- راجع testing-delivery؛ نفّذ الفحوص وسجل الحقيقة. توقف عند حدود المرحلة.
