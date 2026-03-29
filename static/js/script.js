async function updateDashboard() {
    const dataSourceEl = document.getElementById('dataSource');
    
    try {
        const response = await fetch('/api/prices');
        if (!response.ok) throw new Error('Live data unavailable');
        
        const data = await response.json();

        document.getElementById('dieselPrice').innerText = data.diesel.toFixed(2);
        document.getElementById('regularPrice').innerText = data.regular.toFixed(2);
        document.getElementById('premiumPrice').innerText = data.premium.toFixed(2);
        
        dataSourceEl.innerText = data.source;
        dataSourceEl.style.color = "#00FF41"; // Green for success
        document.getElementById('lastUpdated').innerText = data.time;

    } catch (e) {
        console.error(e);
        dataSourceEl.innerText = "OFFLINE: Scraper Blocked by Host";
        dataSourceEl.style.color = "#FF4141"; // Red for failure
    }
}

document.addEventListener('DOMContentLoaded', updateDashboard);