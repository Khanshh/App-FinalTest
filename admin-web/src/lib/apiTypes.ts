export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  instance?: string;
  requestId?: string;
  fieldErrors?: { field: string; code: string; message: string }[];
  context?: Record<string, unknown>;
}
