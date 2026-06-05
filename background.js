// Hardcoded Gemini API Key as requested
const GEMINI_API_KEY = "paste-your-key-here";

// In-memory cache and state
let dismissedTabs = new Set();
let classificationCache = {};

// Helper to extract clean domain
function getDomain(urlString) {
  try {
    const url = new URL(urlString);
    return url.hostname.replace('www.', '');
  } catch (e) {
    return urlString;
  }
}

// Get active tab info
async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0];
}

// Storage helpers for session state
async function getActiveSession() {
  const storage = await chrome.storage.local.get('activeSession');
  return storage.activeSession || null;
}

async function setActiveSession(session) {
  await chrome.storage.local.set({ activeSession: session });
}

async function clearActiveSession() {
  await chrome.storage.local.remove('activeSession');
}

// Local rules fallback for classification when API is not configured or fails
function classifyLocally(urlString, title, subjectsString) {
  const domain = getDomain(urlString).toLowerCase();
  const subjects = subjectsString ? subjectsString.split(',').map(s => s.trim().toLowerCase()) : [];
  
  // Helper to match subject from title or URL
  let matchedSubject = null;
  if (subjects.length > 0) {
    const lowerTitle = title.toLowerCase();
    const lowerUrl = urlString.toLowerCase();
    for (const sub of subjects) {
      if (lowerTitle.includes(sub) || lowerUrl.includes(sub)) {
        const parts = subjectsString.split(',');
        const original = parts.find(p => p.trim().toLowerCase() === sub);
        matchedSubject = original ? original.trim() : sub;
        break;
      }
    }
  }

  // Always productive sites
  const alwaysProductive = ['geeksforgeeks.org', 'stackoverflow.com', 'wikipedia.org', 'github.com', 'leetcode.com', 'w3schools.com'];
  if (alwaysProductive.some(p => domain.includes(p))) {
    return {
      type: 'study',
      subject: matchedSubject,
      distraction_category: null,
      reason: 'Always productive site'
    };
  }

  // Always distracting sites
  const alwaysDistracting = ['instagram.com', 'twitter.com', 'x.com', 'facebook.com', 'reddit.com', 'netflix.com', 'hotstar.com'];
  if (alwaysDistracting.some(d => domain.includes(d))) {
    const isEnt = domain.includes('netflix.com') || domain.includes('hotstar.com');
    return {
      type: 'distraction',
      subject: null,
      distraction_category: isEnt ? 'Entertainment' : 'Social Media',
      reason: 'Always distracting site'
    };
  }

  // YouTube rules
  if (domain.includes('youtube.com') || domain.includes('youtu.be')) {
    const keywords = ['lecture', 'tutorial', 'explained', 'course', 'learn', 'lesson', 'how to', 'crash course'];
    const lowerTitle = title.toLowerCase();
    const isEducational = keywords.some(k => lowerTitle.includes(k));
    if (isEducational) {
      return {
        type: 'study',
        subject: matchedSubject || 'General Study',
        distraction_category: null,
        reason: 'YouTube educational content'
      };
    } else {
      return {
        type: 'distraction',
        subject: null,
        distraction_category: 'Entertainment',
        reason: 'YouTube entertainment content'
      };
    }
  }

  // Basic title heuristics fallback
  const isStudyHeuristics = ['docs', 'edu', 'tutorial', 'learn', 'course', 'class', 'science', 'math', 'read', 'dev', 'api'];
  const isDistractHeuristics = ['games', 'play', 'shop', 'buy', 'cart', 'deals', 'sale', 'watch', 'video', 'music', 'social'];
  
  const titleLower = title.toLowerCase();
  const urlLower = urlString.toLowerCase();

  const studyScore = isStudyHeuristics.reduce((acc, h) => acc + (titleLower.includes(h) || urlLower.includes(h) ? 1 : 0), 0);
  const distractScore = isDistractHeuristics.reduce((acc, h) => acc + (titleLower.includes(h) || urlLower.includes(h) ? 1 : 0), 0);

  if (studyScore > distractScore) {
    return {
      type: 'study',
      subject: matchedSubject,
      distraction_category: null,
      reason: 'Heuristic classification: Study'
    };
  } else if (distractScore > studyScore) {
    return {
      type: 'distraction',
      subject: null,
      distraction_category: 'Entertainment',
      reason: 'Heuristic classification: Distraction'
    };
  }

  return {
    type: 'study',
    subject: matchedSubject,
    distraction_category: null,
    reason: 'Default fallback classification'
  };
}

