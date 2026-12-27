---
name: supabase-integration
description: ربط الواجهة بباك إند employee-portal القائم؛ المصادقة، RLS، الصلاحيات، RPCs، Edge Functions والخصوصية.
---

# Supabase integration

المرجع المحدد docs/BACKEND_CONTRACT.md. راجع schema/types المنشورة قبل الاستعلام. لا تنشئ مشروع آخر، لا تكرر migrations على المشروع، لا تغيّر RLS أو RPC أو grants أو Auth config أو Edge deployment لحل مشكلة في frontend. ارفع التعارض كـ blocker.

- استخدم publishable key فقط في VITE_؛ القيم الحساسة لا تدخل bundle. typed singleton client، لا service-role ولا database URL/password ولا admin Auth API بالمتصفح.
- استخدام getUser/protected profiles لتحديد الدور والنشاط. loading حتى انتهاء التحقق، deny عند missing/inactive/unknown role، transient error state آمنة دون اعتبار الحساب فعالاً. ملكية backend حاسمة حتى لو route guard مخترق؛ لا تكتفِ بإخفاء زر.
- Preserve employee_code كـ text وtrim فقط حسب الـ SHA-256 login contract. HR email/password. لا signUp أو synthetic email recovery. راجع قواعد كلمة المرور وreset/activation عبر Edge.
- تعامل مع auth events وتعاقب الطلبات: unsubscribe on unmount، منع stale result/flash لبيانات حساب سابق، revalidate عند restore وفقد/تبدل الجلسة، لا تكرر network cycle بلا سبب. clear/cancel cache عند role/session changes قبل عرض UI، لا logging أو persistence لبيانات خاصة ولا offline data.
- Read عبر views/RPC حسب العقد وselect fields محددة. Filters/page limits/stable order. لا fetch-all لقائمة كبيرة أو query لكل موظف (N+1). لا direct DML عدا employee master fields المسموحة. HR يكتب via named RPCs؛ account lifecycle via Edge.
- server calculations only. لا تحوّل unknown إلى 0؛ precision/date-only حسب العقد. لا تطبق assumed holidays أو currency/payroll.
- استدعاء RPC مع args الصحيحة; handle error وdata بشكل منفصل. لا success قبل النتيجة؛ Edge 502 قد يحدث بعد partial action. refresh state وreview قبل تكرار mutation.
- 401/403/42501 denial، 22023 input error؛ sanitize errors؛ لا raw SQL/JWT/PII في رسائل أو console. لا إعادة محاولة الكتابة تلقائياً، ولا retry تحت credentials أعلى.
- Excel local parse/normalization، لا upload غير معتمد؛ preview rollback ثم تأكيد same payload+token، invalidate token عند التغيير. blocked/stale ليس نجاح؛ no_changes مختلف عن committed. test synthetic.
- Test account access real يحتاج موافقة صريحة وحسابات محددة. لا generate test users في production تلقائياً؛ mocks وfixtures معلمة للاختبار فقط، وصفها بصدق.
