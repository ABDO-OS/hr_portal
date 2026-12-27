# عقد الباك إند — مرجع ملزم للـ Frontend

المصدر: Employee_Portal_Backend_API_Guide.md وBE-19_BE-21_Implementation_Report.md المحفوظان بتاريخ 21 ديسمبر 2026.
Project: employee-portal | Organization: abduosama | Ref: ipstyqyyrujxraoswdxi
URL: https://ipstyqyyrujxraoswdxi.supabase.co
Dashboard: https://supabase.com/dashboard/project/ipstyqyyrujxraoswdxi

هذا snapshot من توثيق الباك إند؛ لم نفحص الحالة الحية في مهمة إنشاء هذه الوثائق. عند تنفيذ integration تحقق من الـ schema/types والعقود الفعلية باستخدام صلاحيات قراءة مناسبة، لا تغيّر backend لتناسب UI. لا تحتاج إلى backend وسيط أو server secret.

## Auth
- Supabase Auth email/password، registration وanonymous وmanual linking معطلة وفق تقرير Phase 6.
- HR: email الحقيقي. الموظف: كود نصي exact case/leading zeros؛ trim فقط؛ SHA-256 UTF-8 إلى hex lowercase بطول 64 ثم @employee-portal.invalid.
```ts
// مثال واجهة login identifier مطابق للـ Edge Function الحالي
async function employeeLoginEmail(code: string) {
  const bytes = new TextEncoder().encode(code.trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), b =>
    b.toString(16).padStart(2, '0')).join('');
  return hex + '@employee-portal.invalid';
}
```
- استعمل signInWithPassword، ثم getUser وprofiles (user_id, role, employee_id, is_active) بـ .eq('user_id', user.id).maybeSingle(). تحقق من role الحقيقي، active، employee_id للموظف؛ لا تعرض UI محمية حتى تنتهي. missing/inactive/unauthorized يرفض الوصول، بينما الخطأ الشبكي المؤقت يظهر retry ولا يُعامل كدور مُصرّح.
- لا role من localStorage أو user_metadata أو نوع login أو route. لا حلول bypass. logout وsession invalidation يلزم تنظيف cache/state وحماية in-flight responses.
- أول HR مُؤجل، وليس هناك حساب حقيقي للاختبار وفق آخر تقرير. لا إنشاء حساب أو إدخال كلمة مرور SQL نيابة عن المستخدم.
- لا signup ولا password reset بالبريد الاصطناعي للموظف. HR يعيد كلمة مرور الموظف عبر Edge. لا تظهر البريد الاصطناعي.

## Tables وقراءة البيانات
| Table | المعنى |
|---|---|
| employees | id UUID، employee_code text unique، full_name، job_title، is_active، overtime_policy_id nullable |
| profiles | user_id مرتبط بـ auth.users، role، employee_id nullable unique، is_active، session_not_before |
| leave_policies | سياسة اسمها ورصيد annual_days، حالة النشاط |
| employee_leave_years | snapshot موظف/سنة، policy/entitled days، carried_forward_days signed، settled_days |
| leave_entries | نوع/سنة/فترة ودقة وتاريخ عند توفره، أيام ومصدر واستيراد وإلغاء وmanual_group_id |
| overtime_policies | hourly_rate، اسم وحالة |
| overtime_entries | employee/date/hours، policy والـ applied_hourly_rate التاريخي، source/import/is_cancelled |
| import_history | النوع والملف ومستخدم الاستيراد والوقت والعدد والحالة |
| meal_allowance_settings | محجوز، لا UI أو حساب الآن |

كل 9 tables محمية RLS. HR يرى كل history ضمن الصلاحيات؛ الموظف يرى نفسه والـ uncancelled الخاصة به والسياسات المرتبطة. الأنواع والأعمدة في هذه الخريطة مختصرة، وللاستعلامات الدقيقة راجع types الفعلية؛ لا تفترض أن كل عمود قابل للكتابة.

HR master: insert employees بـ employee_code, full_name, job_title؛ update الاسم والمسمى فقط. لا direct update code أو active أو role/link/rate policy؛ لا hard delete.
حسابات الموظف منفصلة: invoke('employee-account-admin', {body: ...}) بجلسة HR.
| action | الحقول |
|---|---|
| create | action, employee_id, password |
| reset_password | action, employee_id, password |
| set_active | action, employee_id, is_active boolean |

كلمة المرور >=12 حرفاً و<=72 UTF-8 bytes. لا تخزن/تسجل كلمة المرور. لا تمنح HR role. لا retry تلقائي للميوتيشن؛ لو Edge فشل جزئياً (مثلاً 502) أعد قراءة الحالة ثم اعرض إصلاح/إعادة محاولة بعد مراجعة، لا تفترض عدم وقوع أي تغيير.

