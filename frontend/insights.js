document.addEventListener('DOMContentLoaded', () => {
    // Check authentication
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/index.html';
        return;
    }

    // Initialize charts and data
    initializeCharts();
    loadInsightsData();
    
    // Setup event listeners
    setupEventListeners();
});

function setupEventListeners() {
    // Time range buttons
    document.querySelectorAll('.time-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelector('.time-btn.active').classList.remove('active');
            btn.classList.add('active');
            loadInsightsData(btn.dataset.range);
        });
    });

    // Export button
    document.getElementById('export-btn').addEventListener('click', () => {
        document.getElementById('export-modal').classList.remove('hidden');
    });

    // Export modal buttons
    document.getElementById('cancel-export').addEventListener('click', () => {
        document.getElementById('export-modal').classList.add('hidden');
    });

    document.getElementById('confirm-export').addEventListener('click', exportData);

    // Logout button
    document.getElementById('logout-btn').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = '/index.html';
    });
}

async function loadInsightsData(timeRange = 'week') {
    await withLoading(async () => {
        const response = await fetch(`http://localhost:3000/api/insights?timeRange=${timeRange}`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });

        if (!response.ok) throw new Error('Failed to fetch insights');

        const data = await response.json();
        updateDashboard(data);
    });
}

function updateDashboard(data) {
    // Update summary cards
    document.getElementById('total-entries').textContent = data.totalEntries;
    document.getElementById('current-streak').textContent = `${data.currentStreak} days`;
    document.getElementById('longest-streak').textContent = data.longestStreak;
    document.getElementById('average-mood').textContent = getMoodEmoji(data.averageMood);
    document.getElementById('best-time').textContent = data.bestWritingTime;

    // Update charts
    updateMoodTrendChart(data.moodTrends);
    updateEmotionChart(data.emotionDistribution);
    updateWritingPatternChart(data.writingPatterns);

    // Update themes
    updateThemesCloud(data.commonThemes);

    // Update triggers
    updateTriggersList(data.emotionalTriggers);

    // Update recommendations
    updateRecommendations(data.recommendations);
}

function getMoodEmoji(score) {
    if (score >= 0.7) return '😊';
    if (score >= 0.4) return '😐';
    return '😔';
}

function initializeCharts() {
    // Mood Trend Chart
    const moodCtx = document.getElementById('moodTrendChart').getContext('2d');
    window.moodTrendChart = new Chart(moodCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Mood Score',
                data: [],
                borderColor: '#764ba2',
                tension: 0.4,
                fill: true,
                backgroundColor: 'rgba(118, 75, 162, 0.1)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    max: 1,
                    ticks: {
                        callback: value => {
                            if (value === 1) return '😊';
                            if (value === 0.5) return '😐';
                            if (value === 0) return '😔';
                            return '';
                        }
                    }
                }
            },
            plugins: {
                legend: {
                    display: false
                }
            }
        }
    });

    // Emotion Distribution Chart
    const emotionCtx = document.getElementById('emotionChart').getContext('2d');
    window.emotionChart = new Chart(emotionCtx, {
        type: 'doughnut',
        data: {
            labels: [],
            datasets: [{
                data: [],
                backgroundColor: [
                    '#FF6384',
                    '#36A2EB',
                    '#FFCE56',
                    '#4BC0C0',
                    '#9966FF'
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right'
                }
            }
        }
    });

    // Writing Pattern Chart
    const patternCtx = document.getElementById('writingPatternChart').getContext('2d');
    window.writingPatternChart = new Chart(patternCtx, {
        type: 'bar',
        data: {
            labels: ['Morning', 'Afternoon', 'Evening', 'Night'],
            datasets: [{
                label: 'Entries',
                data: [],
                backgroundColor: '#764ba2'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            }
        }
    });
}

function updateMoodTrendChart(data) {
    window.moodTrendChart.data.labels = data.dates;
    window.moodTrendChart.data.datasets[0].data = data.scores;
    window.moodTrendChart.update();
}

function updateEmotionChart(data) {
    window.emotionChart.data.labels = Object.keys(data);
    window.emotionChart.data.datasets[0].data = Object.values(data);
    window.emotionChart.update();
}

function updateWritingPatternChart(data) {
    window.writingPatternChart.data.datasets[0].data = data;
    window.writingPatternChart.update();
}

function updateThemesCloud(themes) {
    const cloudContainer = document.getElementById('themes-cloud');
    cloudContainer.innerHTML = '';

    themes.forEach(theme => {
        const tag = document.createElement('div');
        tag.className = 'theme-tag';
        tag.style.fontSize = `${14 + (theme.frequency * 2)}px`;
        tag.textContent = theme.name;
        cloudContainer.appendChild(tag);
    });
}

function updateTriggersList(triggers) {
    const triggersList = document.getElementById('triggers-list');
    triggersList.innerHTML = '';

    triggers.forEach(trigger => {
        const triggerElement = document.createElement('div');
        triggerElement.className = 'trigger-item';
        triggerElement.innerHTML = `
            <div class="trigger-icon">
                <i class="fas ${getTriggerIcon(trigger.type)}"></i>
            </div>
            <div>
                <strong>${trigger.name}</strong>
                <p>${trigger.description}</p>
            </div>
        `;
        triggersList.appendChild(triggerElement);
    });
}

function getTriggerIcon(type) {
    const icons = {
        'stress': 'fa-bolt',
        'anxiety': 'fa-wind',
        'happiness': 'fa-sun',
        'sadness': 'fa-cloud',
        'anger': 'fa-fire'
    };
    return icons[type] || 'fa-star';
}

function updateRecommendations(recommendations) {
    const recommendationsGrid = document.getElementById('recommendations-grid');
    recommendationsGrid.innerHTML = '';

    recommendations.forEach(rec => {
        const recElement = document.createElement('div');
        recElement.className = 'recommendation-card';
        recElement.innerHTML = `
            <h4>${rec.title}</h4>
            <p>${rec.description}</p>
        `;
        recommendationsGrid.appendChild(recElement);
    });
}

async function exportData() {
    const format = document.getElementById('export-format').value;
    const options = Array.from(document.querySelectorAll('.export-options input:checked'))
        .map(input => input.parentElement.textContent.trim());

    await withLoading(async () => {
        const response = await fetch('http://localhost:3000/api/export', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ format, options })
        });

        if (!response.ok) throw new Error('Export failed');

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mindjournal-export.${format}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        document.getElementById('export-modal').classList.add('hidden');
    });
}