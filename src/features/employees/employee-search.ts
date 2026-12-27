// Quote the escaped literal regex for PostgREST's filter grammar.
export function employeeSearchFilter(search: string) {
  const regex = search.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const operand = '"' + regex.replace(/\\/gu, "\\\\").replace(/"/gu, '\\"') + '"';
  return `full_name.imatch.${operand},employee_code.imatch.${operand}`;
}