## Dashboard (read only)
employee_dashboard_summary RPC: {p_year: integer, p_month: YYYY-MM-01, p_employee_id?: UUID | null}. الشهر داخل نفس السنة (1900–9999). موظف: صف واحد لنفسه؛ HR: الصف المحدد أو قائمة جميع الموظفين عند عدم التحديد، بما في ذلك غير النشط. selected HR id غير موجود: صفر صف. paginate مع ترتيب ثابت عند قراءة جميع الموظفين؛ لا تعتمد على row limit الافتراضي. لا تستخدم [0] في شاشة HR list.
الحقول:
- employee_id, employee_code, full_name, job_title, is_active, has_employee_profile, employee_profile_is_active (nullable), reporting_year, reporting_month.
- has_leave_entitlement, leave_policy_id, entitled_days, carried_forward_days, settled_days, available_days, annual_used_days, casual_used_days, deductible_used_days, non_deductible_days, remaining_days, is_overdrawn.
- overtime_policy_id, current_hourly_rate, has_active_overtime_policy.
- month_overtime_entry_count, month_overtime_hours, month_unrated_hours, month_known_overtime_amount, month_total_overtime_amount, month_has_unrated_hours.
- year_overtime_entry_count, year_overtime_hours, year_unrated_hours, year_known_overtime_amount, year_total_overtime_amount, year_has_unrated_hours.

hr_dashboard_summary RPC: {p_year, p_month, p_include_inactive?: boolean=false}. JSON:
- reporting_year, reporting_month, include_inactive.
- employees: total_count, active_count, inactive_count, scope_count, missing_profile_count, inactive_profile_count.
- leave: entitlement_count, missing_entitlement_count, overdrawn_count, known_remaining_days, complete_remaining_days.
- overtime: missing_active_policy_count؛ month: employee_count, unrated_employee_count, entry_count, hours, unrated_hours, known_amount, total_amount, has_unrated_hours؛ year: entry_count, hours, unrated_hours, known_amount, total_amount, has_unrated_hours.
Totals active-only افتراضياً (الأعداد العامة تشمل غير النشط دائماً)، واختيار include_inactive يضم التاريخ غير النشط في الإجماليات. السنة calendar كاملة وليست YTD. 22023 لخطأ الفترة.

| View للقراءة فقط | مفاتيح الاستعلام والمعنى |
|---|---|
| leave_balance_summary | employee_id, year؛ entitlement/carry/settled/annual/casual/other/remaining/is_overdrawn |
| leave_usage_by_period | employee_id, leave_year, reporting_period, period_kind (month/year), leave_type, leave_days, entry_count |
| overtime_entry_amounts | employee_id, work_date، hours, applied_hourly_rate, overtime_amount, has_unrated_hours, source |
| overtime_monthly_summary | employee_id, reporting_month, reporting_year، entry_count, total_hours, unrated_hours, unrated_entry_count, known_overtime_amount, total_overtime_amount, has_unrated_hours |
| overtime_yearly_summary | employee_id, reporting_year؛ نفس حقول الإجماليات السنوية |

لا تكرر الحسابات ولا تحول NULL إلى صفر:
- No entitlement = has_leave_entitlement=false وremaining_days=null؛ لا تعرض صفر.
- is_overdrawn/negative remaining يبقى بالسالب.
- no overtime entries = 0 genuine hours/amount في RPC.
- positive unrated hours = total_amount (أو month/year_total_overtime_amount) NULL؛ أظهر known subtotal + unrated hours والتحذير.
- zero rate قيمة صحيحة؛ الحالي ليس snapshot قديم. لا تعرض المال كمدفوع.
- canceled لا تدخل في reports. HR يرى raw history؛ الموظف لا يرى cancelled. لا تلفيق تواريخ دقيقة من year-only.

## HR business RPCs — leave
| RPC | Named args | Result |
|---|---|---|
| leave_policy_save | p_policy_id (null create), p_name, p_annual_days, p_is_active (default true) | policy row |
| leave_assign_policy | p_employee_ids UUID[], p_year, p_policy_id | year rows |
| leave_update_year | p_employee_id, p_year, p_carried_forward_days, p_settled_days, p_new_policy_id optional | year row |
| leave_create_records | p_employee_ids UUID[], p_leave_type, p_start_date, p_end_date, p_leave_days, p_notes optional | segments |
| leave_edit_record | p_entry_id, p_leave_type, p_start_date, p_end_date, p_leave_days, p_notes optional | replacement segments |
| leave_cancel_record | p_entry_id | عدد segments الملغاة |

Types: annual (اعتيادية)، casual (عارضة)، sick (مرضية)، work_injury (إصابة عمل)، authorized_absence (غياب بإذن)، unauthorized_absence (غياب دون إذن)، marriage (زواج)، bereavement (وفاة).
قواعد الباك إند: available = entitlement + carry؛ remaining = available - annual - casual - settled. الأخرى تُتبع ولا تخصم وفق القواعد الحالية. Snapshot سنوي؛ لا تغيير للأثر التاريخي تلقائياً. Bulk حتى 500 active؛ days موجبة حتى دقتين عشريتين، ضمن طول المدة حتى 366 يوم. Full calendar cross-month ينقسم، partial cross-month يُدخل لكل شهر، كل سنة لها entitlement؛ overlap/conflict مرفوض. تعديل وإلغاء manual group كوحدة؛ imported correction باستخدام RPC الاستيراد.
ملاحظة: مثال الصيغة للفهم فقط، الـ UI لا تعيد الحساب.

