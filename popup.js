// UI Elements
const toggleBtn = document.getElementById('study-zone-toggle');
const subjectsInput = document.getElementById('subjects-input');
const analysisBtn = document.getElementById('analysis-btn');
const settingsBtn = document.getElementById('settings-btn');
const focusScoreEl = document.getElementById('focus-score');
const timeTodayEl = document.getElementById('time-today');

// Helper: Check if a timestamp is today
function isToday(timestamp) {
  const date = new Date(timestamp);
  const today = new Date();
  return date.getDate() === today.getDate() &&
         date.getMonth() === today.getMonth() &&
         date.getFullYear() === today.getFullYear();
}

// Helper: Format seconds to Xh Ym
function formatTime(totalSeconds) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  return `${hrs}h ${mins}m`;
}

// Load configurations and calculate statistics
async function loadPopupData() {
  const data = await chrome.storage.local.get(['studyZoneActive', 'subjects', 'sessions', 'demoModeActive']);
  
  // Set toggle UI state
  const isActive = data.studyZoneActive || false;
  updateToggleUI(isActive);

  // Set subjects value
  subjectsInput.value = data.subjects || '';

  // Set demo badge visibility
  const demoBadge = document.getElementById('demo-badge');
  if (demoBadge) {
    demoBadge.style.display = data.demoModeActive ? 'inline-block' : 'none';
  }

  // Calculate stats
  const sessions = data.sessions || [];
  const todaySessions = sessions.filter(s => isToday(s.timestamp));

  let studyTime = 0;
  let distractionTime = 0;

  todaySessions.forEach(s => {
    const duration = s.timeSpent || 0;
    const type = s.classification ? s.classification.type : 'study'; // default to study
    if (type === 'study') {
      studyTime += duration;
    } else {
      distractionTime += duration;
    }
  });

  const totalTrackedTime = studyTime + distractionTime;

  // Render Stats
  if (totalTrackedTime > 0) {
    const score = Math.round((studyTime / totalTrackedTime) * 100);
    focusScoreEl.textContent = `${score}%`;
  } else {
    focusScoreEl.textContent = '-';
  }

  // Display total study time today
  timeTodayEl.textContent = formatTime(studyTime);
}

// Update Toggle Button UI class and text
function updateToggleUI(isActive) {
  if (isActive) {
    toggleBtn.className = 'toggle-btn on';
    toggleBtn.textContent = 'Study Zone: ON ●';
  } else {
    toggleBtn.className = 'toggle-btn off';
    toggleBtn.textContent = 'Study Zone: OFF';
  }
}

// Event Listeners
toggleBtn.addEventListener('click', async () => {
  const data = await chrome.storage.local.get('studyZoneActive');
  const nextState = !data.studyZoneActive;
  await chrome.storage.local.set({ studyZoneActive: nextState });
  updateToggleUI(nextState);
});

subjectsInput.addEventListener('input', async () => {
  await chrome.storage.local.set({ subjects: subjectsInput.value });
});

// Navigation helpers
function openDashboard() {
  chrome.tabs.create({ url: 'dashboard.html' });
}

analysisBtn.addEventListener('click', openDashboard);
settingsBtn.addEventListener('click', openDashboard);

// Run initialization
document.addEventListener('DOMContentLoaded', loadPopupData);
