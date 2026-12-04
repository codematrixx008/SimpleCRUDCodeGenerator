import axios from 'axios';

const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

// Workspace apply copies thousands of files (a full Base initialization), which can take
// several minutes on a development machine. Long-running operations disable the client
// timeout entirely: the operator can stop them with the Stop button, and the server rolls
// back a cancelled transaction instead of reporting a misleading "timed out" error.
export const LONG_OPERATION_TIMEOUT = 0;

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

  // A timeout is not a connection failure: the server may still be working and may even
  // commit. Report it separately so the operator checks history instead of restarting the API.
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return {
      message:
        'The server took too long to respond and the request timed out. It may still be finishing, so open History before applying again.',
      fields: {},
    };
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
