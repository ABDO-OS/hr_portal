import { useId, type ReactNode } from "react";
import { Label } from "@/shared/ui/Label";

type FieldControlProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
};

type FormFieldProps = {
  id?: string;
  label: ReactNode;
  description?: string;
  error?: string;
  children: (props: FieldControlProps) => ReactNode;
};

export function FormField({ id, label, description, error, children }: FormFieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const descriptionId = `${controlId}-description`;
  const errorId = `${controlId}-error`;
  const describedBy = [description && descriptionId, error && errorId].filter(Boolean).join(" ");

  return (
    <div className="grid gap-2">
      <Label htmlFor={controlId}>{label}</Label>
      {children({
        id: controlId,
        "aria-describedby": describedBy || undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {description && <p id={descriptionId} className="text-sm text-muted-foreground">{description}</p>}
      {error && <p id={errorId} className="text-sm font-medium text-destructive" role="alert">{error}</p>}
    </div>
  );
}
