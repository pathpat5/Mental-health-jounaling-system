document.addEventListener('DOMContentLoaded', () => {
    // Add hover effects for feature cards
    const featureCards = document.querySelectorAll('.feature-card');
    featureCards.forEach(card => {
        card.addEventListener('mouseenter', () => {
            card.style.transform = 'translateY(-5px)';
        });
        card.addEventListener('mouseleave', () => {
            card.style.transform = 'translateY(0)';
        });
    });

    // Add click animations for buttons
    const buttons = document.querySelectorAll('.primary-btn, .secondary-btn');
    buttons.forEach(button => {
        button.addEventListener('click', function(e) {
            this.style.transform = 'scale(0.98)';
            setTimeout(() => {
                this.style.transform = 'scale(1)';
            }, 100);
        });
    });

    // Add logout functionality
    document.querySelector('.logout-btn').addEventListener('click', () => {
        document.getElementById('logout-modal').classList.remove('hidden');
    });

    // Logout modal buttons
    document.getElementById('cancel-logout').addEventListener('click', () => {
        document.getElementById('logout-modal').classList.add('hidden');
    });

    document.getElementById('confirm-logout').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = '/frontend/index.html';
    });
});