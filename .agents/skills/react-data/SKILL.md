---
name: react-data
description: نمط React موحد للـ API services وTanStack Query hooks والنماذج والفلاتر والتخزين المؤقت، دون تكرار أو stale sessions.
---

# Data layer & React

اقرأ docs/ARCHITECTURE.md وdocs/BACKEND_CONTRACT.md. لا تكتب business query في page أو generic table.

## Pattern
- feature/api: async typed functions; تمرير filters من caller واستعمال client. التحقق من error وتحويل data (DTO إلى view model في mapper واضح إذا لزم).
- feature/hooks: query key factory وuseQuery/useMutation، enabled فقط إذا session/profile role متحقق والفترة valid؛ api مسؤول عن DB، hook عن state/invalidation، page عن rendering.
- features/components/pages: UI من hook، دون direct Supabase calls. لا تخزن query data في useState ثم sync effect.
- query key: ['employee-dashboard', actorUserId, role, employeeIdOrOwn, year, month] مثلاً. مفاتيح domain موحدة؛ لا secrets فيها. لا shared cache بين حسابين. invalidate بعد mutation نجاح: القائمة، التفاصيل، summary، السياسات المعنية، HR report scope. لا refetch للكل بلا داع.
- queries retry محدود للـ transient network errors فقط؛ 401/403/validation/no access لا retry loop. mutations بلا automatic retry. لا optimistic updates للحسابات/البيانات المالية أو commit. await actual response.
- pagination/fetch server params؛ stable order وpage resets when filters change؛ cancellation للطلب القديم إن أمكن وعدم إظهار نتائج قديمة. Debounce search فقط إذا يحتاج network؛ لا timers عشوائية.
- client validation: field-specific schema ورسائل عربية، pure helper واحدة متوافقة مع backend؛ لا تتجاوز التحقق على الخادم. React Hook Form/Zod when useful، اتبع نفس النمط بعد اعتماده، لا مكتبات متعددة لنفس الغرض.
- Dates yyyy-mm-dd وyear/month واضحين، parsing صارم؛ fractional numeric check وempty/null distinct. HTML input values تحتاج mapping واضح؛ لا Number('') إلى 0 أو parseInt للكود، لا إعادة rounding amounts.
- state محلية عند الإمكان؛ context للـ auth/theme فقط، route search params للفلاتر المناسبة؛ no persisted query cache.
- composed hooks: useEffect لمزامنة خارجية فقط، dependency صحيحة وcleanup، لا تعطيل lint. React StrictMode قد يكشف duplicate side effects؛ لا mutation عند mount، خصوصاً imports/account provisioning.

## اختبار
اعزل client بمocks مضبوطة تحاكي النجاح/الفشل/null/empty، اختبر invalidation keys وauth switching وfalse enabled. Integration للنماذج مع duplicate click/slow response/partial failure. لا تتوقع بيانات إنتاج في tests.
