import axios from 'axios';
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

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (!axios.isAxiosError(error)) {
    return new ApiError('Đã xảy ra lỗi. Vui lòng thử lại.', 'unknown');
  }
  if (error.response) {
    const { headers, status, data } = error.response;
    const problem = isProblemDetails(data) ? data : undefined;
    const message = status >= 500
      ? 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.'
      : problem?.detail || 'Yêu cầu chưa được thực hiện. Vui lòng thử lại.';
    const seconds = Number(headers['retry-after']);
    const retryAfter = Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : undefined;
    return new ApiError(message, 'http', status, problem, retryAfter);
  }
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return new ApiError('Kết nối quá thời gian chờ. Vui lòng thử lại.', 'timeout');
  }
  if (error.code === 'ERR_NETWORK' || error.request) {
    return new ApiError('Không thể kết nối hệ thống. Hãy kiểm tra mạng và thử lại.', 'network');
  }
  return new ApiError('Đã xảy ra lỗi. Vui lòng thử lại.', 'unknown');
}

export const http = axios.create({
  baseURL: '/api/v1',
  timeout: 15_000,
  headers: { Accept: 'application/json, application/problem+json' },
});

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(axios.isCancel(error) ? error : normalizeApiError(error)),
);
