// openai-service.js

const OpenAI = require('openai');

const apiKey = process.env.OPENAI_API_KEY;
const openai = apiKey ? new OpenAI({ apiKey }) : null;

class OpenAIService {
    static isConfigured() {
        return Boolean(openai);
    }

    static getDefaultAnalysis() {
        return {
            sentiment_score: 0.5,
            emotion_analysis: {
                primary_emotion: 'neutral',
                emotions: {
                    positive: 0.33,
                    neutral: 0.34,
                    negative: 0.33
                }
            },
            recommendations: ["Take time to reflect on your feelings"]
        };
    }

    static async analyzeJournalEntry(content) {
        if (!this.isConfigured()) {
            return this.getDefaultAnalysis();
        }

        try {
            const response = await openai.chat.completions.create({
                model: "gpt-4",
                messages: [
                    {
                        role: "system",
                        content: `You are an AI therapist analyzing journal entries. 
                        Provide a detailed analysis in the following JSON format:
                        {
                            "sentiment_score": [number between 0-1],
                            "emotion_analysis": {
                                "primary_emotion": [string],
                                "emotions": {
                                    "positive": [number between 0-1],
                                    "neutral": [number between 0-1],
                                    "negative": [number between 0-1]
                                }
                            },
                            "recommendations": [array of strings]
                        }
                        Ensure all responses are in valid JSON format.`
                    },
                    {
                        role: "user",
                        content: content
                    }
                ],
                temperature: 0.7,
                max_tokens: 1000
            });

            const analysisText = response.choices[0].message.content;
            let analysis;

            try {
                analysis = JSON.parse(analysisText);
            } catch (parseError) {
                console.error('Error parsing OpenAI response:', parseError);
                throw new Error('Invalid analysis format');
            }

            return {
                sentiment_score: analysis.sentiment_score || 0.5,
                emotion_analysis: {
                    primary_emotion: analysis.emotion_analysis?.primary_emotion || 'neutral',
                    emotions: analysis.emotion_analysis?.emotions || {
                        positive: 0.33,
                        neutral: 0.34,
                        negative: 0.33
                    }
                },
                recommendations: Array.isArray(analysis.recommendations)
                    ? analysis.recommendations
                    : ["Take time to reflect on your feelings"]
            };
        } catch (error) {
            console.error('OpenAI Analysis Error:', error);
            throw error;
        }
    }

    static async generateInsights(entries) {
        if (!this.isConfigured()) {
            return this.getDefaultInsights();
        }

        try {
            const entriesText = entries.map(entry => {
                const date = new Date(entry.created_at).toISOString().split('T')[0];
                return `Date: ${date}\nContent: ${entry.content}`;
            }).join('\n\n');

            const response = await openai.chat.completions.create({
                model: "gpt-4",
                messages: [
                    {
                        role: "system",
                        content: `You are an AI therapist analyzing multiple journal entries over time. 
                        Provide insights in the following JSON format:
                        {
                            "moodTrends": {
                                "overall": [string describing overall trend],
                                "patterns": [array of identified patterns]
                            },
                            "themes": [
                                {
                                    "name": [string],
                                    "frequency": [number between 0-1],
                                    "description": [string]
                                }
                            ],
                            "triggers": [
                                {
                                    "type": [string],
                                    "description": [string],
                                    "frequency": [number between 0-1]
                                }
                            ],
                            "recommendations": [
                                {
                                    "title": [string],
                                    "description": [string],
                                    "priority": [number between 0-1]
                                }
                            ],
                            "progress": {
                                "improvements": [array of strings],
                                "areasOfConcern": [array of strings],
                                "score": [number between 0-1]
                            }
                        }`
                    },
                    {
                        role: "user",
                        content: entriesText
                    }
                ],
                temperature: 0.7,
                max_tokens: 1500
            });

            try {
                const insights = JSON.parse(response.choices[0].message.content);
                return this.validateInsights(insights);
            } catch (parseError) {
                console.error('Error parsing insights:', parseError);
                return this.getDefaultInsights();
            }
        } catch (error) {
            console.error('OpenAI Insights Error:', error);
            return this.getDefaultInsights();
        }
    }

    static validateInsights(insights) {
        return {
            moodTrends: {
                overall: insights.moodTrends?.overall || "Stable",
                patterns: insights.moodTrends?.patterns || []
            },
            themes: Array.isArray(insights.themes) ? insights.themes : [],
            triggers: Array.isArray(insights.triggers) ? insights.triggers : [],
            recommendations: Array.isArray(insights.recommendations) ? insights.recommendations : [],
            progress: {
                improvements: insights.progress?.improvements || [],
                areasOfConcern: insights.progress?.areasOfConcern || [],
                score: insights.progress?.score || 0.5
            }
        };
    }

    static getDefaultInsights() {
        return {
            moodTrends: {
                overall: "Stable",
                patterns: ["Regular journaling habit"]
            },
            themes: [
                {
                    name: "Self-reflection",
                    frequency: 1,
                    description: "Regular journaling practice"
                }
            ],
            triggers: [
                {
                    type: "general",
                    description: "Daily experiences",
                    frequency: 1
                }
            ],
            recommendations: [
                {
                    title: "Continue Journaling",
                    description: "Maintain your regular journaling practice",
                    priority: 1
                }
            ],
            progress: {
                improvements: ["Consistent journaling"],
                areasOfConcern: [],
                score: 0.5
            }
        };
    }

    static async generateRecommendations(entries) {
        if (!this.isConfigured()) {
            return this.getDefaultRecommendations();
        }

        try {
            const entriesText = entries.map(entry => {
                const date = new Date(entry.created_at).toISOString().split('T')[0];
                return `Date: ${date}\nMood: ${entry.sentiment_score}\nContent: ${entry.content}`;
            }).join('\n\n');

            const response = await openai.chat.completions.create({
                model: "gpt-4",
                messages: [
                    {
                        role: "system",
                        content: `You are an AI therapist analyzing journal entries. 
                        Based on the entries provided, generate personalized recommendations in JSON format.
                        Consider the user's mood patterns, writing style, and expressed emotions.
                        Structure the response as an array of recommendations, each with:
                        {
                            "title": "Brief, actionable title",
                            "description": "Detailed, personalized explanation",
                            "priority": "number between 0-1 indicating importance",
                            "category": "one of: emotional_wellbeing, self_care, relationships, personal_growth"
                        }`
                    },
                    {
                        role: "user",
                        content: entriesText
                    }
                ],
                temperature: 0.7,
                max_tokens: 1000
            });

            let recommendations = [];
            try {
                recommendations = JSON.parse(response.choices[0].message.content);
                if (!Array.isArray(recommendations)) {
                    throw new Error('Invalid recommendations format');
                }
            } catch (parseError) {
                console.error('Error parsing recommendations:', parseError);
                recommendations = this.getDefaultRecommendations();
            }

            return recommendations;
        } catch (error) {
            console.error('OpenAI Recommendations Error:', error);
            return this.getDefaultRecommendations();
        }
    }

    static getDefaultRecommendations() {
        return [
            {
                title: "Continue Journaling Practice",
                description: "Maintain your regular journaling habit to track your emotional well-being",
                priority: 1.0,
                category: "self_care"
            }
        ];
    }
}

module.exports = OpenAIService;