// Call Gemini API Classifier with local rules fallback
async function callGeminiClassifier(url, title, subjects) {
  if (!url || !url.startsWith('http')) {
    return {
      type: 'study',
      subject: null,
      distraction_category: null,
      reason: 'System or local page'
    };
  }

  const cacheKey = `${url}_${title}`;
  if (classificationCache[cacheKey]) {
    return classificationCache[cacheKey];
  }

  if (GEMINI_API_KEY === "paste-your-key-here" || GEMINI_API_KEY === "") {
    const fallback = classifyLocally(url, title, subjects);
    classificationCache[cacheKey] = fallback;
    return fallback;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
  const prompt = `Classify this tab for a student.
Subjects: ${subjects} | URL: ${url} | Title: ${title}

RULES:
- YouTube PRODUCTIVE only if title has: lecture, tutorial, explained, course, learn, lesson, how to, crash course
- YouTube otherwise = DISTRACTING, Entertainment
- Always PRODUCTIVE: geeksforgeeks.org, stackoverflow.com, wikipedia.org, github.com, leetcode.com, w3schools.com
- Always DISTRACTING: instagram.com, twitter.com, x.com, facebook.com, reddit.com, netflix.com, hotstar.com
- Everything else: decide from title + URL intelligently

Return ONLY this JSON:
{
  "type": "study" or "distraction",
  "subject": "DSA" or null,
  "distraction_category": "Social Media" or "Entertainment" or null,
  "reason": "one line"
}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: prompt
          }]
        }],
        generationConfig: {
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const textResponse = data.candidates[0].content.parts[0].text.trim();
    const parsed = JSON.parse(textResponse);

    const classification = {
      type: parsed.type === 'distraction' ? 'distraction' : 'study',
      subject: parsed.subject || null,
      distraction_category: parsed.distraction_category || null,
      reason: parsed.reason || ''
    };

    classificationCache[cacheKey] = classification;
    return classification;
  } catch (error) {
    console.error("Gemini API error, falling back to local classification:", error);
    const fallback = classifyLocally(url, title, subjects);
    classificationCache[cacheKey] = fallback;
    return fallback;
  }
}

// Inject overlay function
function injectWarningOverlay(tabId, domain) {
  chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: injectOverlayHTML,
    args: [domain]
  }).catch(err => console.error("Script injection failed:", err));
}

// Injected HTML & styles wrapper
function injectOverlayHTML(siteName) {
  if (document.getElementById('focuslens-overlay')) return;

  // Create overlay element
  const overlay = document.createElement('div');
  overlay.id = 'focuslens-overlay';
  overlay.style.position = 'fixed';
  overlay.style.top = '0';
  overlay.style.left = '0';
  overlay.style.width = '100vw';
  overlay.style.height = '100vh';
  overlay.style.backgroundColor = 'rgba(15, 23, 42, 0.95)';
  overlay.style.zIndex = '9999999999999';
  overlay.style.display = 'flex';
  overlay.style.alignItems = 'center';
  overlay.style.justifyContent = 'center';
  overlay.style.fontFamily = "'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
  overlay.style.color = '#f8fafc';
  overlay.style.transition = 'opacity 0.3s ease';

  overlay.innerHTML = `
    <div style="background: #ffffff; padding: 2.5rem; border-radius: 12px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.3); text-align: center; max-width: 420px; width: 90%; border: 1px solid #e2e8f0; transform: scale(0.9); transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1); box-sizing: border-box;">
      <div style="font-size: 3.5rem; margin-bottom: 1.25rem; line-height: 1;">🚨</div>
      <h1 style="font-size: 1.75rem; font-weight: 800; margin: 0 0 0.75rem 0; color: #0f172a; font-family: 'Syne', system-ui, sans-serif; letter-spacing: -0.5px;">You're in Study Zone!</h1>
      <p style="color: #475569; font-size: 1.05rem; line-height: 1.5; margin: 0 0 2rem 0;">Looks like <span style="color: #ef4444; font-weight: 700;">${siteName}</span> might break your focus. Stay on track!</p>
      <div style="display: flex; flex-direction: column; gap: 0.85rem;">
        <button id="focuslens-close-btn" style="background: #22c55e; color: #ffffff; border: none; padding: 0.9rem 1.5rem; font-size: 1rem; font-weight: 700; border-radius: 8px; cursor: pointer; transition: all 0.2s ease; box-shadow: 0 4px 6px -1px rgba(34, 197, 94, 0.2);">Close This Tab</button>
        <button id="focuslens-continue-btn" style="background: #e2e8f0; color: #475569; border: none; padding: 0.9rem 1.5rem; font-size: 1rem; font-weight: 700; border-radius: 8px; cursor: pointer; transition: all 0.2s ease;">Continue Anyway</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  // Focus transition
  setTimeout(() => {
    const card = overlay.querySelector('div');
    if (card) card.style.transform = 'scale(1)';
  }, 30);

  // Button Listeners
  document.getElementById('focuslens-close-btn').addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'closeCurrentTab' });
  });

  document.getElementById('focuslens-continue-btn').addEventListener('click', () => {
    overlay.style.opacity = '0';
    setTimeout(() => {
      overlay.remove();
    }, 300);
    chrome.runtime.sendMessage({ action: 'dismissOverlay' });
  });
}

