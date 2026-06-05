// Keep references to charts to destroy and recreate them dynamically
let charts = {
  ratio: null,
  subjects: null,
  websites: null,
  hourly: null
};

// Global chart text configurations
Chart.defaults.color = '#94a3b8';
Chart.defaults.font.family = "'Inter', system-ui, -apple-system, sans-serif";

// Time Formatter: raw seconds -> "Xh Ym"
function formatTime(totalSeconds) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.round((totalSeconds % 3600) / 60);
  if (hrs === 0 && mins === 0 && totalSeconds > 0) {
    return '0h 1m'; // round up minimal durations
  }
  return `${hrs}h ${mins}m`;
}

// Format seconds to minutes for charts
function secondsToMinutes(seconds) {
  return parseFloat((seconds / 60).toFixed(1));
}

// Load configurations and session data
async function loadDataAndRender() {
  const data = await chrome.storage.local.get(['studyZoneActive', 'subjects', 'sessions']);
  const isActive = data.studyZoneActive || false;
  const subjectsStr = data.subjects || '';
  const sessions = data.sessions || [];

  // 1. Render Status Badges
  const statusBadge = document.getElementById('status-badge');
  const statusText = document.getElementById('status-text');
  if (isActive) {
    statusBadge.className = 'status-badge active';
    statusText.textContent = 'Study Zone: ON ●';
    statusBadge.style.borderColor = 'rgba(34, 197, 94, 0.4)';
  } else {
    statusBadge.className = 'status-badge inactive';
    statusText.textContent = 'Study Zone: OFF';
    statusBadge.style.borderColor = '#334155';
  }

  const subjectsBadge = document.getElementById('subjects-badge');
  const trackedSubjectsList = document.getElementById('tracked-subjects-list');
  if (subjectsStr) {
    subjectsBadge.style.display = 'flex';
    trackedSubjectsList.textContent = subjectsStr;
  } else {
    subjectsBadge.style.display = 'none';
  }

  // 2. Process Statistics (Totals)
  let studyTime = 0;
  let distractionTime = 0;
  
  // Storage for charts
  const subjectStudyTime = {}; // { subjectName: durationInSeconds }
  const domainTime = {}; // { domain: { study: duration, distraction: duration } }
  const hourlyStudyTime = Array(24).fill(0); // index 0-23 hours

  // Pre-populate user defined subjects to show them on chart even if time is 0
  if (subjectsStr) {
    subjectsStr.split(',').forEach(sub => {
      const name = sub.trim();
      if (name) subjectStudyTime[name] = 0;
    });
  }

  sessions.forEach(session => {
    const duration = session.timeSpent || 0;
    const classification = session.classification || { type: 'study', subject: null };
    const type = classification.type || 'study';

    if (type === 'study') {
      studyTime += duration;

      // Map to subject
      const subject = classification.subject;
      if (subject) {
        // If matched, accumulate
        subjectStudyTime[subject] = (subjectStudyTime[subject] || 0) + duration;
      } else {
        subjectStudyTime['General'] = (subjectStudyTime['General'] || 0) + duration;
      }

      // Map to hour of day
      const hour = new Date(session.timestamp).getHours();
      hourlyStudyTime[hour] += duration;
    } else {
      distractionTime += duration;
    }

    // Map to domain
    const domain = session.domain || 'unknown';
    if (!domainTime[domain]) {
      domainTime[domain] = { study: 0, distraction: 0 };
    }
    if (type === 'study') {
      domainTime[domain].study += duration;
    } else {
      domainTime[domain].distraction += duration;
    }
  });

  // Render main stat cards
  const totalTrackedTime = studyTime + distractionTime;
  document.getElementById('stat-study-time').textContent = formatTime(studyTime);
  document.getElementById('stat-distraction-time').textContent = formatTime(distractionTime);
  
  if (totalTrackedTime > 0) {
    const score = Math.round((studyTime / totalTrackedTime) * 100);
    document.getElementById('stat-focus-score').textContent = `${score}%`;
  } else {
    document.getElementById('stat-focus-score').textContent = '-';
  }

  // 3. Render Chart 1 — Donut: Study vs Distraction
  renderDonutChart(studyTime, distractionTime);

  // 4. Render Chart 2 — Bar: Time per subject (green bars)
  renderSubjectsChart(subjectStudyTime);

  // 5. Render Chart 3 — Bar: Top 8 websites by time
  renderWebsitesChart(domainTime);

  // 6. Render Chart 4 — Line: Study activity by hour of day
  renderHourlyChart(hourlyStudyTime);

  // 7. Render Logs Table
  renderLogsTable(sessions);
}

