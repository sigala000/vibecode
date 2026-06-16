// State Management
let notesData = [];
let activeCategory = 'all';
let searchQuery = '';
let currentSort = 'desc';

// DOM Elements
const feedSkeleton = document.getElementById('feed-skeleton');
const feedContent = document.getElementById('feed-content');
const feedEmptyState = document.getElementById('feed-empty-state');
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = refreshBtn.querySelector('.spinner-icon');
const lastUpdatedTime = document.getElementById('last-updated-time');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const searchInput = document.getElementById('search-input');
const categoryFilters = document.getElementById('category-filters');
const sortSelect = document.getElementById('sort-select');
const clearFiltersBtn = document.getElementById('clear-filters-btn');

// Stats Elements
const statsTotalDays = document.getElementById('stats-total-days');
const statsTotalUpdates = document.getElementById('stats-total-updates');
const countAll = document.getElementById('count-all');
const countFeature = document.getElementById('count-feature');
const countIssue = document.getElementById('count-issue');
const countDeprecation = document.getElementById('count-deprecation');
const countUpdate = document.getElementById('count-update');

// Dialog Elements
const tweetDialog = document.getElementById('tweet-dialog');
const previewDate = document.getElementById('preview-date');
const previewType = document.getElementById('preview-type');
const previewContentText = document.getElementById('preview-content-text');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const shareTweetBtn = document.getElementById('share-tweet-btn');

// Initial Setup
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  fetchNotes();
  setupEventListeners();
});

// Theme Logic
function initTheme() {
  const savedTheme = localStorage.getItem('theme');
  if (savedTheme) {
    document.documentElement.setAttribute('data-theme', savedTheme);
  } else {
    // Check system preference
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = prefersDark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
  }
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme');
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);
  showToast(`Switched to ${newTheme} mode`, 'success');
}

