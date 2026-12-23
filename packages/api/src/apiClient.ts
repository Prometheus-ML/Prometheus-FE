type RequestMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

export type ApiClientOptions = {
  baseUrl: string;
  defaultHeaders?: HeadersInit;
};

export type AuthCallbacks = {
  onUnauthorized?: (responseText: string) => Promise<boolean> | boolean; // 401 처리 및 갱신 성공 여부
  onForbidden?: (responseText: string) => Promise<void> | void; // 403 처리
  onRefreshFailed?: () => Promise<void> | void; // refresh 도 실패
  getAccessToken?: () => string | null | undefined; // 액세스 토큰 가져오기
  getRefreshToken?: () => string | null | undefined; // 리프레시 토큰 가져오기
  refreshAccessToken?: () => Promise<boolean>; // 액세스 토큰 갱신
};

export type RequestOptions = {
  method?: RequestMethod;
  headers?: HeadersInit;
  body?: any;
  credentials?: RequestCredentials;
  mode?: RequestMode;
};

export class ApiClient {
  private readonly baseUrl: string;
  private readonly defaultHeaders: HeadersInit;
  private readonly authCallbacks: AuthCallbacks;

  constructor(options: ApiClientOptions, authCallbacks: AuthCallbacks = {}) {
    this.baseUrl = options.baseUrl?.replace(/\/$/, '') || '';
    this.defaultHeaders = options.defaultHeaders || {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    this.authCallbacks = authCallbacks;
  }

  async request<T = any>(endpoint: string, options: RequestOptions = {}, retryCount = 0): Promise<T> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const method = options.method || 'GET';

    const headers: Record<string, string> = {
      ...(this.defaultHeaders as Record<string, string>),
      ...(options.headers as Record<string, string>),
    };

    // FormData를 사용할 때는 Content-Type 헤더를 제거 (브라우저가 자동 설정)
    if (options.body instanceof FormData) {
      delete headers['Content-Type'];
    }

    // Authorization 헤더 자동 추가 (콜백에서 토큰 가져오기)
    if (!headers.Authorization) {
      const accessToken = this.authCallbacks.getAccessToken?.();
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    }

    const config: RequestInit = {
      method,
      headers,
      credentials: 'include',
      mode: options.mode || 'cors',
    };

    if (method !== 'GET' && options.body !== undefined) {
      config.body = typeof options.body === 'string' || options.body instanceof FormData
        ? options.body
        : JSON.stringify(options.body);
    }

    // 로깅 추가 (특히 Apple 로그인 관련)
    if (endpoint.includes('/auth/apple')) {
      console.log('[ApiClient] Making request:', {
        method,
        url,
        endpoint,
        hasBody: !!options.body,
        bodyType: options.body instanceof FormData ? 'FormData' : typeof options.body,
        hasAuth: !!headers.Authorization,
        retryCount,
      });
    }

    try {
      const response = await fetch(url, config);

      if (endpoint.includes('/auth/apple')) {
        console.log('[ApiClient] Response received:', {
          status: response.status,
          statusText: response.statusText,
          ok: response.ok,
          contentType: response.headers.get('content-type'),
        });
      }

      if (response.status === 401) {
        const responseText = await response.text();
        if (endpoint !== '/auth/refresh' && retryCount === 0 && await this.authCallbacks.onUnauthorized?.(responseText)) {
          return this.request<T>(endpoint, options, retryCount + 1);
        }
        if (retryCount > 0) this.authCallbacks.onRefreshFailed?.();
        throw { status: 401, data: null, message: '로그인이 필요합니다.' } as any;
      }

      if (response.status === 403) {
        const responseText = await response.text();
        
        // 403 에러 시 바로 onForbidden 콜백 호출 (메인 페이지로 이동)
        await this.authCallbacks.onForbidden?.(responseText);
        throw { status: 403, data: null, message: '프로메테우스 회원이 아닙니다! 관리자에게 문의하시기 바랍니다.' } as any;
      }

      const contentType = response.headers.get('content-type') || '';
      let data: any;
      if (contentType.includes('application/json')) data = await response.json();
      else if (contentType.includes('text/')) data = await response.text();
      else data = await response.blob();

      if (!response.ok) {
        const message = (data && (data.detail || data.message)) || `Request failed with status ${response.status}`;
        if (endpoint.includes('/auth/apple')) {
          console.error('[ApiClient] Request failed:', {
            status: response.status,
            message,
            data,
          });
        }
        throw { status: response.status, data, message } as any;
      }
      
      if (endpoint.includes('/auth/apple')) {
        console.log('[ApiClient] Request successful:', {
          hasData: !!data,
          dataKeys: data ? Object.keys(data) : [],
        });
      }
      
      return data as T;
    } catch (error: any) {
      if (endpoint.includes('/auth/apple')) {
        console.error('[ApiClient] Request error:', {
          error,
          message: error?.message,
          status: error?.status,
          isNetworkError: error instanceof TypeError && error.message.includes('Failed to fetch'),
        });
      }
      if (error instanceof TypeError && error.message.includes('Failed to fetch')) {
        throw { status: 0, data: null, message: 'Network error: Unable to connect to server' } as any;
      }
      throw error;
    }
  }

  get<T = any>(endpoint: string, options: Omit<RequestOptions, 'method' | 'body'> = {}): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  post<T = any>(endpoint: string, body: any, options: Omit<RequestOptions, 'method' | 'body'> = {}): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'POST', body });
  }

  put<T = any>(endpoint: string, body: any, options: Omit<RequestOptions, 'method' | 'body'> = {}): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'PUT', body });
  }

  delete<T = any>(endpoint: string, options: Omit<RequestOptions, 'method'> = {}): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  patch<T = any>(endpoint: string, body: any, options: Omit<RequestOptions, 'method' | 'body'> = {}): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'PATCH', body });
  }
}

export type { RequestMethod };


