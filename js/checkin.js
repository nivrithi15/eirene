export const CHECKIN_LEVELS = Object.freeze({
  LIGHT: 'LIGHT',
  SUPPORTIVE: 'SUPPORTIVE',
  NEEDS_ATTENTION: 'NEEDS_ATTENTION'
});

const lightQuestions = [
  { key: 'mood', title: 'How are you feeling today?', labels: ['Good', 'Okay', 'A little low', 'Low', 'Overwhelmed'], scores: [5, 4, 3, 2, 1] },
  { key: 'sleep', title: 'How was your sleep recently?', labels: ['Restful', 'Mostly okay', 'Interrupted', 'Poor', 'Very difficult'], scores: [5, 4, 3, 2, 1] },
  { key: 'overwhelm', title: 'How overwhelmed have you felt by everything you need to manage?', labels: ['Not overwhelmed', 'A little', 'Moderately', 'Quite a lot', 'Extremely overwhelmed'], scores: [1, 2, 3, 4, 5] },
  { key: 'support', title: 'How supported do you feel by the people around you?', labels: ['Very supported', 'Somewhat supported', 'Not sure', 'Not very supported', 'I feel alone'], scores: [5, 4, 3, 2, 1] },
  { key: 'biggest_difficulty', title: "What's been the hardest part of the past few days?", labels: ['Taking care of the baby', 'Taking care of myself', 'Sleep/fatigue', 'Family or relationships', 'Finances/work', 'Physical recovery', 'My emotions', 'Something else'] }
];

const supportiveQuestions = [
  { key: 'mood', title: 'How have you been feeling emotionally today?', labels: ['Mostly okay', 'A little low', 'Anxious', 'Irritated', 'Overwhelmed', 'Very low'], scores: [5, 4, 3, 3, 2, 1] },
  { key: 'sleep', title: 'How has your sleep been lately?', labels: ['Good', 'A little disrupted', 'Frequently interrupted', 'Very poor', 'Almost no restful sleep'], scores: [5, 4, 3, 2, 1] },
  { key: 'overwhelm', title: 'How overwhelmed have you felt by everything you need to manage?', labels: ['Not overwhelmed', 'A little', 'Moderately', 'Quite a lot', 'Extremely overwhelmed'], scores: [1, 2, 3, 4, 5] },
  { key: 'support', title: 'How supported do you feel by the people around you?', labels: ['Very supported', 'Somewhat supported', 'Not sure', 'Not very supported', 'I feel alone'], scores: [5, 4, 3, 2, 1] },
  { key: 'biggest_difficulty', title: "What's been the hardest part of the past few days?", labels: ['Taking care of the baby', 'Taking care of myself', 'Sleep/fatigue', 'Family or relationships', 'Finances/work', 'Physical recovery', 'My emotions', 'Something else'] }
];

const needsAttentionQuestions = [
  { key: 'mood', title: 'How are you feeling right now?', labels: ['Okay', 'Low', 'Anxious', 'Very overwhelmed', 'Extremely distressed'], scores: [5, 3, 3, 2, 1] },
  { key: 'sleep', title: 'How difficult has it been to get proper rest or sleep?', labels: ['Not difficult', 'A little difficult', 'Quite difficult', 'Very difficult', 'Almost impossible'], scores: [5, 4, 3, 2, 1] },
  { key: 'overwhelm', title: 'How much are your emotions making everyday things feel difficult?', labels: ['Not at all', 'A little', 'Somewhat', 'A lot', 'Extremely'], scores: [1, 2, 3, 4, 5] },
  { key: 'support', title: 'Do you feel like you have someone you can turn to when things feel difficult?', labels: ['Yes, definitely', "Someone, but it's difficult to ask", "I'm not sure", 'Not really', 'No'], scores: [5, 4, 3, 2, 1] },
  { key: 'biggest_difficulty', title: "Is there something that feels especially difficult right now that you'd like to talk about?", labels: ['My emotions', 'Sleep/exhaustion', 'Baby/childcare', 'Family or relationship', 'Finances/work', 'Physical recovery', 'Feeling alone', 'Something else', "I'd rather not say"] },
  { key: 'safety_response', title: "Sometimes when things feel overwhelming, people may feel like they don't want to be here or may think about hurting themselves. Have you had thoughts like that recently?", labels: ['No', "I'm not sure", 'Yes'], safety: true }
];

export function questionsForLevel(level) {
  const questions = level === CHECKIN_LEVELS.NEEDS_ATTENTION ? needsAttentionQuestions.slice(0, 5) : level === CHECKIN_LEVELS.SUPPORTIVE ? supportiveQuestions : lightQuestions;
  return [...questions, { key: 'notes', title: "Is there anything you'd like Eirene to know about today?", note: "A little space to put words to your day." }];
}

const moodScores = { good: 5, okay: 4, 'a little low': 3, low: 2, overwhelmed: 1 };
const sleepScores = { restful: 5, 'mostly okay': 4, interrupted: 3, poor: 2, 'very difficult': 1 };
const overwhelmScores = { 'not overwhelmed': 1, 'a little': 2, moderately: 3, 'quite a lot': 4, 'extremely overwhelmed': 5 };

function score(value, labels, fallback = 3) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const normalized = String(value || '').trim().toLowerCase();
  return labels[normalized] || fallback;
}

export function wellbeingScore(checkIn = {}) {
  const mood = score(checkIn.mood_response || checkIn.mood, moodScores);
  const sleep = score(checkIn.sleep_response || checkIn.sleep, sleepScores);
  const overwhelm = score(checkIn.overwhelm_response || checkIn.overwhelm || checkIn.irritability, overwhelmScores);
  return (mood + sleep + (6 - overwhelm)) / 3;
}

export function getRecentTrend(checkIns = []) {
  if (checkIns.length < 2) return 'stable';
  const latestScore = wellbeingScore(checkIns[0]);
  const oldestScore = wellbeingScore(checkIns[Math.min(checkIns.length, 3) - 1]);
  if (latestScore - oldestScore > 0.5) return 'improving';
  if (latestScore - oldestScore < -0.5) return 'declining';
  return 'stable';
}

export function getCheckinLevel(userContext = {}) {
  const checkIns = Array.isArray(userContext) ? userContext : userContext.recentCheckIns || [];
  if (!checkIns.length) return CHECKIN_LEVELS.LIGHT;
  const latest = checkIns[0];
  const score = wellbeingScore(latest);
  const trend = getRecentTrend(checkIns);
  const highConcern = Number(latest.mood) <= 2 || Number(latest.sleep) <= 2 || Number(latest.support) <= 2 || Number(latest.irritability) >= 5;
  if (highConcern || (trend === 'declining' && score < 3.25)) return CHECKIN_LEVELS.NEEDS_ATTENTION;
  if (score < 4 || trend === 'declining') return CHECKIN_LEVELS.SUPPORTIVE;
  return CHECKIN_LEVELS.LIGHT;
}

export function encodeCheckInNotes(notes, metadata) {
  return JSON.stringify({ eirene_checkin: 1, notes: notes || '', ...metadata });
}

export function decodeCheckInNotes(value) {
  if (!value) return { notes: '' };
  try {
    const parsed = JSON.parse(value);
    return parsed?.eirene_checkin === 1 ? parsed : { notes: value };
  } catch {
    return { notes: value };
  }
}