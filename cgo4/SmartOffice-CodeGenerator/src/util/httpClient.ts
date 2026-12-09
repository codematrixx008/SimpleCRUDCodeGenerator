import axios from 'axios';

const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

export interface ApiFailure {
  message: string;
  fields: Record<string, string>;
}

export function getApiFailure(error: unknown): ApiFailure {
  if (!axios.isAxiosError(error)) {
    return {
      message: error instanceof Error ? error.message : 'Unexpected error.',
      fields: {},
    };
  }

  if (error.code === 'ERR_CANCELED') {
    return { message: 'Request cancelled.', fields: {} };
  }

  if (!error.response) {
    return {
      message: 'Cannot connect to the API. Is the .NET server running?',
      fields: {},
    };
  }

  const body = error.response.data as
    | { message?: string; title?: string; errors?: Record<string, string[]> }
    | undefined;
  const fields: Record<string, string> = {};

  if (body?.errors) {
    for (const [name, messages] of Object.entries(body.errors)) {
      const key = name.length ? name[0].toLowerCase() + name.slice(1) : name;
      fields[key] = Array.isArray(messages) ? messages[0] || 'Invalid value.' : String(messages);
    }
  }

  return {
    message:
      body?.message ||
      (Object.keys(fields).length
        ? 'Please correct the highlighted fields.'
        : body?.title || `Request failed (${error.response.status}).`),
    fields,
  };
}

export default httpClient;
