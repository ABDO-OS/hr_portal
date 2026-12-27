# بنية الواجهة

## Stack
React + TypeScript (strict) + Vite؛ Tailwind CSS للتوكنات والتصميم؛ shadcn/ui كأساس primitives يتم تخصيصها محلياً؛ Lucide React للأيقونات؛ React Router للتنقل؛ TanStack Query server state؛ Supabase JS للمصادقة والبيانات. React Hook Form + Zod مقترح للنماذج ذات التحقق المعقد؛ استخدمهما فقط عند الحاجة وباتساق. SheetJS أو parser XLSX متوافق، يتم اختياره وتدقيقه في Phase 07. Vitest + Testing Library؛ Playwright أو وسيلة E2E مناسبة وقت Phase 09. تحقق من docs الإصدارات المثبتة قبل إنشاء config؛ لا تعتمد على أحدث package دون تحقق أو تغيّر stack بغير قرار.

## الهيكل المستهدف (أنشئ المجلدات عند الحاجة، لا ملفات فارغة لمجرد التقليد)
```text
src/
  app/
    App.tsx
    providers/
    router/
    layouts/
  assets/
  features/
    auth/
      api/
      hooks/
      components/
      pages/
      types.ts
    employees/
    leave/
    overtime/
    imports/
    dashboards/
  shared/
    ui/                 # primitives مخصصة (button/input/dialog/...)
    components/         # عناصر العرض العامة المركبة (DataTable, PageHeader...)
    hooks/
    lib/                # client, query client, error mapper, date/number utils
    config/             # locale, approved currency, env, navigation config
    types/              # أنواع عامة فقط؛ Database types المولدة
    styles/             # tokens، RTL، theme
  main.tsx
tests/                  # تكامل أو E2E/fixtures صناعية؛ unit tests قرب الملفات
docs/
  phase-reports/
.agents/skills/
AGENTS.md
.env.example
README.md
```

داخل كل feature: api/ calls وmapping، hooks/ لاستعمال TanStack Query، components/ مكوّنات مجال العمل، pages/ للتنسيق والتجميع، validation.ts / types.ts / constants.ts عندما يلزم. لا تنشئ طبقة repository generic أو classes أو event bus أو global store لكل شيء. لا يوجد حزم مستقلة أو monorepo حالياً.

## اتجاه الاعتماد
app → features / shared. features → shared. shared لا يستورد features أو app. لا يعتمد feature على internals لآخر؛ استخرج المشترك العام إلى shared أو اعرض public export محدود عند حاجة حقيقية. لا circular imports ولا barrel عميق غير ضروري.
- UI لا ينادي Supabase. Page تستعمل hook أو action؛ hook يستهلك api؛ api فقط يعرف client/types.
- Supabase client واحد من shared/lib، typed بالـ Database types الحقيقية عند توفرها. لا تسجل credentials أو response raw للـ PII. استعمل config موحد ولا hardcode URLs داخل الصفحات.
- state محلي لعرض المكونات والنماذج، search params لفلاتر تقبل المشاركة، Query للـ server state، Context محدود للمصادقة والثيم. لا Redux افتراضياً.
- query keys منظمة حسب domain + actor identity/scope + params. عزل cache عند تغير الحساب/الدور أو فقد الجلسة. لا persisted query cache لبيانات HR.
- business rules في Postgres؛ client validation للـ UX فقط. API error mapper يحافظ على error code داخلياً ويعرض رسالة عربية آمنة. لا catch صامت.

## تنظيم الكود
PascalCase لأسماء React components، camelCase للدوال والمتغيرات، useX للـ hooks، Types/Props واضحة. استخدم import alias @/ فقط بعد ضبط TS/Vite/tests معاً. export واضح، ملفات صغيرة بحسب المسؤولية لا بحسب عدد السطور، pure utilities قابلة للاختبار. لا تكرر DTO أو enum أو نص رسالة في أكثر من مكان؛ اجعل labels قريبة من domain.
تجنب استخدام index كـ key في قائمة قابلة للتغيير. اجعل الحقول والتحكم في النماذج accessible.

## Build وبيئات العمل
استخدم package manager واحد (npm افتراضياً إن لم يوجد lockfile) وانتبه لنسخة Node الموافقة للمشروع. التزم lockfile. .env.example placeholders فقط:
```dotenv
VITE_SUPABASE_URL=https://ipstyqyyrujxraoswdxi.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=
```
بيانات الاتصال العامة ليست مبرراً لعرض secrets. ملفات .env.local/.env.*.local في gitignore. اختلاف بيئات dev/staging/prod يتم بالإعدادات لا فروع الكود. إن لم يتوفر test project أو بيانات اعتماد معتمدة، اختبر mocks/fixtures صناعية، وسجل live testing blocked. لا تبني واجهة إنتاج تعتمد على mocks. لا تنشر تلقائياً.

## scripts المستهدفة
dev، build، preview، lint، typecheck، test (run)، test:watch؛ لاحقاً test:e2e. عرف الأوامر في package.json بناءً على الإصدارات الفعلية (لا تخترع script أو تدّعي تشغيله إن لم يوجد). التشغيل المعتاد: npm ci عند وجود lockfile، ثم npm run typecheck، npm run lint، npm test، npm run build. لا تعطل إعدادات الاختبار لتنجح شكلياً.
