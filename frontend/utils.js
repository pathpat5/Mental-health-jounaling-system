function showLoading() {
    document.querySelector('.loading-overlay').classList.add('active');
}

function hideLoading() {
    document.querySelector('.loading-overlay').classList.remove('active');
}

// Helper function to wrap async functions with loading state
async function withLoading(asyncFunction) {
    try {
        showLoading();
        await asyncFunction();
    } catch (error) {
        console.error('Error:', error);
        throw error;
    } finally {
        hideLoading();
    }
} 