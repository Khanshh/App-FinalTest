import { create, isAxiosError, isCancel } from 'axios';

import { env } from '@/config/env';
import type { ProblemDetails } from './apiTypes';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly kind: 'network' | 'timeout' | 'http' | 'unknown',
    public readonly status?: number,
    public readonly problem?: ProblemDetails,
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function isProblemDetails(value: unknown): value is ProblemDetails {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  return typeof data.type === 'string' && typeof data.title === 'string' &&
    typeof data.status === 'number' && typeof data.detail === 'string' &&
    typeof data.code === 'string';
}

function validationMessage(problem: ProblemDetails) {
  const field = Array.isArray(problem.fieldErrors) ? problem.fieldErrors[0]?.field : undefined;
  switch (field) {
    case 'avatarUrl':
    case 'file':
    case 'mediaAssetIds':
      return 'Không thể nhận ảnh. Hãy chọn lại ảnh và thử lại.';
    case 'startsAt':
    case 'endsAt':
    case 'date':
      return 'Ngày hoặc giờ không hợp lệ. Hãy chọn lại khung giờ.';
    case 'dateOfBirth':
      return 'Hãy kiểm tra lại ngày sinh.';
    case 'phone':
      return 'Số điện thoại phải gồm 9 đến 15 chữ số.';
    case 'fullName':
      return 'Họ tên không được vượt quá 100 ký tự.';
    default:
      return /^invalid\b/i.test(problem.detail.trim()) ? 'Vui lòng kiểm tra lại dữ liệu đã nhập.' : problem.detail;
  }
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (!isAxiosError(error)) {
    return new ApiError('Đã xảy ra lỗi. Vui lòng thử lại.', 'unknown');
  }
  if (error.response) {
    const problem = isProblemDetails(error.response.data) ? error.response.data : undefined;
    // Do not render arbitrary server responses (HTML, stack traces or internal errors).
    const message = error.response.status >= 500
      ? 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.'
      : problem?.code === 'VALIDATION_ERROR' ? validationMessage(problem)
        : problem?.detail || 'Yêu cầu chưa được thực hiện. Vui lòng thử lại.';
    const retry = Number(error.response.headers?.['retry-after']);
    return new ApiError(message, 'http', error.response.status, problem,
      Number.isFinite(retry) && retry > 0 ? retry : undefined);
  }
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return new ApiError('Kết nối quá thời gian chờ. Vui lòng thử lại.', 'timeout');
  }
  return new ApiError('Không thể kết nối hệ thống. Hãy kiểm tra mạng và thử lại.', 'network');
}

export const http = create({
  baseURL: env.apiUrl,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(isCancel(error) ? error : normalizeApiError(error)),
);

// No automatic request retry: mutations will need intent-specific idempotency keys.
