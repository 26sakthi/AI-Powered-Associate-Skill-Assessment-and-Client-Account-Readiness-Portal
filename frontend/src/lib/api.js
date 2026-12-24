const DEFAULT_API_URL = 'http://localhost:8000';

export const API_BASE_URL = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

const interviewChatPath = (associateId, accountId, sessionId) =>
  `/mock-interview/${associateId}/${accountId}/chat/${sessionId}`;

export class ApiError extends Error {
  constructor(message, { status = 0, code = null, uncoveredTopics = null, details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.uncoveredTopics = uncoveredTopics;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  const init = { method, headers };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiError(
      `Unable to reach the backend API at ${API_BASE_URL}. Make sure FastAPI is running.`,
      { status: 0, code: 'network_error' }
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const detail = data?.detail;
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      throw new ApiError(detail.code || `Request failed (${response.status})`, {
        status: response.status,
        code: detail.code || null,
        uncoveredTopics: Array.isArray(detail.uncovered_topics) ? detail.uncovered_topics : null,
        details: detail,
      });
    }
    if (Array.isArray(detail)) {
      const msg = detail
        .map((item) => {
          const field = Array.isArray(item.loc) ? item.loc.filter((part) => part !== 'body').join('.') : '';
          return field ? `${field}: ${item.msg}` : item.msg;
        })
        .join('; ');
      throw new ApiError(msg || 'Validation failed.', {
        status: response.status,
        code: 'validation_error',
        details: detail,
      });
    }
    throw new ApiError(`Request failed with status ${response.status}.`, {
      status: response.status,
    });
  }

  return data;
}

async function fetchAllPaginated(basePath) {
  const items = [];
  let afterId = 0;
  const limit = 100;

  while (true) {
    const page = await request(`${basePath}?limit=${limit}&after_id=${afterId}`);
    if (!Array.isArray(page) || page.length === 0) break;
    items.push(...page);
    if (page.length < limit) break;
    afterId = page[page.length - 1].id;
  }

  return items;
}

export const api = {
  listAccounts: () => fetchAllPaginated('/accounts'),
  createAccount: (payload) => request('/accounts', { method: 'POST', body: payload }),

  listAssociates: () => fetchAllPaginated('/associates'),
  createAssociate: (payload) => request('/associates', { method: 'POST', body: payload }),

  getGap: (associateId, accountId) => request(`/gap/${associateId}/${accountId}`),
  getQuestions: (accountId) => request(`/questions/${accountId}`),
  submitAssessment: (payload) => request('/assessment/submit', { method: 'POST', body: payload }),

  getInterview: (associateId, accountId) => request(`/mock-interview/${associateId}/${accountId}`),
  startInterviewChat: (associateId, accountId, sessionId) =>
    request(interviewChatPath(associateId, accountId, sessionId), { method: 'POST' }),
  getInterviewChat: (associateId, accountId, sessionId) =>
    request(interviewChatPath(associateId, accountId, sessionId)),
  answerInterviewChat: (associateId, accountId, sessionId, body) =>
    request(interviewChatPath(associateId, accountId, sessionId) + '/answer', { method: 'POST', body }),
  reviewInterviewChat: (associateId, accountId, sessionId, body) =>
    request(interviewChatPath(associateId, accountId, sessionId) + '/review', { method: 'POST', body }),

  getReadiness: (associateId, accountId) => request(`/readiness/${associateId}/${accountId}`),
  getRevisionTips: (associateId, accountId) =>
    request(`/readiness/${associateId}/${accountId}/revision-tips`, { method: 'POST' }),
};