// Session life cycle management
async function startSession(tabId, url, title) {
  const storage = await chrome.storage.local.get(['studyZoneActive', 'subjects']);
  if (!storage.studyZoneActive) {
    await clearActiveSession();
    return;
  }

  // Don't track system pages
  if (!url || !url.startsWith('http')) {
    await clearActiveSession();
    return;
  }

  const activeSession = {
    tabId: tabId,
    url: url,
    title: title,
    startTime: Date.now()
  };
  await setActiveSession(activeSession);

  // Request classification immediately to trigger warnings
  const classification = await callGeminiClassifier(url, title, storage.subjects || "");
  
  if (classification.type === 'distraction' && !dismissedTabs.has(tabId)) {
    const currentActive = await getActiveTab();
    if (currentActive && currentActive.id === tabId) {
      injectWarningOverlay(tabId, getDomain(url));
    }
  }
}

async function endCurrentSession() {
  const activeSession = await getActiveSession();
  if (!activeSession) return;

  const duration = (Date.now() - activeSession.startTime) / 1000;
  
  if (duration >= 1) {
    const storage = await chrome.storage.local.get(['sessions', 'subjects']);
    const classification = await callGeminiClassifier(activeSession.url, activeSession.title, storage.subjects || "");

    const newSession = {
      id: `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      url: activeSession.url,
      title: activeSession.title,
      domain: getDomain(activeSession.url),
      timeSpent: duration,
      timestamp: activeSession.startTime,
      classification: classification
    };

    const sessions = storage.sessions || [];
    sessions.push(newSession);
    await chrome.storage.local.set({ sessions });
  }

  await clearActiveSession();
}

// Tab and Window event handlers
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    await endCurrentSession();
    await startSession(tab.id, tab.url, tab.title);
  } catch (e) {
    console.error("onActivated error:", e);
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active) {
    const activeSession = await getActiveSession();
    if (activeSession && activeSession.tabId === tabId && activeSession.url === tab.url) {
      return; // URL hasn't changed, ignore
    }
    await endCurrentSession();
    await startSession(tabId, tab.url, tab.title);
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  dismissedTabs.delete(tabId);
  const activeSession = await getActiveSession();
  if (activeSession && activeSession.tabId === tabId) {
    await endCurrentSession();
  }
});

chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    await endCurrentSession();
  } else {
    const activeTab = await getActiveTab();
    if (activeTab) {
      await endCurrentSession();
      await startSession(activeTab.id, activeTab.url, activeTab.title);
    }
  }
});

// Listener for runtime messages from distraction overlays
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'closeCurrentTab') {
    if (sender.tab && sender.tab.id) {
      chrome.tabs.remove(sender.tab.id);
    }
  } else if (message.action === 'dismissOverlay') {
    if (sender.tab && sender.tab.id) {
      dismissedTabs.add(sender.tab.id);
    }
  }
});

// Listener for storage toggle changes
chrome.storage.onChanged.addListener(async (changes, namespace) => {
  if (namespace === 'local' && changes.studyZoneActive) {
    const active = changes.studyZoneActive.newValue;
    if (active) {
      const activeTab = await getActiveTab();
      if (activeTab) {
        await startSession(activeTab.id, activeTab.url, activeTab.title);
      }
    } else {
      await endCurrentSession();
    }
  }
});

// Extension initializers
chrome.runtime.onInstalled.addListener(async () => {
  const storage = await chrome.storage.local.get(['studyZoneActive', 'sessions', 'subjects']);
  if (storage.studyZoneActive === undefined) {
    await chrome.storage.local.set({ studyZoneActive: false });
  }
  if (storage.sessions === undefined) {
    await chrome.storage.local.set({ sessions: [] });
  }
  if (storage.subjects === undefined) {
    await chrome.storage.local.set({ subjects: "" });
  }
  await clearActiveSession();
});

chrome.startup.addListener(async () => {
  await clearActiveSession();
});
