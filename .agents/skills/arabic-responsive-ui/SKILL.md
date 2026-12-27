---
name: arabic-responsive-ui
description: واجهات عربية كاملة RTL ومتجاوبة للكمبيوتر والموبايل، مع نصوص واضحة وإتاحة الاستخدام.
---

# UI/UX عربي Responsive

اقرأ docs/DESIGN_SYSTEM.md. كل واجهة باللغة العربية. لا تلصق labels إنجليزية في الواجهة لمجرد أسماء functions. الأرقام والكود والبريد والاسم الأصلي مستثناة من الترجمة.

## خطوات
1. حدد role والهدف والإجراء الأساسي؛ اعرض المطلوب فقط. لا زينة ومحتوى مكرر.
2. استخدم token typography/spacing وlayout/shared components. ضع dir RTL في document والمكونات التي تتطلبه، logical CSS؛ تحقق من mobile drawers/dialogs وdropdown positioning.
3. mobile-first للموظف: summary واضحة، touch targets 44px تقريباً، تنقل سفلي، safe-area، أولوية الرصيد والساعات. HR desktop-first مع action toolbar وفلاتر وجدول؛ mobile drawer وoverflow داخلي أو compact cards، كل الأفعال متاحة.
4. أحجام 360/390/768/1280/1440 وlight/dark. لا fixed width يكسر mobile. لا horizontal scroll خارج regions المحددة.
5. Loading/empty/error/retry/success/forbidden؛ error text عربي مفيد، لا تكتفي بأيقونة. يجب ألا تظهر صفحة محمية أو بيانات cached لدور آخر أثناء auth.
6. Dates Gregorian وlocale ar-EG وtimezone Africa/Cairo لتحديد تاريخ اليوم؛ إرسال ISO date-only كسلسلة، لا toISOString من local midnight. عزل النص LTR للبريد والكود. formatter واحد لأيام وساعات وأموال؛ اعرض unknown مختلف عن 0 ولا تخترع currency.
7. labels وARIA عربية، keyboard navigation، focus visible، focus trap وrestore، alt text عند وجود صور ذات معنى، contrast وreduced-motion. لا تستخدم hover-only action.
8. اختبر نص عربي طويل وأسماء مختلطة وnegative/zero/null وعروض الشاشات. لا تدّعِ اختبار جهاز أو browser إن لم يُفحص.

## رسائل
"جارٍ تحميل البيانات…" / "لا توجد سجلات في هذه الفترة" / "تعذر التحميل، حاول مرة أخرى" / "غير مصرح لك بالوصول" / "تم حفظ التغييرات" (بعد النجاح فقط). field errors قريبة من الحقول. لا تكرر نصاً ثابتاً في عدة صفحات؛ shared labels للرسائل العامة، domain labels داخل feature.
