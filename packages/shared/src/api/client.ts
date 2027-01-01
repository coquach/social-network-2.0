import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import type { CursorPageResponse } from '../types/common.types';

type LegacyCursorPageResponse<T> = {
  data: T[];
  nextCursor?: string | null;
  hasMore: boolean;
};

type CursorPageApiResponse<T> =
  | CursorPageResponse<T>
  | LegacyCursorPageResponse<T>;

const normalizeCursorPageResponse = <T>(
  response: CursorPageApiResponse<T>
): CursorPageResponse<T> => {
  if ('hasNextPage' in response) {
    return response;
  }

  return {
    data: response.data,
    nextCursor: response.nextCursor ?? null,
    hasNextPage: response.hasMore,
  };
};

/**
 * Minimal structural fetch interface supporting streaming responses across
 * Web (`globalThis.fetch`) and Expo Native (`expo/fetch`).
 */
export interface ApiFetchRequestInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

export interface ApiFetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
  body: {
    getReader(): {
      read(): Promise<{ done: boolean; value?: Uint8Array }>;
      releaseLock(): void;
      cancel?(reason?: unknown): Promise<unknown>;
    };
  } | null;
}

export type ApiFetchFn = (
  url: string,
  init?: ApiFetchRequestInit
) => Promise<ApiFetchResponse>;

/**
 * Configuration for initializing the API client
 */
export interface ApiConfig {
  baseURL: string;
  timeout?: number;
  getAuthToken?: () => Promise<string | null>;
  /**
   * Optional platform-specific fetch implementation supporting ReadableStream
   * (e.g., `fetch` from `expo/fetch` in React Native / Expo).
   */
  fetch?: ApiFetchFn;
}

/**
 * Platform-agnostic API client using Axios
 * Handles authentication, interceptors, and error handling
 */
export class ApiClient {
  private client: AxiosInstance;
  private getAuthToken?: () => Promise<string | null>;
  private customFetch?: ApiFetchFn;
  onPolicyFailure?: (status: number, body: unknown, stream?: boolean) => void;

  constructor(config: ApiConfig) {
    this.getAuthToken = config.getAuthToken;
    this.customFetch = config.fetch;

    this.client = axios.create({
      baseURL: config.baseURL,
      timeout: config.timeout || 10000,
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
    });

    this.setupInterceptors();
  }

  /**
   * Setup request and response interceptors
   */
  private setupInterceptors() {
    const policyListeners = new WeakMap<
      InternalAxiosRequestConfig,
      NonNullable<ApiClient['onPolicyFailure']>
    >();
    // Request interceptor - inject auth token
    this.client.interceptors.request.use(
      async (config: InternalAxiosRequestConfig) => {
        if (this.onPolicyFailure) {
          policyListeners.set(config, this.onPolicyFailure);
        }
        if (this.getAuthToken) {
          const token = await this.getAuthToken();
          if (token && config.headers) {
            config.headers.Authorization = `Bearer ${token}`;
          }
        }
        if (
          typeof FormData !== 'undefined' &&
          config.data instanceof FormData &&
          config.headers
        ) {
          const headers = config.headers as {
            delete?: (key: string) => void;
            [key: string]: unknown;
          };
          if (typeof headers.delete === 'function') {
            headers.delete('Content-Type');
          } else {
            delete headers['Content-Type'];
            delete headers['content-type'];
          }
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );

    // Response interceptor - handle errors globally
    this.client.interceptors.response.use(
      (response: AxiosResponse) => response,
      async (error: AxiosError) => {
        const method = error.config?.method?.toUpperCase() ?? 'UNKNOWN';
        const requestUrl = error.config?.url ?? 'unknown-url';
        const status = error.response?.status;
        const responseData = error.response?.data;
        const loggedResponseData =
          typeof responseData === 'string' && /^\s*</.test(responseData)
            ? {
                type: 'html',
                length: responseData.length,
                code: responseData.match(/ERR_NGROK_\d+/)?.[0],
              }
            : responseData;

        if (error.config && (status === 403 || status === 409)) {
          if (!requestUrl.includes('/me/policy-')) {
            policyListeners.get(error.config)?.(status, responseData);
          }
        }

        if (error.response?.status === 401) {
          // Token expired or invalid - platform will handle logout
          console.error(`[API] ${method} ${requestUrl} -> 401 Unauthorized`);
        }

        if (error.response?.status === 500) {
          console.error(`[API] ${method} ${requestUrl} -> 500 Server error`);
        }

        const isProd =
          typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';

        if (isProd) {
          console.error('[API] Request failed', {
            method,
            url: requestUrl,
            status,
          });
        } else {
          console.error('[API] Request failed', {
            method,
            url: requestUrl,
            status,
            responseData: loggedResponseData,
          });
        }

        return Promise.reject(error);
      }
    );
  }

  /**
   * HTTP GET request
   */
  async get<T>(url: string, config?: any): Promise<T> {
    const response = await this.client.get<T>(url, config);
    return response.data;
  }

  /**
   * HTTP GET request for cursor-paginated responses.
   * Normalizes legacy `hasMore` payloads into `hasNextPage`.
   */
  async getCursorPage<T>(url: string, config?: any): Promise<CursorPageResponse<T>> {
    const response = await this.get<CursorPageApiResponse<T>>(url, config);
    return normalizeCursorPageResponse(response);
  }

  /**
   * HTTP POST request
   */
  async post<T>(url: string, data?: any, config?: any): Promise<T> {
    const response = await this.client.post<T>(url, data, config);
    return response.data;
  }

  /**
   * HTTP PUT request
   */
  async put<T>(url: string, data?: any, config?: any): Promise<T> {
    const response = await this.client.put<T>(url, data, config);
    return response.data;
  }

  /**
   * HTTP PATCH request
   */
  async patch<T>(url: string, data?: any, config?: any): Promise<T> {
    const response = await this.client.patch<T>(url, data, config);
    return response.data;
  }

  /**
   * HTTP DELETE request
   */
  async delete<T>(url: string, config?: any): Promise<T> {
    const response = await this.client.delete<T>(url, config);
    return response.data;
  }

  /**
   * Get the current authentication token
   */
  async getToken(): Promise<string | null> {
    if (this.getAuthToken) {
      return this.getAuthToken();
    }
    return null;
  }

  /**
   * Get the optional custom streaming fetch implementation
   */
  getFetch(): ApiFetchFn | undefined {
    return this.customFetch;
  }

  /**
   * Get the raw Axios instance for advanced usage
   */
  getAxiosInstance(): AxiosInstance {
    return this.client;
  }
}

// Singleton instance
let apiClientInstance: ApiClient | null = null;

/**
 * Initialize the API client with platform-specific configuration
 * Must be called once at app startup
 */
export const initializeApiClient = (config: ApiConfig): ApiClient => {
  apiClientInstance = new ApiClient(config);
  return apiClientInstance;
};

/**
 * Get the initialized API client instance
 * Throws error if not initialized
 */
export const getApiClient = (): ApiClient => {
  if (!apiClientInstance) {
    throw new Error(
      'API client not initialized. Call initializeApiClient() first.'
    );
  }
  return apiClientInstance;
};

/**
 * Check if API client is initialized
 */
export const isApiClientInitialized = (): boolean => {
  return apiClientInstance !== null;
};
