// What the assistant says it looked at, in plain words (shown under each answer).
const LABEL: Record<string, string> = {
  my_profile: "your profile", my_attendance: "your attendance", my_leave: "your leave", my_tasks: "your tasks", company_info: "company information",
  company_overview: "the company overview", find_employee: "the people directory", employee_report: "a person's record", team_attendance: "team attendance",
  leave_requests: "leave requests", tasks_overview: "all tasks", hiring_overview: "hiring", exit_cases: "exit cases",
};
export const toolLabel = (name: string) => LABEL[name] ?? name;
