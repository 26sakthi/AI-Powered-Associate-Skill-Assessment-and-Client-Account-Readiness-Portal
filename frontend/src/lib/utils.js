export function skillKey(label) {
  return String(label || '').trim().split(/\s+/).join(' ').toLowerCase();
}

export function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const val = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return val.toString(16);
  });
}

export function safeHttpUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatScore(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—';
  }
  const num = Number(value);
  return Number.isInteger(num) ? `${num}%` : `${num.toFixed(1)}%`;
}

export function formatTimestamp(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function parseSkillList(raw) {
  const seen = new Set();
  const skills = [];
  for (const part of String(raw || '').split(',')) {
    const trimmed = part.trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    const key = skillKey(trimmed);
    if (!seen.has(key)) {
      seen.add(key);
      skills.push(trimmed);
    }
  }
  return skills;
}

const ERROR_MESSAGES = {
  account_not_found: 'The selected client account was not found.',
  associate_not_found: 'The selected associate profile was not found.',
  account_mismatch: 'This associate is registered under a different client account.',
  question_coverage_missing: 'Some required skills do not have seeded MCQ questions yet.',
  request_id_conflict: 'This submission ID was already used with different data. Start a new attempt to submit changes.',
  invalid_assessment_answer: 'One or more assessment answers reference an invalid option or question.',
  interview_not_found: 'No mock interview has been logged for this associate yet.',
  interview_chat_not_found: 'This interview session is unavailable or has expired.',
  interview_storage_unavailable: 'Interview storage is unavailable. Make sure Redis is running, then try again.',
  interview_turn_conflict: 'This interview has a newer turn or is busy. Refresh to resume the latest turn.',
  interview_start_limited: 'Wait a few seconds before starting another interview.',
  interview_incomplete: 'Finish all five answers before saving a trainer review.',
  database_busy: 'The database is momentarily busy. Please try again in a second.',
  database_error: 'A database error occurred on the backend server.',
};

export function describeError(error) {
  if (!error) return 'An unexpected error occurred.';
  if (error.code && ERROR_MESSAGES[error.code]) {
    if (error.code === 'question_coverage_missing' && Array.isArray(error.uncoveredTopics) && error.uncoveredTopics.length) {
      return `${ERROR_MESSAGES[error.code]} Missing: ${error.uncoveredTopics.join(', ')}.`;
    }
    return ERROR_MESSAGES[error.code];
  }
  return error.message || 'An unexpected error occurred.';
}
