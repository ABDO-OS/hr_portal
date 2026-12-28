import { Link, useSearchParams } from "react-router";
import { useHRActor } from "@/features/employees/hooks/useHREmployeeQueries";
import { ImportHistory } from "@/features/imports/components/ImportHistory";
import { ImportWorkflow } from "@/features/imports/components/ImportWorkflow";
import { isImportType } from "@/features/imports/types";
import { PageHeader } from "@/shared/components/display/PageHeader";

export default function HRImportsPage() {
  const actor = useHRActor();
  const [params] = useSearchParams();
  const history = params.get("section") === "history";
  const requestedType = params.get("type");
  const type = isImportType(requestedType) ? requestedType : "employees";

  return (
    <>
      <PageHeader title="استيراد الملفات" />
      <nav className="flex flex-wrap gap-2" aria-label="أقسام الاستيراد">
        <Link to="/hr/imports" className="ui-button" data-variant={history ? "secondary" : "primary"}
          aria-current={history ? undefined : "page"}>استيراد ملف</Link>
        <Link to="/hr/imports?section=history" className="ui-button" data-variant={history ? "primary" : "secondary"}
          aria-current={history ? "page" : undefined}>سجل الاستيراد</Link>
      </nav>
      {actor && (history ? <ImportHistory key={actor} actor={actor} />
        : <ImportWorkflow key={actor + ":" + type} actor={actor} initialType={type} />)}
    </>
  );
}