## HR business RPCs — overtime
| RPC | Named args | Result |
|---|---|---|
| overtime_policy_save | p_policy_id (null create), p_name, p_hourly_rate, p_is_active default true | policy row |
| overtime_assign_policy | p_employee_ids UUID[], p_policy_id (null clears) | employee rows |
| overtime_create_records | p_employee_ids UUID[], p_work_date, p_hours, p_notes optional | daily rows |
| overtime_edit_record | p_entry_id, p_work_date, p_hours, p_notes optional | replacement row |
| overtime_cancel_record | p_entry_id | عدد الملغى |

Manual hours >0 <=24 حتى دقتين؛ active policy مطلوبة؛ active row واحدة لكل موظف/تاريخ. المبلغ على الخادم ROUND(hours × applied_hourly_rate,2)، مجموع المبالغ اليومية. تعديل يحفظ rate القديم؛ cancel ثم entry جديد إذا كان HR يريد عمداً سعراً جديداً. لا تعدّل snapshot ولا تلغي record لإخفاء الخطأ. Unknown rate import يبقى NULL. لا بدل وجبة أو تحويل راتب أو دفع.

## HR Excel
| RPC | Named args | Result |
|---|---|---|
| excel_reconcile_employees | p_leave_rows, p_overtime_rows JSON arrays | reconciliation JSON |
| excel_import | p_import_type, p_file_name, p_rows, p_year optional, p_month optional, p_default_policy_id optional, p_preview_token optional | preview/commit JSON |
| excel_cancel_record | p_import_type (leave/overtime), p_entry_id | عدد |

Normalized examples (synthetic only):
```json
{"employee_code":"00123","full_name":"موظف تجريبي","job_title":"فني"}
```
```json
{"employee_code":"00123","entitled_days":28,"carried_forward_days":3.5,"settled_days":1,"usage":[{"leave_type":"annual","month":1,"leave_days":2.5},{"leave_type":"sick","month":null,"leave_days":10}]}
```
```json
{"employee_code":"00123","work_date":"2026-11-01","hours":2.5,"applied_hourly_rate":null}
```
p_import_type=employees/leave/overtime. new leave snapshot يلزم policy_id لكل صف أو p_default_policy_id. month أول الشهر، year محدد. Reconcile exact codes; مراجعة duplicate/name conflicts/unmatched؛ import preview أولاً بدون token، render تفاصيل counts/rows، تأكيد HR الصريح ثم نفس payload+preview_token فقط عند preview وzero blocked. أي تعديل للفترة/الملف/الصفوف يبطل token ويُلزم معاينة جديدة. statuses: preview, blocked, stale_preview, committed, no_changes؛ لا تعرض success لـ blocked/stale. بعض counts هي records وليس rows. إعادة مطابق تتخطى، لا overwrite. 1–10,000 normalized rows، 8 MB JSON أقصى، reconciliation <=5000 لكل مصدر. use excel_cancel_record قبل تصحيح import active، ثم preview جديد. لا تعديل manual عبر import. لا binary endpoint؛ parser Phase5_Excel_Normalizer.py مرجع محلي، يجب مراجعة خرائطه واختبارها دون تسريب بيانات عند تنفيذ Phase07. لا ملفات حقيقية في repo.
الملف السنوي اسمه 2026 وsheet 2025؛ غير معتمد. 76 تطابق كود باختلاف اسم، 1 تكرار، 44 إجازة فقط، 60 إضافي فقط، الأسعار التاريخية مجهولة. يجب مراجعة HR، لا import فعلي نيابة عنه. 

## Errors والاختبارات
401/403/42501 منع الوصول؛ 22023 إدخال غير صحيح؛ conflict وstale يحتاجان إعادة تحميل/معاينة؛ استخدم codes المعروفة من response الفعلية، لا تعرض raw SQL أو بيانات. لا auth admin direct calls من الواجهة. لا direct DML (باستثناء employee master المقيد) على balances/policies/entries/profiles. لا reapply migrations.
آخر evidence بتاريخ 21 ديسمبر: 9 جداول RLS، 11 policy، 5 views، 16 business RPC، Edge v2؛ 391 DB assertions و24 mock Edge passed. هذه ليست اختبارات Frontend أو live login؛ لا تُنسب للمرحلة الجديدة. الإنتاج مشروط بأول HR معتمد وثنائي موظفين لاختبار العزل والحسابات، وسياسات فعلية وimport مراجع ونسخ احتياطية. لا ادعاء تحقق حالي من الحالة الحية.