// Chart 1: Donut Study vs Distraction
function renderDonutChart(studySeconds, distractionSeconds) {
  const ctx = document.getElementById('chart-ratio').getContext('2d');
  
  if (charts.ratio) {
    charts.ratio.destroy();
  }

  const studyMins = secondsToMinutes(studySeconds);
  const distractMins = secondsToMinutes(distractionSeconds);

  if (studyMins === 0 && distractMins === 0) {
    // Render empty chart state helper inside canvas or use default values
  }

  charts.ratio = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Study Time (mins)', 'Distraction Time (mins)'],
      datasets: [{
        data: [studyMins, distractMins],
        backgroundColor: ['#22c55e', '#ef4444'],
        borderWidth: 0,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            boxWidth: 12,
            padding: 15,
            color: '#94a3b8'
          }
        }
      },
      cutout: '70%'
    }
  });
}

// Chart 2: Subjects Bar Chart (Green Bars)
function renderSubjectsChart(subjectData) {
  const ctx = document.getElementById('chart-subjects').getContext('2d');
  
  if (charts.subjects) {
    charts.subjects.destroy();
  }

  const labels = Object.keys(subjectData);
  const data = labels.map(label => secondsToMinutes(subjectData[label]));

  // Ensure there are labels, otherwise show placeholder
  const displayLabels = labels.length > 0 ? labels : ['No Subjects'];
  const displayData = data.length > 0 ? data : [0];

  charts.subjects = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: displayLabels,
      datasets: [{
        label: 'Minutes Spent',
        data: displayData,
        backgroundColor: '#22c55e',
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#94a3b8' }
        },
        y: {
          grid: { color: '#1e293b' },
          ticks: { color: '#94a3b8' },
          beginAtZero: true
        }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

// Chart 3: Top 8 websites by time
function renderWebsitesChart(domainData) {
  const ctx = document.getElementById('chart-websites').getContext('2d');
  
  if (charts.websites) {
    charts.websites.destroy();
  }

  // Convert to array of { domain, totalTime, isStudy }
  const domainArray = Object.keys(domainData).map(domain => {
    const study = domainData[domain].study;
    const distraction = domainData[domain].distraction;
    const total = study + distraction;
    return {
      domain,
      total,
      isStudy: study >= distraction
    };
  });

  // Sort descending and slice top 8
  const top8 = domainArray.sort((a, b) => b.total - a.total).slice(0, 8);

  const labels = top8.map(item => item.domain);
  const data = top8.map(item => secondsToMinutes(item.total));
  const colors = top8.map(item => item.isStudy ? '#22c55e' : '#ef4444');

  const displayLabels = labels.length > 0 ? labels : ['No Activity'];
  const displayData = data.length > 0 ? data : [0];
  const displayColors = colors.length > 0 ? colors : ['#334155'];

  charts.websites = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: displayLabels,
      datasets: [{
        label: 'Minutes Spent',
        data: displayData,
        backgroundColor: displayColors,
        borderRadius: 6
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { color: '#1e293b' },
          ticks: { color: '#94a3b8' },
          beginAtZero: true
        },
        y: {
          grid: { display: false },
          ticks: { color: '#94a3b8' }
        }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

// Chart 4: Study activity by hour of day
function renderHourlyChart(hourlyData) {
  const ctx = document.getElementById('chart-hourly').getContext('2d');
  
  if (charts.hourly) {
    charts.hourly.destroy();
  }

  const hourLabels = Array.from({ length: 24 }, (_, i) => {
    const ampm = i >= 12 ? 'PM' : 'AM';
    const hour = i % 12 === 0 ? 12 : i % 12;
    return `${hour} ${ampm}`;
  });

  const minuteData = hourlyData.map(sec => secondsToMinutes(sec));

  charts.hourly = new Chart(ctx, {
    type: 'line',
    data: {
      labels: hourLabels,
      datasets: [{
        label: 'Study Minutes',
        data: minuteData,
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        borderWidth: 2.5,
        fill: true,
        tension: 0.3,
        pointRadius: 2,
        pointBackgroundColor: '#3b82f6'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: '#94a3b8',
            maxTicksLimit: 12
          }
        },
        y: {
          grid: { color: '#1e293b' },
          ticks: { color: '#94a3b8' },
          beginAtZero: true
        }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

// Render Table Logs
function renderLogsTable(sessions) {
  const tbody = document.getElementById('logs-tbody');
  const emptyState = document.getElementById('logs-empty');
  
  // Clear existing body rows
  tbody.innerHTML = '';

  if (sessions.length === 0) {
    emptyState.style.display = 'block';
    return;
  }
  emptyState.style.display = 'none';

  // Sort sessions: most recent first
  const sortedSessions = [...sessions].sort((a, b) => b.timestamp - a.timestamp);

  sortedSessions.forEach(session => {
    const tr = document.createElement('tr');

    const classification = session.classification || { type: 'study', subject: null, distraction_category: null };
    const type = classification.type || 'study';
    const domain = session.domain || '';
    
    // Choose correct badge
    let badgeText = 'Study';
    let badgeClass = 'badge-study';
    
    const isYoutube = domain.includes('youtube.com') || domain.includes('youtu.be');
    
    if (type === 'study') {
      if (isYoutube) {
        badgeText = '📺 Lecture';
        badgeClass = 'badge-lecture';
      } else {
        badgeText = 'Study';
        badgeClass = 'badge-study';
      }
    } else {
      if (isYoutube) {
        badgeText = '📺 Entertainment';
        badgeClass = 'badge-entertainment';
      } else {
        badgeText = 'Distraction';
        badgeClass = 'badge-distraction';
      }
    }

    const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=16`;
    const formattedDuration = formatTime(session.timeSpent || 0);
    const subjectDisplay = classification.subject || '-';

    tr.innerHTML = `
      <td>
        <div class="site-info">
          <img class="favicon" src="${faviconUrl}" onerror="this.style.display='none';" alt="">
          <span class="page-title" title="${escapeHtml(session.title || '')}">${escapeHtml(session.title || 'Untitled')}</span>
        </div>
      </td>
      <td><span class="domain-name">${escapeHtml(domain)}</span></td>
      <td class="number-font">${formattedDuration}</td>
      <td><span class="badge ${badgeClass}">${badgeText}</span></td>
      <td><span style="font-weight: 500;">${escapeHtml(subjectDisplay)}</span></td>
    `;

    tbody.appendChild(tr);
  });
}

// Escape HTML utility to prevent XSS
function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[&<>"']/g, function(match) {
    const escapeMap = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return escapeMap[match];
  });
}

// Clear all logs handler
document.getElementById('clear-logs-btn').addEventListener('click', async () => {
  if (confirm("Are you sure you want to delete all tracked session records? This action is permanent.")) {
    await chrome.storage.local.set({ sessions: [], demoModeActive: false });
    loadDataAndRender();
  }
});

// Load Demo Data Button Handler
document.getElementById('load-demo-btn').addEventListener('click', async () => {
  if (confirm("Load 3 days of realistic demo study data? This will overwrite your current logs.")) {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    
    // Day base offsets
    const todayBase = now - (now % oneDayMs); // midnight today local
    const yesterdayBase = todayBase - oneDayMs;
    const dayBeforeBase = yesterdayBase - oneDayMs;

    const mockSessions = [];

    // Helper to generate a unique random ID
    const genId = () => `session_demo_${Math.random().toString(36).substr(2, 9)}`;

    // Seeding Data
    
    // Day 0: Today
    mockSessions.push(
      {
        id: genId(),
        url: "https://www.geeksforgeeks.org/binary-search/",
        title: "Binary Search - GeeksforGeeks",
        domain: "geeksforgeeks.org",
        timeSpent: 1200, // 20m
        timestamp: todayBase + (9 * 60 * 60 * 1000) + (30 * 60 * 1000), // 9:30 AM
        classification: { type: 'study', subject: 'DSA', distraction_category: null, reason: 'Always productive site' }
      },
      {
        id: genId(),
        url: "https://stackoverflow.com/questions/1001",
        title: "How to fix segmentation fault in C - Stack Overflow",
        domain: "stackoverflow.com",
        timeSpent: 900, // 15m
        timestamp: todayBase + (10 * 60 * 60 * 1000) + (15 * 60 * 1000), // 10:15 AM
        classification: { type: 'study', subject: 'DSA', distraction_category: null, reason: 'Always productive site' }
      },
      {
        id: genId(),
        url: "https://www.instagram.com/direct/inbox/",
        title: "Instagram Chat Inbox",
        domain: "instagram.com",
        timeSpent: 600, // 10m
        timestamp: todayBase + (11 * 60 * 60 * 1000), // 11:00 AM
        classification: { type: 'distraction', subject: null, distraction_category: 'Social Media', reason: 'Always distracting site' }
      },
      {
        id: genId(),
        url: "https://www.youtube.com/watch?v=os1",
        title: "Operating Systems Lecture 4: Virtual Memory explained",
        domain: "youtube.com",
        timeSpent: 2100, // 35m
        timestamp: todayBase + (14 * 60 * 60 * 1000), // 2:00 PM
        classification: { type: 'study', subject: 'OS', distraction_category: null, reason: 'YouTube educational content' }
      },
      {
        id: genId(),
        url: "https://en.wikipedia.org/wiki/Computer_network",
        title: "Computer Network - Wikipedia",
        domain: "wikipedia.org",
        timeSpent: 1080, // 18m
        timestamp: todayBase + (16 * 60 * 60 * 1000) + (30 * 60 * 1000), // 4:30 PM
        classification: { type: 'study', subject: 'Networks', distraction_category: null, reason: 'Always productive site' }
      },
      {
        id: genId(),
        url: "https://www.youtube.com/watch?v=ent1",
        title: "Epic Lo-Fi Study Beats 24/7",
        domain: "youtube.com",
        timeSpent: 1500, // 25m
        timestamp: todayBase + (20 * 60 * 60 * 1000), // 8:00 PM
        classification: { type: 'distraction', subject: null, distraction_category: 'Entertainment', reason: 'YouTube entertainment content' }
      }
    );

    // Day -1: Yesterday
    mockSessions.push(
      {
        id: genId(),
        url: "https://www.geeksforgeeks.org/tree-traversals-inorder-preorder-and-postorder/",
        title: "Tree Traversals - GeeksforGeeks",
        domain: "geeksforgeeks.org",
        timeSpent: 1500, // 25m
        timestamp: yesterdayBase + (9 * 60 * 60 * 1000) + (15 * 60 * 1000), // 9:15 AM
        classification: { type: 'study', subject: 'DSA', distraction_category: null, reason: 'Always productive site' }
      },
      {
        id: genId(),
        url: "https://www.instagram.com/",
        title: "Instagram",
        domain: "instagram.com",
        timeSpent: 720, // 12m
        timestamp: yesterdayBase + (10 * 60 * 60 * 1000) + (30 * 60 * 1000), // 10:30 AM
        classification: { type: 'distraction', subject: null, distraction_category: 'Social Media', reason: 'Always distracting site' }
      },
      {
        id: genId(),
        url: "https://www.youtube.com/watch?v=os2",
        title: "Operating Systems tutorial - Process Scheduling algorithms",
        domain: "youtube.com",
        timeSpent: 2400, // 40m
        timestamp: yesterdayBase + (11 * 60 * 60 * 1000) + (30 * 60 * 1000), // 11:30 AM
        classification: { type: 'study', subject: 'OS', distraction_category: null, reason: 'YouTube educational content' }
      },
      {
        id: genId(),
        url: "https://stackoverflow.com/questions/2002",
        title: "Pointers vs References in C++ - Stack Overflow",
        domain: "stackoverflow.com",
        timeSpent: 1320, // 22m
        timestamp: yesterdayBase + (14 * 60 * 60 * 1000) + (30 * 60 * 1000), // 2:30 PM
        classification: { type: 'study', subject: 'DSA', distraction_category: null, reason: 'Always productive' }
      },
      {
        id: genId(),
        url: "https://en.wikipedia.org/wiki/OSI_model",
        title: "OSI Model explained - Wikipedia",
        domain: "wikipedia.org",
        timeSpent: 900, // 15m
        timestamp: yesterdayBase + (17 * 60 * 60 * 1000), // 5:00 PM
        classification: { type: 'study', subject: 'Networks', distraction_category: null, reason: 'Always productive site' }
      },
      {
        id: genId(),
        url: "https://www.youtube.com/watch?v=ent2",
        title: "ASMR Cooking Videos Compilation",
        domain: "youtube.com",
        timeSpent: 2100, // 35m
        timestamp: yesterdayBase + (19 * 60 * 60 * 1000) + (30 * 60 * 1000), // 7:30 PM
        classification: { type: 'distraction', subject: null, distraction_category: 'Entertainment', reason: 'YouTube entertainment content' }
      }
    );

    // Day -2: Day before yesterday
    mockSessions.push(
      {
        id: genId(),
        url: "https://www.youtube.com/watch?v=os3",
        title: "How to handle Semaphores and Mutexes in OS",
        domain: "youtube.com",
        timeSpent: 1500, // 25m
        timestamp: dayBeforeBase + (10 * 60 * 60 * 1000), // 10:00 AM
        classification: { type: 'study', subject: 'OS', distraction_category: null, reason: 'YouTube educational content' }
      },
      {
        id: genId(),
        url: "https://en.wikipedia.org/wiki/Transmission_Control_Protocol",
        title: "Transmission Control Protocol (TCP) - Wikipedia",
        domain: "wikipedia.org",
        timeSpent: 1200, // 20m
        timestamp: dayBeforeBase + (11 * 60 * 60 * 1000) + (15 * 60 * 1000), // 11:15 AM
        classification: { type: 'study', subject: 'Networks', distraction_category: null, reason: 'Always productive site' }
      },
      {
        id: genId(),
        url: "https://www.instagram.com/reels/",
        title: "Instagram Reels",
        domain: "instagram.com",
        timeSpent: 480, // 8m
        timestamp: dayBeforeBase + (13 * 60 * 60 * 1000) + (30 * 60 * 1000), // 1:30 PM
        classification: { type: 'distraction', subject: null, distraction_category: 'Social Media', reason: 'Always distracting site' }
      },
      {
        id: genId(),
        url: "https://www.geeksforgeeks.org/dijkstras-shortest-path-algorithm-greedy-algo-7/",
        title: "Dijkstra's Algorithm - GeeksforGeeks",
        domain: "geeksforgeeks.org",
        timeSpent: 1800, // 30m
        timestamp: dayBeforeBase + (15 * 60 * 60 * 1000), // 3:00 PM
        classification: { type: 'study', subject: 'DSA', distraction_category: null, reason: 'Always productive site' }
      },
      {
        id: genId(),
        url: "https://stackoverflow.com/questions/3003",
        title: "DFS vs BFS traversal complexity - Stack Overflow",
        domain: "stackoverflow.com",
        timeSpent: 1080, // 18m
        timestamp: dayBeforeBase + (16 * 60 * 60 * 1000), // 4:00 PM
        classification: { type: 'study', subject: 'DSA', distraction_category: null, reason: 'Always productive' }
      },
      {
        id: genId(),
        url: "https://www.youtube.com/watch?v=ent3",
        title: "Top 10 Minecraft Secrets You Did Not Know",
        domain: "youtube.com",
        timeSpent: 1200, // 20m
        timestamp: dayBeforeBase + (21 * 60 * 60 * 1000), // 9:00 PM
        classification: { type: 'distraction', subject: null, distraction_category: 'Entertainment', reason: 'YouTube entertainment content' }
      }
    );

    // Save to storage
    await chrome.storage.local.set({
      sessions: mockSessions,
      demoModeActive: true,
      subjects: "DSA, OS, Networks"
    });

    // Refresh dashboard view
    loadDataAndRender();
  }
});

// Run rendering on DOM load
document.addEventListener('DOMContentLoaded', () => {
  loadDataAndRender();
  
  // Set up auto-refresh every 30 seconds
  setInterval(loadDataAndRender, 30000);
});
