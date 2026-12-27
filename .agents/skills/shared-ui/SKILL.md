---
name: shared-ui
description: إنشاء واستخدام Custom Shared Components موحدة ومتاحة وقابلة للتوسعة دون تكرار في صفحات HR والموظف.
---

# Custom Shared Components

الهدف ليس إنشاء component library ضخمة؛ بل منع تكرار UI والـ interaction patterns. راجع docs/DESIGN_SYSTEM.md وdocs/ARCHITECTURE.md.

## قواعد الإنشاء
1. افحص shared/ui وshared/components ومكونات feature أولاً.
2. استخدم primitive shadcn الموجود بعد تخصيص theme/RTL؛ لا تستورد نسخاً مختلفة من Button/Dialog لكل شاشة.
3. اجمع سلوكاً عاماً مكرراً في component صغير مع props typed؛ لا تمرر كائن config ضخم أو callbacks خاصة بكل domain.
4. Domain-specific components تبقى داخل feature إلى أن يتكرر استخدامها فعلاً؛ shared لا يعرف leave أو overtime أو Supabase أو roles.
5. لا CSS مكرر أو hex في صفحات الأعمال، استخدم tokens/variants؛ لا نسختين light/dark أو mobile/desktop لنفس الـ logic.

## Catalog مستهدف (ابنه عند احتياج المرحلة، APIs التالية إرشادية)
| الطبقة | المكونات / المسؤولية |
|---|---|
| shared/ui | Button (variant/size/isLoading/disabled)، Input، PasswordInput، Textarea، Label، Select، Checkbox، RadioGroup، Switch، Badge، Dialog، AlertDialog، Sheet، Popover، Tooltip، Skeleton، Tabs |
| shared/components/forms | FormField (label/error/description/id)، SearchInput، DateField، MonthYearFilter، NumberField، EmployeeMultiSelect يبقى feature employee إذا احتاج data |
| shared/components/display | PageHeader(title,actions,description إن لزم)، StatCard، StatusBadge، DataTable<T>، Pagination، EmptyState، ErrorState، LoadingState، AccessDenied |
| shared/components/actions | ConfirmDialog (title, description, confirmLabel, variant, pending, onConfirm)، Toast feedback adapter، ActionMenu |
| app/layouts | AuthLayout، EmployeeLayout، HRLayout، shared NavItem/Navigation، Sidebar وMobileBottomNav حسب الدور |

- Form primitives controlled/uncontrolled حسب عقد المكتبة؛ أي wrapper يدعم ref/aria-* وnative props عند الحاجة، labels مرتبطة بالمعرف؛ لا clickable div بدل button.
- DataTable لا يعرف endpoint؛ يتلقى columns typed، rows، row key stable، pagination metadata/callback، sorting/filter state من caller، row actions، loading/error/empty. لا fetch بداخله. دعم internal horizontal overflow على mobile، يمكن استخدام card presentation مع نفس البيانات والـ action callbacks.
- Select/search: shared primitive موحد، اختيار فردي أو متعدد حسب الحاجة الفعلية، searchable عندما القائمة طويلة، keyboard + RTL + empty state، loading/async search في feature/hook لا primitive. لا native select متكررة بستايلات خاصة إلا لسبب accessibility محدد.
- Dialog: focus trap/return، escape عندما آمن، destructive confirmation يوضح الأثر؛ pending يمنع duplicate submission. لا إغلاق قبل نتيجة خطأ مُعلن؛ لا dialog لكل حركة صغيرة.
- StatCard تعرض label/value/unit/state دون حساب القيمة؛ badges النص دائماً واضح. لا hardcoded amounts أو design-only fake data في production.
- Feedback: inline error للحقول، banner/card للـ failure والوصول، toast للمعلومة العابرة؛ success فقط بعد نتيجة حقيقية. لا raw provider error.
- Icon: Lucide فقط، size/variant متسق، مع aria-label على icon-only button.
- لا تعتمد على color وحده ولا tooltip لتسمية زر.

## اختبار المكوّن
- rendering وvariants، keyboard/focus، RTL، loading/disabled، error/empty، long labels؛ responsive حيث ينطبق.
- اذكر المكونات الجديدة والمُعاد استخدامها في تقرير المرحلة ولا تنسخ snapshot لمعلومات خاصة.
