// server.js
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const OpenAIService = require('./AI-service');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'fc95c2da1a6d2020981939743cecf25bbb3d5b07174f8c5ac24cdb00f82871691e38092084627a6fa89fa5276883015dbc118e8fb442e6cce054412b02b28b7b'; 

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// Database setup
const db = new sqlite3.Database('mindjournal.db', (err) => {
    if (err) {
        console.error('Error connecting to database:', err);
    } else {
        console.log('Connected to SQLite database');
        initializeDatabase();
    }
});

// Initialize database tables
function initializeDatabase() {
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS journal_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            content TEXT NOT NULL,
            sentiment_score REAL,
            emotion_analysis TEXT,
            recommendations TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS insights (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            type TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS themes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            entry_id INTEGER,
            name TEXT NOT NULL,
            relevance REAL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id),
            FOREIGN KEY (entry_id) REFERENCES journal_entries (id)
        )
    `);

    // Triggers table
    db.run(`
        CREATE TABLE IF NOT EXISTS triggers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            entry_id INTEGER,
            type TEXT NOT NULL,
            description TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id),
            FOREIGN KEY (entry_id) REFERENCES journal_entries (id)
        )
    `);
}

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ message: 'Authentication token required' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ message: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
};

// Auth Routes
app.post('/api/signup', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        // Check if user already exists
        db.get('SELECT id FROM users WHERE email = ?', [email], async (err, row) => {
            if (err) {
                return res.status(500).json({ message: 'Database error' });
            }
            if (row) {
                return res.status(400).json({ message: 'Email already registered' });
            }

            // Hash password
            const hashedPassword = await bcrypt.hash(password, 10);

            // Insert new user
            db.run(
                'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
                [name, email, hashedPassword],
                function(err) {
                    if (err) {
                        return res.status(500).json({ message: 'Error creating user' });
                    }
                    res.status(201).json({ message: 'User created successfully' });
                }
            );
        });
    } catch (error) {
        console.error('Signup error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
            if (err) {
                return res.status(500).json({ message: 'Database error' });
            }
            if (!user) {
                return res.status(401).json({ message: 'Invalid email or password' });
            }

            const validPassword = await bcrypt.compare(password, user.password);
            if (!validPassword) {
                return res.status(401).json({ message: 'Invalid email or password' });
            }

            const token = jwt.sign(
                { userId: user.id, email: user.email },
                JWT_SECRET,
                { expiresIn: '24h' }
            );

            res.json({
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email
                }
            });
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// Protected Routes
app.post('/api/journal', authenticateToken, async (req, res) => {
    try {
        const { content } = req.body;
        const userId = req.user.userId;

        // Default analysis structure
        const defaultAnalysis = {
            sentiment_score: 0.5,
            emotion_analysis: {
                primary_emotion: 'neutral'
            },
            recommendations: [
                "Take some time to reflect on your feelings",
                "Consider what triggered these emotions",
                "Practice self-care activities"
            ]
        };

        try {
            // Attempt OpenAI analysis
            const analysis = await OpenAIService.analyzeJournalEntry(content);
            
            // Ensure the analysis objects are properly stringified before saving
            const emotionAnalysis = JSON.stringify(
                analysis.emotion_analysis || defaultAnalysis.emotion_analysis
            );
            const recommendations = JSON.stringify(
                Array.isArray(analysis.recommendations) ? 
                    analysis.recommendations : 
                    defaultAnalysis.recommendations
            );

            db.run(
                `INSERT INTO journal_entries 
                (user_id, content, sentiment_score, emotion_analysis, recommendations) 
                VALUES (?, ?, ?, ?, ?)`,
                [
                    userId,
                    content,
                    analysis.sentiment_score || defaultAnalysis.sentiment_score,
                    emotionAnalysis,
                    recommendations
                ],
                function(err) {
                    if (err) {
                        console.error('Database error:', err);
                        return res.status(500).json({ message: 'Error saving journal entry' });
                    }

                    res.status(201).json({
                        message: 'Journal entry saved successfully',
                        entryId: this.lastID,
                        analysis: {
                            sentiment_score: analysis.sentiment_score || defaultAnalysis.sentiment_score,
                            emotion_analysis: JSON.parse(emotionAnalysis),
                            recommendations: JSON.parse(recommendations)
                        }
                    });
                }
            );

        } catch (analysisError) {
            console.error('Analysis error:', analysisError);
            
            // Use default analysis if OpenAI fails
            const emotionAnalysis = JSON.stringify(defaultAnalysis.emotion_analysis);
            const recommendations = JSON.stringify(defaultAnalysis.recommendations);
            
            db.run(
                `INSERT INTO journal_entries 
                (user_id, content, sentiment_score, emotion_analysis, recommendations) 
                VALUES (?, ?, ?, ?, ?)`,
                [
                    userId,
                    content,
                    defaultAnalysis.sentiment_score,
                    emotionAnalysis,
                    recommendations
                ],
                function(err) {
                    if (err) {
                        console.error('Database error:', err);
                        return res.status(500).json({ message: 'Error saving journal entry' });
                    }

                    res.status(201).json({
                        message: 'Journal entry saved successfully (with default analysis)',
                        entryId: this.lastID,
                        analysis: defaultAnalysis
                    });
                }
            );
        }
    } catch (error) {
        console.error('Server error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// Modified journal entry route handler
app.get('/api/journal', authenticateToken, (req, res) => {
    const userId = req.user.userId;
    
    db.all(
        'SELECT * FROM journal_entries WHERE user_id = ? ORDER BY created_at DESC',
        [userId],
        (err, entries) => {
            if (err) {
                console.error('Database error:', err);
                return res.status(500).json({ message: 'Error fetching journal entries' });
            }

            // Process each entry with safe parsing
            const safeEntries = entries.map(entry => {
                try {
                    // Define default values
                    const defaultEmotionAnalysis = {
                        primary_emotion: 'neutral'
                    };
                    
                    const defaultRecommendations = [
                        "Take some time to reflect on your feelings",
                        "Consider what triggered these emotions",
                        "Practice self-care activities"
                    ];

                    // Ensure emotion_analysis is valid JSON before parsing
                    let parsedEmotionAnalysis;
                    try {
                        parsedEmotionAnalysis = typeof entry.emotion_analysis === 'string' ? 
                            JSON.parse(entry.emotion_analysis) : 
                            (entry.emotion_analysis || defaultEmotionAnalysis);
                    } catch {
                        console.warn(`Invalid emotion_analysis for entry ${entry.id}, using default`);
                        parsedEmotionAnalysis = defaultEmotionAnalysis;
                    }

                    // Ensure recommendations is valid JSON before parsing
                    let parsedRecommendations;
                    try {
                        parsedRecommendations = typeof entry.recommendations === 'string' ? 
                            JSON.parse(entry.recommendations) : 
                            (entry.recommendations || defaultRecommendations);
                    } catch {
                        console.warn(`Invalid recommendations for entry ${entry.id}, using default`);
                        parsedRecommendations = defaultRecommendations;
                    }

                    // Return processed entry with all fields properly formatted
                    return {
                        id: entry.id,
                        user_id: entry.user_id,
                        content: entry.content,
                        created_at: entry.created_at,
                        emotion_analysis: parsedEmotionAnalysis,
                        recommendations: Array.isArray(parsedRecommendations) ? 
                            parsedRecommendations : defaultRecommendations,
                        sentiment_score: parseFloat(entry.sentiment_score) || 0.5
                    };
                } catch (error) {
                    console.error(`Error processing entry ${entry.id}:`, error);
                    // Return entry with default values if processing fails
                    return {
                        id: entry.id,
                        user_id: entry.user_id,
                        content: entry.content || '',
                        created_at: entry.created_at,
                        emotion_analysis: {
                            primary_emotion: 'neutral'
                        },
                        recommendations: [
                            "Take some time to reflect on your feelings",
                            "Consider what triggered these emotions",
                            "Practice self-care activities"
                        ],
                        sentiment_score: 0.5
                    };
                }
            });

            res.json(safeEntries);
        }
    );
});

app.post('/api/journal', authenticateToken, async (req, res) => {
    try {
        const { content } = req.body;
        const userId = req.user.userId;

        // Default analysis structure
        const defaultAnalysis = {
            sentiment_score: 0.5,
            emotion_analysis: {
                primary_emotion: 'neutral'
            },
            recommendations: [
                "Take some time to reflect on your feelings",
                "Consider what triggered these emotions",
                "Practice self-care activities"
            ]
        };

        try {
            // Attempt OpenAI analysis
            const analysis = await OpenAIService.analyzeJournalEntry(content);
            
            // Ensure the analysis objects are properly stringified before saving
            const emotionAnalysis = JSON.stringify(
                analysis.emotion_analysis || defaultAnalysis.emotion_analysis
            );
            const recommendations = JSON.stringify(
                Array.isArray(analysis.recommendations) ? 
                    analysis.recommendations : 
                    defaultAnalysis.recommendations
            );

            db.run(
                `INSERT INTO journal_entries 
                (user_id, content, sentiment_score, emotion_analysis, recommendations) 
                VALUES (?, ?, ?, ?, ?)`,
                [
                    userId,
                    content,
                    analysis.sentiment_score || defaultAnalysis.sentiment_score,
                    emotionAnalysis,
                    recommendations
                ],
                function(err) {
                    if (err) {
                        console.error('Database error:', err);
                        return res.status(500).json({ message: 'Error saving journal entry' });
                    }

                    res.status(201).json({
                        message: 'Journal entry saved successfully',
                        entryId: this.lastID,
                        analysis: {
                            sentiment_score: analysis.sentiment_score || defaultAnalysis.sentiment_score,
                            emotion_analysis: JSON.parse(emotionAnalysis),
                            recommendations: JSON.parse(recommendations)
                        }
                    });
                }
            );

        } catch (analysisError) {
            console.error('Analysis error:', analysisError);
            
            // Use default analysis if OpenAI fails
            const emotionAnalysis = JSON.stringify(defaultAnalysis.emotion_analysis);
            const recommendations = JSON.stringify(defaultAnalysis.recommendations);
            
            db.run(
                `INSERT INTO journal_entries 
                (user_id, content, sentiment_score, emotion_analysis, recommendations) 
                VALUES (?, ?, ?, ?, ?)`,
                [
                    userId,
                    content,
                    defaultAnalysis.sentiment_score,
                    emotionAnalysis,
                    recommendations
                ],
                function(err) {
                    if (err) {
                        console.error('Database error:', err);
                        return res.status(500).json({ message: 'Error saving journal entry' });
                    }

                    res.status(201).json({
                        message: 'Journal entry saved successfully (with default analysis)',
                        entryId: this.lastID,
                        analysis: defaultAnalysis
                    });
                }
            );
        }
    } catch (error) {
        console.error('Server error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// Add this route to app.js
app.get('/api/insights', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.userId;
        const timeRange = req.query.timeRange || 'week';

        let dateFilter;
        switch(timeRange) {
            case 'week':
                dateFilter = "datetime('now', '-7 days')";
                break;
            case 'month':
                dateFilter = "datetime('now', '-30 days')";
                break;
            case 'year':
                dateFilter = "datetime('now', '-365 days')";
                break;
            default:
                dateFilter = "datetime('now', '-7 days')";
        }

        db.all(
            `SELECT id, content, sentiment_score, emotion_analysis, recommendations, created_at
             FROM journal_entries 
             WHERE user_id = ? AND created_at >= ${dateFilter}
             ORDER BY created_at DESC`,
            [userId],
            async (err, entries) => {
                if (err) {
                    console.error('Database error:', err);
                    return res.status(500).json({ message: 'Error fetching entries' });
                }

                // Process entries safely
                const processedEntries = entries.map(entry => {
                    try {
                        const defaultEmotionAnalysis = {
                            primary_emotion: 'neutral'
                        };

                        // Parse emotion_analysis safely
                        let emotionAnalysis;
                        try {
                            emotionAnalysis = entry.emotion_analysis ? 
                                (typeof entry.emotion_analysis === 'string' ? 
                                    JSON.parse(entry.emotion_analysis) : entry.emotion_analysis) :
                                defaultEmotionAnalysis;
                        } catch (e) {
                            emotionAnalysis = defaultEmotionAnalysis;
                        }

                        return {
                            id: entry.id,
                            content: entry.content,
                            created_at: entry.created_at,
                            sentiment_score: parseFloat(entry.sentiment_score) || 0.5,
                            emotion_analysis: emotionAnalysis
                        };
                    } catch (error) {
                        console.error(`Error processing entry ${entry.id}:`, error);
                        return null;
                    }
                }).filter(entry => entry !== null);

                try {
                    // Generate recommendations using OpenAI
                    const aiRecommendations = await OpenAIService.generateRecommendations(processedEntries);

                    // Calculate insights
                    const response = {
                        summary: {
                            totalEntries: processedEntries.length,
                            currentStreak: calculateStreak(processedEntries),
                            averageMood: calculateAverageMood(processedEntries),
                            bestWritingTime: findBestWritingTime(processedEntries)
                        },
                        moodTrends: generateMoodTrends(processedEntries),
                        emotionDistribution: calculateEmotionDistribution(processedEntries),
                        writingPatterns: calculateWritingPatterns(processedEntries),
                        commonThemes: extractCommonThemes(processedEntries),
                        emotionalTriggers: identifyEmotionalTriggers(processedEntries),
                        recommendations: aiRecommendations // Use AI-generated recommendations
                    };

                    res.json(response);
                } catch (aiError) {
                    console.error('Error generating AI recommendations:', aiError);
                    // Still return response but with default recommendations
                    const response = {
                        // ... other insights ...
                        recommendations: OpenAIService.getDefaultRecommendations()
                    };
                    res.json(response);
                }
            }
        );
    } catch (error) {
        console.error('Insights error:', error);
        res.status(500).json({ 
            message: 'Error generating insights',
            error: error.message 
        });
    }
});

// Helper functions for insights calculations
function calculateStreak(entries) {
    if (!entries.length) return 0;
    
    let streak = 0;
    const today = new Date().setHours(0, 0, 0, 0);
    let currentDate = new Date(today);
    
    for (const entry of entries) {
        const entryDate = new Date(entry.created_at).setHours(0, 0, 0, 0);
        if (entryDate === currentDate.getTime()) {
            streak++;
            currentDate.setDate(currentDate.getDate() - 1);
        } else {
            break;
        }
    }
    
    return streak;
}

function calculateAverageMood(entries) {
    if (!entries.length) return 0;
    const sum = entries.reduce((acc, entry) => acc + entry.sentiment_score, 0);
    return sum / entries.length;
}

function findBestWritingTime(entries) {
    const timeSlots = {
        morning: 0,
        afternoon: 0,
        evening: 0,
        night: 0
    };

    entries.forEach(entry => {
        const hour = new Date(entry.created_at).getHours();
        if (hour >= 5 && hour < 12) timeSlots.morning++;
        else if (hour >= 12 && hour < 17) timeSlots.afternoon++;
        else if (hour >= 17 && hour < 21) timeSlots.evening++;
        else timeSlots.night++;
    });

    return Object.entries(timeSlots)
        .reduce((a, b) => a[1] > b[1] ? a : b)[0];
}
function generateMoodTrends(entries) {
    const trends = entries.map(entry => ({
        date: new Date(entry.created_at).toISOString().split('T')[0],
        score: entry.sentiment_score
    }));

    return {
        dates: trends.map(t => t.date),
        scores: trends.map(t => t.score)
    };
}

function calculateEmotionDistribution(entries) {
    const distribution = {
        positive: 0,
        neutral: 0,
        negative: 0
    };

    entries.forEach(entry => {
        const sentiment = entry.sentiment_score;
        if (sentiment >= 0.7) distribution.positive++;
        else if (sentiment >= 0.4) distribution.neutral++;
        else distribution.negative++;
    });

    // Convert to percentages
    const total = Object.values(distribution).reduce((a, b) => a + b, 0);
    if (total > 0) {
        Object.keys(distribution).forEach(emotion => {
            distribution[emotion] = (distribution[emotion] / total) * 100;
        });
    }

    return distribution;
}
function calculateWritingPatterns(entries) {
    const timeSlots = [0, 0, 0, 0]; // [morning, afternoon, evening, night]
    
    entries.forEach(entry => {
        const hour = new Date(entry.created_at).getHours();
        if (hour >= 5 && hour < 12) timeSlots[0]++;
        else if (hour >= 12 && hour < 17) timeSlots[1]++;
        else if (hour >= 17 && hour < 21) timeSlots[2]++;
        else timeSlots[3]++;
    });

    return timeSlots;
}

function extractCommonThemes(entries) {
    // Simple theme extraction based on content analysis
    // This is a basic implementation - you might want to enhance this
    return [
        { name: "Journaling", frequency: 1.0 },
        { name: "Self-reflection", frequency: 0.8 }
    ];
}

function identifyEmotionalTriggers(entries) {
    // Basic trigger identification
    // You might want to enhance this with more sophisticated analysis
    return [
        {
            type: "stress",
            description: "Regular journaling patterns detected",
            frequency: 0.7
        }
    ];
}

function generateRecommendations(entries) {
    // Basic recommendations based on usage patterns
    return [
        {
            title: "Maintain Journaling Habit",
            description: "Continue your regular journaling practice"
        },
        {
            title: "Explore Emotions",
            description: "Try to identify and name your emotions in each entry"
        }
    ];
}

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ message: 'Something broke!' });
});

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

