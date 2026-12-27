import { DirectionProvider } from "@radix-ui/react-direction";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataTable } from "@/shared/components/display/DataTable";
import { FormField } from "@/shared/components/forms/FormField";
import { Button } from "@/shared/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/Select";

describe("shared form controls", () => {
  it("associates the same FormField contract with both Input and Select", () => {
    render(
      <DirectionProvider dir="rtl">
        <FormField label="الكود" description="أدخل الكود كما هو" error="هذا الحقل مطلوب">
          {(field) => <Input {...field} dir="ltr" />}
        </FormField>
        <Select>
          <FormField label="الفترة" description="اختر فترة واحدة">
            {(field) => <SelectTrigger {...field}><SelectValue placeholder="اختر الفترة" /></SelectTrigger>}
          </FormField>
          <SelectContent><SelectItem value="month">شهر</SelectItem></SelectContent>
        </Select>
      </DirectionProvider>,
    );

    const input = screen.getByRole("textbox", { name: "الكود" });
    expect(input).toHaveAccessibleDescription("أدخل الكود كما هو هذا الحقل مطلوب");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("dir", "ltr");
    const select = screen.getByRole("combobox", { name: "الفترة" });
    expect(select).toHaveAccessibleDescription("اختر فترة واحدة");
    expect(select).toHaveAttribute("dir", "rtl");
  });

  it("disables submission while preserving the accessible name", async () => {
    const submit = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<Button onClick={submit}>حفظ</Button>);
    const button = screen.getByRole("button", { name: "حفظ" });
    await user.click(button);
    rerender(<Button isLoading onClick={submit}>حفظ</Button>);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("selects an Arabic option with the keyboard in RTL", async () => {
    const user = userEvent.setup();
    render(
      <DirectionProvider dir="rtl">
        <Select defaultValue="month">
          <FormField label="الفترة">
            {(field) => <SelectTrigger {...field}><SelectValue /></SelectTrigger>}
          </FormField>
          <SelectContent>
            <SelectItem value="month">شهر</SelectItem>
            <SelectItem value="year">سنة</SelectItem>
          </SelectContent>
        </Select>
      </DirectionProvider>,
    );

    const trigger = screen.getByRole("combobox", { name: "الفترة" });
    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("option", { name: "شهر" })).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(screen.getByRole("option", { name: "سنة" })).toHaveFocus());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveTextContent("سنة");
  });

  it("opens a labelled dialog from the keyboard and restores focus on Escape", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger asChild><Button>فتح التفاصيل</Button></DialogTrigger>
        <DialogContent>
          <DialogTitle>التفاصيل</DialogTitle>
          <DialogDescription>معلومات عن هذا الخيار.</DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    await user.tab();
    const trigger = screen.getByRole("button", { name: "فتح التفاصيل" });
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    const dialog = screen.getByRole("dialog", { name: "التفاصيل" });
    expect(dialog).toHaveAccessibleDescription("معلومات عن هذا الخيار.");
    expect(within(dialog).getByRole("button", { name: "إغلاق" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("DataTable", () => {
  const rows = [{ id: "01", name: "اسم تجريبي طويل", code: "A-001" }];
  const table = {
    caption: "سجل تجريبي",
    columns: [
      { id: "name", label: "الاسم", sortable: true, cell: (row: typeof rows[number]) => row.name },
      { id: "code", label: "الكود", cell: (row: typeof rows[number]) => <bdi dir="ltr">{row.code}</bdi> },
    ],
    rowKey: (row: typeof rows[number]) => row.id,
    rows,
  };

  it("exposes the caption, sortable columns, row actions and isolated mixed text", async () => {
    const sort = vi.fn();
    const user = userEvent.setup();
    render(
      <DataTable
        {...table}
        sorting={{ columnId: "name", direction: "ascending" }}
        onSort={sort}
        rowActions={() => <Button>عرض</Button>}
      />,
    );
    expect(screen.getByRole("region", { name: "سجل تجريبي" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("table", { name: "سجل تجريبي" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "الاسم" })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByText("A-001")).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("button", { name: "عرض" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "الاسم" }));
    expect(sort).toHaveBeenCalledWith("name");
  });

  it("renders Arabic loading, error with retry, and empty states", async () => {
    const retry = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<DataTable {...table} state={{ kind: "loading" }} />);
    expect(screen.getByRole("status")).toHaveTextContent("جارٍ تحميل البيانات");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    rerender(<DataTable {...table} state={{ kind: "error", retry }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("تعذر تحميل البيانات");
    await user.click(screen.getByRole("button", { name: "إعادة المحاولة" }));
    expect(retry).toHaveBeenCalledOnce();
    rerender(<DataTable {...table} rows={[]} />);
    expect(screen.getByText("لا توجد سجلات في هذه الفترة")).toBeInTheDocument();
  });
});
