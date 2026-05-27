var currentHours = 24;
var totalCount = 0;

function setFilter(hours) {
  currentHours = hours;
  var btns = document.querySelectorAll('.filter-btn');
  for (var i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', Number(btns[i].dataset.hours) === hours);
  }
  fetchData(hours);
}

function fetchData(hours) {
  document.getElementById('subtitle').textContent = 'Loading data...';
  document.getElementById('content').innerHTML = 
    '<div class="state-container">' +
    '<div class="state-icon">&#x23F3;</div>' +
    '<div class="state-title">Fetching logs...</div>' +
    '<div class="state-subtitle">Retrieving ' + (hours <= 24 ? '24h' : hours <= 168 ? '7d' : '30d') + ' history</div>' +
    '</div>';

  fetch('/api/modlog?hours=' + hours)
    .then(function(res) {
      if (!res.ok) {
        return res.json().then(function(errData) {
          // Successfully parsed error JSON
          throw new Error(errData.error || ('HTTP ' + res.status));
        }).catch(function(err) {
          // If the error we caught was the one we just threw, rethrow it
          if (err && err.message && err.message !== 'Unexpected end of JSON input') {
            throw err;
          }
          // Otherwise it was a JSON parsing error
          throw new Error('HTTP ' + res.status);
        });
      }
      return res.json();
    })
    .then(function(data) {
      // Data fetched successfully, meaning the user is an authorized moderator.
      // Reveal the secure interface elements.
      document.getElementById('secure-ui').style.display = 'block';
      document.getElementById('secure-footer').style.display = 'block';

      var entries = data.entries || [];
      totalCount = data.total || entries.length;
      
      if (entries.length === 0) {
        var label = hours <= 24 ? '24h' : hours <= 168 ? '7d' : '30d';
        showEmpty('No mod actions in the last ' + label + '.');
        document.getElementById('subtitle').textContent = '0 actions (' + totalCount + ' total)';
        return;
      }
      
      renderTable(entries);
    })
    .catch(function(err) {
      var msg = err.message;
      if (msg.indexOf('🔒') !== -1) {
        showError(msg);
      } else {
        showError('Failed to fetch data: ' + msg);
      }
    });
}

function renderTable(entries) {
  var label = currentHours <= 24 ? '24h' : currentHours <= 168 ? '7d' : '30d';
  document.getElementById('subtitle').textContent =
    entries.length + ' action(s) in the last ' + label + ' \u00b7 ' + totalCount + ' total';

  var html = '<div class="table-wrapper"><table class="log-table">' +
    '<thead><tr><th>Time</th><th>Moderator</th><th>Action</th><th>Details</th></tr></thead><tbody>';

  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    // With dynamic fetching, field names are the full uncompressed names
    var action = (e.actionType || '').replace(/_/g, ' ');
    var mod = escapeHtml(e.modUsername || 'unknown');
    var details = escapeHtml(e.reason || '');

    html += '<tr>' +
      '<td>' + formatTime(e.timestamp) + '</td>' +
      '<td><span class="mod-name">u/' + mod + '</span></td>' +
      '<td><span class="action-badge">' + escapeHtml(action) + '</span></td>' +
      '<td class="details-cell" title="' + details + '">' + details + '</td>' +
      '</tr>';
  }

  html += '</tbody></table></div>';
  document.getElementById('content').innerHTML = html;
}

function showEmpty(msg) {
  document.getElementById('content').innerHTML =
    '<div class="state-container">' +
    '<div class="state-icon">&#x1F4ED;</div>' +
    '<div class="state-title">' + escapeHtml(msg) + '</div>' +
    '<div class="state-subtitle">Actions appear here as moderators use the toolkit.</div>' +
    '</div>';
}

function showError(msg) {
  var isLocked = msg.indexOf('[ACCESS_DENIED]') !== -1;
  var icon = isLocked ? '&#x1F512;' : '&#x26A0;&#xFE0F;'; // Lock or Warning
  var cleanMsg = msg.replace('[ACCESS_DENIED]', '').trim();

  document.getElementById('content').innerHTML =
    '<div class="state-container" ' + (isLocked ? 'style="padding-top: 120px;"' : '') + '>' +
    '<div class="state-icon" ' + (isLocked ? 'style="font-size: 72px; margin-bottom: 24px;"' : '') + '>' + icon + '</div>' +
    '<div class="state-title error-text" style="color: ' + (isLocked ? 'var(--text); font-size: 22px;' : 'var(--error)') + '">' + escapeHtml(cleanMsg) + '</div>' +
    (isLocked ? '<div class="state-subtitle" style="margin-top: 12px; font-size: 14px;">If you believe this is a mistake, contact the subreddit administrators.</div>' : '') +
    '</div>';
  
  var subtitleEl = document.getElementById('subtitle');
  if (subtitleEl) subtitleEl.textContent = '';
}

function escapeHtml(str) {
  var div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatTime(timestamp) {
  var d = new Date(timestamp);
  var diffMs = Date.now() - d;
  var diffMins = Math.floor(diffMs / 60000);
  var diffHours = Math.floor(diffMs / 3600000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return diffMins + 'm ago';
  if (diffHours < 24) return diffHours + 'h ago';
  return d.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });
}

// Try to initialize only when devvit is ready to inject the fetch token
function tryInit() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.devvit && globalThis.devvit.context) {
      // Platform is ready, we can use the injected fetch() safely
      fetchData(currentHours);
    } else {
      setTimeout(tryInit, 100); // Wait for Devvit to inject context
    }
  } catch (err) {
    showError('Init error: ' + err.message);
  }
}

// Attach event listeners safely
function attachListeners() {
  var btns = document.querySelectorAll('.filter-btn');
  for (var i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', function() {
      setFilter(Number(this.dataset.hours));
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', attachListeners);
} else {
  attachListeners();
}

tryInit();
