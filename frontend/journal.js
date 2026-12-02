let currentEntry = null;
let entries = [];

document.addEventListener('DOMContentLoaded', () => {
    // Check authentication
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/index.html';
        return;
    }

    // Initialize event listeners
    initializeEventListeners();
    
    // Load entries
    loadEntries();
    
    // Load writing prompts
    loadWritingPrompts();

    // Setup logout
    document.getElementById('logout-btn').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = '/index.html';
    });
});

function initializeEventListeners() {
    // New entry button
    document.getElementById('new-entry-btn').addEventListener('click', createNewEntry);
    document.getElementById('create-first-entry').addEventListener('click', createNewEntry);
    
    // Save button
    document.getElementById('save-btn').addEventListener('click', saveEntry);
    
    // Delete button
    document.getElementById('delete-btn').addEventListener('click', () => {
        document.getElementById('delete-modal').classList.remove('hidden');
    });
    
    // Delete modal buttons
    document.getElementById('cancel-delete').addEventListener('click', () => {
        document.getElementById('delete-modal').classList.add('hidden');
    });
    
    document.getElementById('confirm-delete').addEventListener('click', deleteEntry);
    
    // Search and filter
    document.getElementById('search-entries').addEventListener('input', filterEntries);
    document.getElementById('mood-filter').addEventListener('change', filterEntries);
}

async function loadEntries() {
    try {
        const response = await fetch('http://localhost:3000/api/journal', {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });
        
        if (!response.ok) throw new Error('Failed to fetch entries');
        
        entries = await response.json();
        displayEntries(entries);
    } catch (error) {
        console.error('Error loading entries:', error);
        alert('Error loading journal entries');
    }
}

function displayEntries(entriesToShow) {
    const entriesList = document.getElementById('entries-list');
    entriesList.innerHTML = '';
    
    if (entriesToShow.length === 0) {
        entriesList.innerHTML = `
            <div class="entry-card">
                <p>No entries found</p>
            </div>
        `;
        return;
    }
    
    entriesToShow.forEach(entry => {
        const date = new Date(entry.created_at).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
        
        const card = document.createElement('div');
        card.className = `entry-card ${currentEntry?.id === entry.id ? 'active' : ''}`;
        card.innerHTML = `
            <div class="entry-card-header">
                <span class="entry-date">${date}</span>
                <span class="entry-mood">${getMoodEmoji(entry.sentiment_score)}</span>
            </div>
            <div class="entry-preview">${entry.content.substring(0, 100)}${entry.content.length > 100 ? '...' : ''}</div>
        `;
        
        card.addEventListener('click', () => loadEntry(entry));
        entriesList.appendChild(card);
    });
}

function getMoodEmoji(score) {
    if (score >= 0.7) return '😊';
    if (score >= 0.4) return '😐';
    return '😔';
}

function filterEntries() {
    const searchTerm = document.getElementById('search-entries').value.toLowerCase();
    const moodFilter = document.getElementById('mood-filter').value;
    
    let filteredEntries = entries.filter(entry => {
        const matchesSearch = entry.content.toLowerCase().includes(searchTerm);
        
        if (!moodFilter) return matchesSearch;
        
        const sentiment = entry.sentiment_score;
        const matchesMood = 
            (moodFilter === 'positive' && sentiment >= 0.7) ||
            (moodFilter === 'neutral' && sentiment >= 0.4 && sentiment < 0.7) ||
            (moodFilter === 'negative' && sentiment < 0.4);
            
        return matchesSearch && matchesMood;
    });
    
    displayEntries(filteredEntries);
}

async function loadEntry(entry) {
    currentEntry = entry;
    
    document.getElementById('empty-state').classList.add('hidden');
    document.getElementById('editor-content').classList.remove('hidden');
    
    const date = new Date(entry.created_at).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
    
    document.getElementById('entry-date').textContent = date;
    document.getElementById('entry-content').value = entry.content;
    
    displayAIAnalysis(entry);
    displayEntries(entries); // Refresh list to update active state
}

function createNewEntry() {
    currentEntry = null;
    
    document.getElementById('empty-state').classList.add('hidden');
    document.getElementById('editor-content').classList.remove('hidden');
    
    const today = new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
    
    document.getElementById('entry-date').textContent = `${today} (New Entry)`;
    document.getElementById('entry-content').value = '';
    document.getElementById('ai-analysis').classList.add('hidden');
}

async function saveEntry() {
    const content = document.getElementById('entry-content').value.trim();
    
    if (!content) {
        alert('Please write something before saving');
        return;
    }
    
    await withLoading(async () => {
        const response = await fetch('http://localhost:3000/api/journal', {
            method: currentEntry ? 'PUT' : 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                id: currentEntry?.id,
                content
            })
        });
        
        if (!response.ok) throw new Error('Failed to save entry');
        
        const savedEntry = await response.json();
        
        if (currentEntry) {
            const index = entries.findIndex(e => e.id === currentEntry.id);
            entries[index] = savedEntry;
        } else {
            entries.unshift(savedEntry);
        }
        
        currentEntry = savedEntry;
        displayEntries(entries);
        displayAIAnalysis(savedEntry);
        
        alert('Entry saved successfully!');
    });
}

async function deleteEntry() {
    if (!currentEntry) return;
    
    await withLoading(async () => {
        const response = await fetch(`http://localhost:3000/api/journal/${currentEntry.id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });
        
        if (!response.ok) throw new Error('Failed to delete entry');
        
        entries = entries.filter(e => e.id !== currentEntry.id);
        document.getElementById('delete-modal').classList.add('hidden');
        
        // Show empty state
        document.getElementById('editor-content').classList.add('hidden');
        document.getElementById('empty-state').classList.remove('hidden');
        
        currentEntry = null;
        displayEntries(entries);
        
        alert('Entry deleted successfully');
    });
}

function displayAIAnalysis(entry) {
    const aiAnalysis = document.getElementById('ai-analysis');
    aiAnalysis.classList.remove('hidden');
    
    // Display mood emoji
    document.getElementById('mood-emoji').textContent = getMoodEmoji(entry.sentiment_score);
    
    // Display recommendations
    const recommendationsList = document.getElementById('recommendations-list');
    const recommendations = Array.isArray(entry.recommendations) 
        ? entry.recommendations 
        : (typeof entry.recommendations === 'string' 
            ? JSON.parse(entry.recommendations) 
            : ["Take some time to reflect on your feelings"]);

    recommendationsList.innerHTML = recommendations
        .map(rec => `<li>${rec}</li>`)
        .join('');
}

function loadWritingPrompts() {
    const prompts = [
        "What made you smile today?",
        "What's something challenging you're dealing with?",
        "What are you grateful for right now?",
        "Describe your current mood and what led to it",
      
    ];
    
    const carousel = document.getElementById('prompts-carousel');
    prompts.forEach(prompt => {
        const promptCard = document.createElement('div');
        promptCard.className = 'prompt-card';
        promptCard.textContent = prompt;
        promptCard.addEventListener('click', () => {
            document.getElementById('entry-content').value += `\n\n${prompt}\n`;
        });
        carousel.appendChild(promptCard);
    });
}