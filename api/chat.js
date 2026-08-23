const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
import { getRecentTrend } from '../js/checkin.js';

const json = (response, status, body) => {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json');
  console.log('RESPONSE_SENT:', true);
  response.end(JSON.stringify(body));
};

const logFailure = (stage, error) => {
  console.error(`[chat:${stage}]`, {
    status: error?.status || null,
    code: error?.code || null,
    message: error?.message || 'Unknown error'
  });
};

const stageError = (stage, error, status = 500) => {
  logFailure(stage, error);
  return { stage, status: error?.status || status, code: error?.code || null, message: error?.message || 'Request failed.' };
};

const CHAT_TIMEOUT_MS = 30000;

async function supabaseRequest(path, token, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || data?.hint || `Supabase request failed (${response.status})`);
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}

async function getAuthenticatedUser(token) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }
  });
  if (!response.ok) {
    console.error('SUPABASE_AUTH_FAILED', { status: response.status });
    return null;
  }
  return response.json();
}

function postpartumWeek(birthDate) {
  if (!birthDate) return null;
  const birth = new Date(`${birthDate}T00:00:00`);
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const birthMidnight = new Date(birth.getFullYear(), birth.getMonth(), birth.getDate());
  const days = Math.floor((todayMidnight - birthMidnight) / 86400000);
  return days >= 0 ? Math.floor(days / 7) + 1 : null;
}

function buildWellbeingContext(checkIn) {
  if (!checkIn) return null;
  let metadata = {};
  let note = checkIn.notes || null;
  try {
    const parsedNotes = JSON.parse(checkIn.notes || '');
    if (parsedNotes?.eirene_checkin === 1) {
      metadata = parsedNotes;
      note = parsedNotes.notes || null;
    }
  } catch {
    // Preserve existing plain-text notes.
  }
  const context = {
    mood: metadata.mood_response || checkIn.mood || null,
    sleep: metadata.sleep_response || checkIn.sleep || null,
    overwhelm: metadata.overwhelm_response || checkIn.irritability || null,
    support: metadata.support_response || checkIn.support || null,
    biggestDifficulty: metadata.biggest_difficulty || null,
    safetyResponse: metadata.safety_response || null,
    notes: note,
    checkinLevel: metadata.checkin_level || null,
    createdAt: checkIn.created_at || null
  };
  return Object.fromEntries(Object.entries(context).filter(([, value]) => value !== null && value !== ''));
}

function buildScreeningContext(risk) {
  if (!risk) return null;
  const context = {
    epdsCategory: risk.epds_category ?? risk.epdsCategory ?? null,
    phq9Category: risk.phq9_category ?? risk.phq9Category ?? null
  };
  return Object.fromEntries(Object.entries(context).filter(([, value]) => value !== null && value !== ''));
}

function buildPrompt(profile, latestCheckIn, recentTrend, journals, risk, message, history) {
  const safeHistory = Array.isArray(history) ? history : [];
  const safeMessage = typeof message === 'string' ? message : '';
  const context = {
    profile: {
      name: profile?.name || 'there',
      preferred_language: profile?.preferred_language || 'english',
      postpartum_week: postpartumWeek(profile?.baby_birth_date)
    },
    latest_wellbeing_context: buildWellbeingContext(latestCheckIn),
    recentTrend,
    recent_journal_context: Array.isArray(journals) ? journals : [],
    latest_screening_context: buildScreeningContext(risk)
  };
  return `You are Eirene, a compassionate postpartum wellbeing companion for women in India.

Core philosophy: "She is a woman before she is a mother. She matters too."
Listen before advising. Validate feelings without pretending to be human. Avoid judgment, guilt, forced positivity, diagnosis, medical certainty, medication advice, and clinical decisions. Do not claim to be a doctor. If the user expresses urgent or severe mental-health concerns, encourage immediate local emergency or professional support rather than trying to handle it alone. Use the user's preferred language when possible. Keep replies concise and conversational, and ask one useful follow-up question when appropriate.

Use the following private context only as gentle signals; never reveal scores, probabilities, or internal assessments:
${JSON.stringify(context)}

Use the latest wellbeing context naturally and avoid repeating a list of answers. Match your tone to the check-in level: LIGHT is warm and encouraging, SUPPORTIVE is attentive and empathetic, and NEEDS_ATTENTION is calm, supportive, and may gently encourage trusted-person or professional support. Do not diagnose or assume. Ask at most one gentle follow-up question when appropriate. Follow the existing safety guidance for self-harm or immediate danger.

Conversation so far:
${JSON.stringify(safeHistory.slice(-10))}

User message: ${safeMessage}`;
}