// Fetch Notes from Backend API
async function fetchNotes(bypassCache = false) {
  setLoadingState(true);
  try {
    const url = `/api/notes${bypassCache ? '?refresh=true' : ''}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    
    notesData = data.notes || [];
    
    // Format and show last fetched time
    const fetchTime = new Date(data.last_fetched * 1000);
    lastUpdatedTime.textContent = `Last checked: ${fetchTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    
    // Update dashboard
    renderFeed();
    updateStatsAndCounts();
    
    if (bypassCache) {
      showToast('Release notes successfully updated!', 'success');
    }
  } catch (error) {
    console.error('Failed to fetch release notes:', error);
    showToast('Failed to retrieve release notes. Serving cached data if available.', 'error');
    if (notesData.length === 0) {
      showEmptyState(true);
    }
  } finally {
    setLoadingState(false);
  }
}

// UI States
function setLoadingState(isLoading) {
  if (isLoading) {
    refreshBtn.disabled = true;
    refreshIcon.classList.add('spinning');
    feedSkeleton.style.display = 'block';
    feedContent.style.display = 'none';
    feedEmptyState.style.display = 'none';
  } else {
    refreshBtn.disabled = false;
    refreshIcon.classList.remove('spinning');
    feedSkeleton.style.display = 'none';
  }
}

function showEmptyState(isEmpty) {
  if (isEmpty) {
    feedContent.style.display = 'none';
    feedEmptyState.style.display = 'flex';
  } else {
    feedContent.style.display = 'block';
    feedEmptyState.style.display = 'none';
  }
}

// Statistics and Filter Counts
function updateStatsAndCounts() {
  statsTotalDays.textContent = notesData.length;
  
  let totalUpdates = 0;
  let counts = { 'Feature': 0, 'Issue': 0, 'Deprecation': 0, 'Update': 0 };
  
  notesData.forEach(entry => {
    entry.updates.forEach(u => {
      totalUpdates++;
      // Map other types into "Update" category or standard ones
      const category = ['Feature', 'Issue', 'Deprecation', 'Update'].includes(u.type) ? u.type : 'Update';
      counts[category] = (counts[category] || 0) + 1;
    });
  });
  
  statsTotalUpdates.textContent = totalUpdates;
  countAll.textContent = totalUpdates;
  countFeature.textContent = counts['Feature'];
  countIssue.textContent = counts['Issue'];
  countDeprecation.textContent = counts['Deprecation'];
  countUpdate.textContent = counts['Update'];
}

// Render Feed Content
function renderFeed() {
  feedContent.innerHTML = '';
  
  // Sort date entries
  const sortedEntries = [...notesData].sort((a, b) => {
    const dateA = new Date(a.date);
    const dateB = new Date(b.date);
    return currentSort === 'desc' ? dateB - dateA : dateA - dateB;
  });
  
  let matchesFound = 0;
  let cardIndex = 0; // for stagger delay animation
  
  sortedEntries.forEach(entry => {
    // Filter updates inside the entry
    const filteredUpdates = entry.updates.filter(update => {
      const categoryMatch = activeCategory === 'all' || 
                            update.type === activeCategory || 
                            (activeCategory === 'Update' && !['Feature', 'Issue', 'Deprecation'].includes(update.type));
      
      const searchMatch = !searchQuery || 
                          update.text.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          update.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          entry.date.toLowerCase().includes(searchQuery.toLowerCase());
                          
      return categoryMatch && searchMatch;
    });
    
    if (filteredUpdates.length > 0) {
      matchesFound += filteredUpdates.length;
      
      // Create Date Group Element
      const dateGroup = document.createElement('article');
      dateGroup.className = 'date-group';
      
      const dateColumn = document.createElement('div');
      dateColumn.className = 'date-column';
      dateColumn.innerHTML = `
        <div class="date-sticky-wrapper">
          <div class="date-line-dot"></div>
          <h3>${entry.date}</h3>
        </div>
      `;
      
      const updatesColumn = document.createElement('div');
      updatesColumn.className = 'updates-column';
      
      filteredUpdates.forEach(update => {
        const updateCard = document.createElement('div');
        updateCard.className = 'update-card';
        // Apply stagger delay
        updateCard.style.animation = `toast-in 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards`;
        updateCard.style.animationDelay = `${cardIndex * 0.05}s`;
        updateCard.style.opacity = '0'; // start hidden for animation
        cardIndex++;
        
        const typeClass = update.type.toLowerCase();
        
        // Build card HTML safely
        updateCard.innerHTML = `
          <header class="update-card-header">
            <span class="type-badge ${typeClass}">${update.type}</span>
          </header>
          <div class="update-card-content">
            ${update.html}
          </div>
          <footer class="update-card-footer">
            <button class="btn-card-action share-tweet-btn" aria-label="Tweet about this ${update.type}">
              <svg class="icon x-logo" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
              </svg>
              <span>Tweet</span>
            </button>
          </footer>
        `;
        
        // Add event listener to Tweet button
        const tweetBtn = updateCard.querySelector('.share-tweet-btn');
        tweetBtn.addEventListener('click', () => {
          openTweetComposer(entry.date, update, entry.link);
        });
        
        updatesColumn.appendChild(updateCard);
      });
      
      dateGroup.appendChild(dateColumn);
      dateGroup.appendChild(updatesColumn);
      feedContent.appendChild(dateGroup);
    }
  });
  
  showEmptyState(matchesFound === 0);
  if (matchesFound > 0) {
    feedContent.style.display = 'block';
  }
}

// Tweet Composer Logic
function openTweetComposer(date, update, link) {
  previewDate.textContent = date;
  previewType.textContent = update.type;
  previewType.className = `type-badge-preview ${update.type.toLowerCase()}`;
  previewContentText.textContent = update.text;
  
  // X Twitter Intent character limits and URL rules:
  // Twitter counts any URL as exactly 23 characters.
  const targetLink = link || "https://cloud.google.com/bigquery/docs/release-notes";
  const hashtag = " #BigQuery #GoogleCloud";
  const prefix = `BigQuery Release (${date}) - [${update.type}]: `;
  
  // Calculate max length for snippet:
  // 280 (total limit) - prefix - hashtags - 23 (for link) - 2 (spaces)
  const prefixLen = prefix.length;
  const tagLen = hashtag.length;
  const linkSpaceLen = 24; // 23 chars for link + spaces
  const maxSnippetLen = 280 - prefixLen - tagLen - linkSpaceLen;
  
  let snippet = update.text;
  if (snippet.length > maxSnippetLen) {
    snippet = snippet.substring(0, maxSnippetLen - 3) + "...";
  }
  
  // Set initial text
  tweetTextarea.value = `${prefix}${snippet}${hashtag} ${targetLink}`;
  updateCharCount();
  
  // Open dialog modal natively
  tweetDialog.showModal();
}

// Accurate Character Counter following X/Twitter Link length calculation rules
function getTweetLength(text) {
  // Regex to match URLs
  const urlRegex = /https?:\/\/[^\s]+/g;
  let urlCount = 0;
  let urlLengthSum = 0;
  let match;
  
  while ((match = urlRegex.exec(text)) !== null) {
    urlCount++;
    urlLengthSum += match[0].length;
  }
  
  // Subtract the actual URL characters and add 23 for each URL
  const baseLength = text.length - urlLengthSum;
  return baseLength + (urlCount * 23);
}

function updateCharCount() {
  const text = tweetTextarea.value;
  const count = getTweetLength(text);
  
  charCounter.textContent = `${count} / 280`;
  
  // Apply visual indicators for length states
  charCounter.className = 'char-counter';
  shareTweetBtn.disabled = false;
  
  if (count > 280) {
    charCounter.classList.add('error');
    shareTweetBtn.disabled = true;
  } else if (count > 250) {
    charCounter.classList.add('warning');
  }
}

// Setup Dialog Backdrop Close on click outside
tweetDialog.addEventListener('click', (e) => {
  const dialogDimensions = tweetDialog.getBoundingClientRect();
  if (
    e.clientX < dialogDimensions.left ||
    e.clientX > dialogDimensions.right ||
    e.clientY < dialogDimensions.top ||
    e.clientY > dialogDimensions.bottom
  ) {
    tweetDialog.close();
  }
});

// Event Listeners
function setupEventListeners() {
  // Refresh button
  refreshBtn.addEventListener('click', () => fetchNotes(true));
  
  // Theme toggle button
  themeToggleBtn.addEventListener('click', toggleTheme);
  
  // Search input live-filtering
  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderFeed();
  });
  
  // Category badge filters selection
  categoryFilters.addEventListener('click', (e) => {
    const badge = e.target.closest('.badge-filter');
    if (!badge) return;
    
    // Toggle active class
    categoryFilters.querySelectorAll('.badge-filter').forEach(btn => btn.classList.remove('active'));
    badge.classList.add('active');
    
    activeCategory = badge.getAttribute('data-category');
    renderFeed();
  });
  
  // Sorting select dropdown
  sortSelect.addEventListener('change', (e) => {
    currentSort = e.target.value;
    renderFeed();
  });
  
  // Clear filters button
  clearFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    
    categoryFilters.querySelectorAll('.badge-filter').forEach(btn => btn.classList.remove('active'));
    categoryFilters.querySelector('[data-category="all"]').classList.add('active');
    activeCategory = 'all';
    
    renderFeed();
  });
  
  // Tweet composer text length validation
  tweetTextarea.addEventListener('input', updateCharCount);
  
  // Share Tweet action button
  shareTweetBtn.addEventListener('click', () => {
    const text = tweetTextarea.value;
    const shareUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    tweetDialog.close();
    showToast('Redirected to X (Twitter) composer', 'success');
  });
}

// Toast Alert System
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const icon = type === 'success' ? '✓' : '⚠';
  toast.innerHTML = `
    <span aria-hidden="true" style="font-weight: 700; font-size: 1.15rem;">${icon}</span>
    <span>${message}</span>
  `;
  
  container.appendChild(toast);
  
  // Auto remove toast
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 350);
  }, 4000);
}
