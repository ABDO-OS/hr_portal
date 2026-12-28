# خطة مراحل الـ Frontend

الحالة الأولية: **Not Started** لجميع المراحل؛ هذه وثائق تأسيس لا تنفيذ. بعد إغلاق كل مرحلة حدّث الحالة إلى Completed عند تحقق شروط القبول، أو Partial / Blocked مع سبب. لا تنتقل تلقائياً. كل مرحلة تنتج docs/phase-reports/PHASE-XX.md بعد عملها.

| Phase | المهام | الاعتمادية | الحالة |
|---|---|---|---|
| 01 | FE-01–04 | قاعدة المستودع | Completed |
| 02 | FE-05–07 | 01 | Completed |
| 03 | FE-08–10 | 02 | Completed |
| 04 | FE-11–14 | 02,03 | Completed |
| 05 | FE-15–18 | 04 | Completed |
| 06 | FE-19–22 | 04,05 | Completed |
| 07 | FE-23–25 | 05,06 | Completed — المسار المطبّع |
| 08 | FE-26–28 | 03–07 | Not Started |
| 09 | FE-29–32 | 01–08 | Not Started |

## Phase 01 — Foundation & Design System
- FE-01: افحص الموجود أو أسّس React/TS/Vite مع lockfile وstrict وalias وscripts وenv example وgitignore. لا تستبدل مستودع قائم.
- FE-02: طبّق Arabic RTL، typography، semantic tokens، light/dark، formatters والرسائل المشتركة.
- FE-03: primitives وshared components الضرورية أولاً (button/input/select/form/dialog/feedback/PageHeader/DataTable skeleton contract)، اختبارات reuse/accessibility، لا تبنِ كل مكوّن محتمل.
- FE-04: Router + layouts + sidebar/bottom navigation responsive؛ routes placeholders غير حساسة بوضوح، دون fake authentication أو صفحات business كاملة.
قبول: build/typecheck/lint/test، RTL، responsive 360→1440، theme، مكونات مشتركة؛ لا اتصالات أو تغييرات backend. أي demo يظل منفصلاً عن production routes.

## Phase 02 — Auth & Role Guard
- FE-05: typed Supabase client/config ومصادر types الحقيقية، query provider، login identifiers وlogin UI.
- FE-06: session/profile guard، routing عن الدور الحقيقي، logout/cache clearing، fail closed وrevalidation.
- FE-07: اختبارات unauthenticated، role mismatch، inactive/missing profile، transient errors، session/account switching. Auth live فقط بحسابات معتمدة.
قبول: mock/integration تثبت الحدود؛ لا تعامل اختبار mock على أنه حساب حقيقي. لا signup وservice role؛ actual login blocked حتى اعتماد الحسابات.

## Phase 03 — Employee Portal
- FE-08: dashboard summary بالسنة والشهر؛ cards واضحة وحالات NULL/0/negative/unrated.
- FE-09: الإجازات — balance وusage/history من views، دقة الفترات.
- FE-10: الإضافي — month/year/detail + بيانات الموظف read-only؛ responsive mobile nav.
قبول: employee-only data، عدم إعادة الحساب، كل الحالات وحماية المسارات، لا كتابة أو طلب إجازة.

## Phase 04 — HR Employees
- FE-11: قائمة الموظفين وفلاتر/بحث وترقيم pagination وترتيب ثابت وempty/loading/error.
- FE-12: إنشاء master وتعديل الاسم/المسمى فقط؛ كود محفوظ كنص.
- FE-13: detail + summaries + حساب الموظف (create/reset/set_active) عبر Edge؛ confirmation وحالة partial failure.
- FE-14: اختبارات تدفقات CRUD المسموحة وعزل الأدوار، cache invalidation وresponsive.
قبول: لا hard delete أو direct profile/rate/active writes؛ حسابات حقيقية مؤجلة حتى الموافقة.

## Phase 05 — Leave
- FE-15: سياسات الإجازات (إضافة/تعديل/تعطيل).
- FE-16: تعيين سياسة فردي/جماعي per year، carry وsettle.
- FE-17: تسجيل يدوي، تعديل/إلغاء manual group، validations وتأكيدات.
- FE-18: تفاصيل الرصيد واختبارات snapshots، negatives، overlap، missing entitlement، year precision.
قبول: RPCs فقط، لا تكرار الحسابات ولا تعديل imported rows عبر manual.

## Phase 06 — Overtime
- FE-19: سياسة السعر وإدارة النشاط.
- FE-20: التعيين group/single/clear، عرض current vs historical.
- FE-21: التسجيل والتعديل والإلغاء يدوياً؛ confirmations وatomic errors؛ قيود الساعات.
- FE-22: السجلات الشهرية والسنوية واختبارات rate snapshots وnull cost/cancelled.
قبول: عدم إعادة تسعير الماضي، لا meal allowance أو friday أو payroll.

## Phase 07 — Excel
- FE-23: اختيار ملف محلي وفحص النوع والحجم وتطبيع الكود والتاريخ والدقة. يُستخدم مسار XLSX المطبّع لحين توفر مرجع Phase5 للتحقق من القوالب الأصلية. [تقرير المرحلة](phase-reports/PHASE-07.md)
- FE-24: reconciliation ومراجعة conflicts ثم preview/confirm/commit لنفس payload/token؛ منع double commit وسحب token عند التغيير.
- FE-25: history وcorrection بالإلغاء المحدد؛ handling stale/no_changes/blocked، اختبارات الخصوصية والحدود.
قبول: لا upload طرف ثالث أو import حقيقي دون مراجعة وموافقة؛ fixture regression.

## Phase 08 — HR Dashboard & Reports
- FE-26: لوحة HR من hr_dashboard_summary، alerts missing/overdrawn/unrated، اختيار period/include inactive.
- FE-27: تقارير list/detail من views وemployee summary، فلاتر وصفحات، فصل known/complete، لا تضارب totals.
- FE-28: حالات عربية وتدفقات drill-down وregression؛ استخدم charts بسيطة فقط إذا توضح بيانات فعلية، لا بيانات مصطنعة.
قبول: القيم من RPC، years calendar، report states صحيحة، أداء paginated.

## Phase 09 — Quality & Release
- FE-29: accessibility/RTL/layout/responsive لكل المسارات، light/dark.
- FE-30: E2E journey محاكاة ثم live بحسابات HR وموظفين معتمدين؛ عزل بيانات وlifecycle، import synthetic approved. لا تخزن بيانات شخصية في screenshots.
- FE-31: performance/pagination/lazy route chunks حسب القياس، dependency check، secret scan، error/retry وproduction config، build.
- FE-32: تقرير قبول وdeployment runbook وrollback/backup checkpoints؛ النشر فقط بإذن المستخدم. أي gate غير محقق يظهر Blocked/Partial.
قبول الإنتاج: actual Auth approved + اختبار العزل الحقيقي، سياسات HR معتمدة، بيانات حقيقية مراجعة قبل الاستيراد، backup/restore وhosting configuration. لا يجوز تحويل المراحل mock إلى production-ready تلقائياً.