async function generateReply(prompt, history, message) {
  console.log('GROQ_REQUEST_START');
  const safeHistory = Array.isArray(history) ? history : [];
  const safeMessage = typeof message === 'string' ? message.trim() : '';
  const systemPrompt = typeof prompt === 'string' && prompt ? prompt : 'You are Eirene, a compassionate postpartum wellbeing companion.';
  const messages = [
    { role: 'system', content: systemPrompt },
    ...safeHistory
      .filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.text === 'string')
      .map(item => ({ role: item.role, content: item.text.trim() }))
      .filter(item => item.content),
    { role: 'user', content: safeMessage }
  ];
  console.log('GROQ_PAYLOAD_VALIDATION', {
    messageCount: messages.length,
    allMessagesValid: messages.every(item => ['system', 'user', 'assistant'].includes(item.role) && typeof item.content === 'string'),
    systemPromptValid: typeof systemPrompt === 'string',
    userMessageValid: typeof safeMessage === 'string',
    historyCount: safeHistory.length
  });
  let response;
  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GROQ_API_KEY}`
      },
      body: JSON.stringify({ model: GROQ_MODEL, messages })
      , signal: AbortSignal.timeout(CHAT_TIMEOUT_MS)
    });
    console.log('GROQ_RESPONSE_RECEIVED', { status: response.status, ok: response.ok });
  } catch (error) {
    console.log('GROQ_SUCCESS:', false);
    console.log('REPLY_EXTRACTED:', false);
    error.provider = 'GROQ_FAILED';
    throw error;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.log('GROQ_SUCCESS:', false);
    console.log('REPLY_EXTRACTED:', false);
    const error = new Error(data.error?.message || 'The companion service is unavailable.');
    error.status = response.status;
    error.provider = 'GROQ_FAILED';
    throw error;
  }
  console.log('GROQ_SUCCESS:', true);
  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    console.log('REPLY_EXTRACTED:', false);
    const error = new Error('The companion service returned no message text.');
    error.provider = 'RESPONSE_PARSE_FAILED';
    throw error;
  }
  console.log('REPLY_EXTRACTED:', true);
  return reply;
}

export default async function handler(request, response) {
  if (request.method !== 'POST') return json(response, 405, { success: false, error: 'METHOD_NOT_ALLOWED', message: 'Only POST requests are supported.' });
  console.log('CHAT_REQUEST_START');
  if (!SUPABASE_URL || !SUPABASE_KEY || !GROQ_API_KEY) {
    const detail = stageError('CONFIG_FAILED', new Error('Required server configuration is missing.'), 503);
    return json(response, 503, { success: false, error: detail.stage, message: detail.message });
  }

  try {
    const authorization = request.headers.authorization || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const user = token ? await getAuthenticatedUser(token) : null;
    console.log('AUTH_HEADER_RECEIVED:', Boolean(authorization));
    console.log(user?.id ? 'SUPABASE_AUTH_SUCCESS' : 'SUPABASE_AUTH_FAILED');
    if (!user?.id) {
      return json(response, 401, { success: false, error: 'AUTH_REQUIRED', message: 'Authentication is required.' });
    }
    console.log('USER_AUTHENTICATED');

    const body = typeof request.body === 'string' ? JSON.parse(request.body) : request.body || {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const history = Array.isArray(body.history) ? body.history : [];
    if (!message || message.length > 4000) {
      return json(response, 400, { success: false, error: 'INVALID_MESSAGE', message: 'Please enter a message under 4,000 characters.' });
    }

    const userId = encodeURIComponent(user.id);
    const contextRequests = [
      ['PROFILE_FETCH', `profiles?select=name,baby_birth_date,preferred_language&id=eq.${userId}&limit=1`],
      ['CHECK_INS_FETCH', `check_ins?select=mood,sleep,irritability,support,notes,created_at&user_id=eq.${userId}&order=created_at.desc&limit=1`],
      ['JOURNALS_FETCH', `journal_entries?select=*&user_id=eq.${userId}&order=created_at.desc&limit=5`],
      ['RISK_FETCH', `risk_assessments?select=*&user_id=eq.${userId}&order=created_at.desc&limit=1`]
    ];
    const context = await Promise.all(contextRequests.map(async ([stage, path]) => {
      try {
        const data = await supabaseRequest(path, token);
        console.log(`[chat:${stage}_SUCCESS]`);
        return data;
      } catch (error) {
        logFailure(`${stage}_FAILED`, error);
        return [];
      }
    }));
    const [profiles, checkIns, journals, risks] = context;
    console.log('[chat:CONTEXT_FETCH_SUCCESS]', {
      profileFound: Boolean(profiles?.[0]),
      checkInCount: checkIns?.length || 0,
      journalCount: journals?.length || 0,
      riskFound: Boolean(risks?.[0])
    });
    console.log('CHECKIN_CONTEXT_LOADED', { available: Boolean(checkIns?.[0]) });
    let reply;
    try {
      reply = await generateReply(buildPrompt(profiles?.[0], checkIns?.[0] || null, getRecentTrend(checkIns || []), journals || [], risks?.[0], message, history), history, message);
    } catch (error) {
      console.error('[chat:GROQ_FAILED_STACK]', error?.stack);
      console.error('[chat:GROQ_FAILED_TYPE]', { name: error?.name, message: error?.message });
      const detail = stageError(error.provider || 'GROQ_FAILED', error);
      console.error('CHAT_REQUEST_ERROR', { stage: detail.stage, status: detail.status });
      return json(response, detail.status === 429 ? 429 : 500, { success: false, error: detail.stage, message: detail.message });
    }

    try {
      await supabaseRequest('ai_conversations', token, {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: user.id, user_message: message, assistant_response: reply })
      });
      console.log('[chat:CONVERSATION_SAVE_SUCCESS]');
      console.log('CHAT_REQUEST_SUCCESS');
      return json(response, 200, { success: true, reply });
    } catch (error) {
      const detail = stageError('CONVERSATION_SAVE_FAILED', error);
      return json(response, 200, { success: true, reply });
    }
  } catch (error) {
    const detail = stageError(error.provider || 'REQUEST_FAILED', error);
    console.error('CHAT_REQUEST_ERROR', { stage: detail.stage, status: detail.status });
    const status = detail.status === 429 ? 429 : detail.status === 401 ? 401 : 500;
    return json(response, status, { success: false, error: detail.stage, message: detail.message });
  }
}
