const TOKEN_KEY = 'afisha_admin_token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  title: string
  detail: string | null
  errors: Record<string, string[]>

  constructor(
    status: number,
    title: string,
    detail: string | null,
    errors: Record<string, string[]> = {},
  ) {
    super(detail ?? title)
    this.name = 'ApiError'
    this.status = status
    this.title = title
    this.detail = detail
    this.errors = errors
  }
}

interface RequestOptions {
  method?: string
  body?: unknown
  auth?: boolean
  signal?: AbortSignal
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (options.auth) {
    const token = getToken()
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
  }

  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(0, 'Нет связи с сервером', 'Проверьте подключение и попробуйте ещё раз.')
  }

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  let payload: unknown = null
  if (contentType.includes('json')) {
    payload = await response.json().catch(() => null)
  }

  if (!response.ok) {
    const problem = (payload ?? {}) as {
      title?: string
      detail?: string
      errors?: Record<string, string[]>
    }
    const error = new ApiError(
      response.status,
      problem.title ?? `Ошибка ${response.status}`,
      problem.detail ?? null,
      problem.errors ?? {},
    )
    if (options.auth && response.status === 401) {
      clearToken()
      window.dispatchEvent(new Event('afisha-unauthorized'))
    }
    throw error
  }

  return payload as T
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail ?? error.title
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'Неизвестная ошибка'
}

export function firstFieldError(error: ApiError, field: string): string | null {
  const list = error.errors[field]
  return list && list.length > 0 ? list[0] : null
}