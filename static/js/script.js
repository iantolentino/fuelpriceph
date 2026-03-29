async function updateDashboard() {
    const overlay = document.getElementById('loading-overlay');
    
    try {
        const response = await fetch('/api/prices');
        const data = await response.json();

        const updateVal = (id, val) => {
            const el = document.getElementById(id);
            el.innerText = val > 0 ? val.toFixed(2) : "0.00";
            el.style.color = data.source.includes("LIVE") ? "#00FF41" : "#FFD700";
        };

        updateVal('premiumPrice', data.premium);
        updateVal('regularPrice', data.regular);
        updateVal('dieselPrice', data.diesel);

        document.getElementById('dataSource').innerText = data.source;
        document.getElementById('lastUpdated').innerText = data.display_time;

        const table = document.getElementById('stationPrices');
        if (data.stations.length > 0) {
            table.innerHTML = data.stations.map(s => `
                <div class="station-row" style="display:flex; justify-content:space-between; padding:10px; border-bottom:1px solid #333;">
                    <span style="font-weight:bold;">${s.brand}</span>
                    <span style="color:#00FF41; font-family:monospace;">${s.price}</span>
                </div>
            `).join('');
        }
        
        if (overlay) overlay.style.display = 'none';
    } catch (e) { console.error("Update failed:", e); }
}

document.addEventListener('DOMContentLoaded', updateDashboard);