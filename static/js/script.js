async function updateDashboard() {
    const overlay = document.getElementById('loading-overlay');
    
    try {
        const response = await fetch('/api/prices');
        const data = await response.json();

        if (data.status === "success") {
            document.getElementById('dieselPrice').innerText = data.diesel.toFixed(2);
            document.getElementById('regularPrice').innerText = data.regular.toFixed(2);
            document.getElementById('premiumPrice').innerText = data.premium.toFixed(2);
            
            document.getElementById('dataSource').innerText = data.source;
            document.getElementById('lastUpdated').innerText = data.time;
        } else {
            document.getElementById('dataSource').innerText = "ERROR: " + data.source;
        }
    } catch (e) {
        document.getElementById('dataSource').innerText = "CONNECTION FAILED";
    } finally {
        if (overlay) {
            overlay.style.opacity = '0';
            setTimeout(() => overlay.style.display = 'none', 500);
        }
    }
}

document.addEventListener('DOMContentLoaded', updateDashboard);