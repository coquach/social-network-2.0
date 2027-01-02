/**
 * Platform-agnostic error handling utilities
 * Provides consistent error extraction and categorization
 * 
 * Note: UI-specific features (like toast notifications) should be handled
 * by the platform (web/mobile) layer.
 */

import { isAxiosError } from 'axios';

const getHttpStatus = (error: unknown): number | undefined => {
  if (isAxiosError(error)) {
    return error.response?.status;
  }
  if (error && typeof error === 'object' && 'status' in error && typeof (error as { status?: unknown }).status === 'number') {
    return (error as { status: number }).status;
  }
  return undefined;
};

/**
 * Extracts error message from various error types
 */
export function getErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const data = error.response?.data as { message?: string | string[] } | undefined;
    if (Array.isArray(data?.message) && data.message.length > 0) {
      return data.message.join(', ');
    }
    if (typeof data?.message === 'string' && data.message.trim().length > 0) {
      return data.message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message);
  }

  return 'An error occurred. Please try again.';
}

/**
 * Checks if error is a network/fetch error
 */
export function isNetworkError(error: unknown): boolean {
  if (isAxiosError(error)) {
    return !error.response && (error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED' || error.message.toLowerCase().includes('network'));
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes('fetch') ||
      msg.includes('network') ||
      error.name === 'NetworkError'
    );
  }
  return false;
}

/**
 * Checks if error is an authentication error
 */
export function isAuthError(error: unknown): boolean {
  const status = getHttpStatus(error);
  if (status !== undefined) {
    return status === 401 || status === 403;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes('token') ||
      msg.includes('auth') ||
      msg.includes('unauthorized') ||
      msg.includes('401')
    );
  }
  return false;
}

/**
 * Checks if error is a validation error
 */
export function isValidationError(error: unknown): boolean {
  const status = getHttpStatus(error);
  if (status !== undefined) {
    return status === 400 || status === 422;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes('validation') ||
      msg.includes('invalid') ||
      msg.includes('required') ||
      msg.includes('400')
    );
  }
  return false;
}

/**
 * Checks if error is a not found error
 */
export function isNotFoundError(error: unknown): boolean {
  const status = getHttpStatus(error);
  if (status !== undefined) {
    return status === 404;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return msg.includes('not found') || msg.includes('404');
  }
  return false;
}

/**
 * Checks if error is a server error
 */
export function isServerError(error: unknown): boolean {
  const status = getHttpStatus(error);
  if (status !== undefined) {
    return status >= 500;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes('500') ||
      msg.includes('503') ||
      msg.includes('server error')
    );
  }
  return false;
}

/**
 * Categorizes error type for better handling
 */
export type ErrorCategory = 
  | 'network'
  | 'auth'
  | 'validation'
  | 'notFound'
  | 'server'
  | 'unknown';

export function categorizeError(error: unknown): ErrorCategory {
  if (isNetworkError(error)) return 'network';
  if (isAuthError(error)) return 'auth';
  if (isValidationError(error)) return 'validation';
  if (isNotFoundError(error)) return 'notFound';
  if (isServerError(error)) return 'server';
  return 'unknown';
}

/**
 * Creates a standardized error object
 */
export interface StandardError {
  message: string;
  category: ErrorCategory;
  originalError: unknown;
}

export function createStandardError(error: unknown): StandardError {
  return {
    message: getErrorMessage(error),
    category: categorizeError(error),
    originalError: error,
  };
}
