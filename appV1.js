const CONFIG = {
    API_URL: "https://script.google.com/macros/s/AKfycbzOfiIXpyiTb9cEupHxlO1kyWshmoBu1L1y4A9zTiWzWIuszjxFAbg4FSdjlJmOnaEaUQ/exec",
    CURRENCY: "$",
    REFRESH_RATE: 60000 
};

let propertyData = [];

// --- SENSORY MODULE ---
const Sensory = {
    triggerSuccess: () => {
        if (navigator.vibrate) navigator.vibrate([50, 30, 50]);
        new Audio('https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3').play();
    },
    triggerClick: () => { if (navigator.vibrate) navigator.vibrate(10); }
};

// --- DATA STORE ---
const DataStore = {
    async fetchAll() {
        try {
            const res = await fetch(CONFIG.API_URL);
            propertyData = await res.json();
            UIModule.renderGrouped(propertyData);
        } catch (e) { console.error("Sync Error:", e); }
    },
    async updateStatus(id, newStatus) {
        const prop = propertyData.find(p => p.id == id);
        Sensory.triggerSuccess();
        HistoryModule.logPayment(prop);
        
        // Optimistic UI update
        if (prop) prop.status = newStatus;
        UIModule.renderGrouped(propertyData);

        await fetch(CONFIG.API_URL, {
            method: 'POST',
            body: JSON.stringify({ id, status: newStatus })
        });
    }
};

// --- UI & SEARCH MODULE ---
const UIModule = {
    handleSearch(query) {
        const term = query.toLowerCase();
        const filtered = propertyData.filter(p => 
            p.tenant.toLowerCase().includes(term) || 
            p.location.toLowerCase().includes(term)
        );
        this.renderGrouped(filtered);
    },
    renderGrouped(data) {
        const container = document.getElementById('app-container');
        container.innerHTML = '';
        const groups = data.reduce((acc, obj) => {
            acc[obj.location] = acc[obj.location] || [];
            acc[obj.location].push(obj);
            return acc;
        }, {});

        for (const loc in groups) {
            const title = document.createElement('div');
            title.className = 'location-group-title';
            title.innerText = loc;
            container.appendChild(title);
            groups[loc].forEach(prop => container.appendChild(this.createCard(prop)));
        }
        this.updateStats(data);
    },
    createCard(prop) {
        const isPaid = prop.status.toLowerCase() === 'paid';
        const div = document.createElement('div');
        div.className = `property-card ${isPaid ? 'paid' : 'unpaid'}`;
        div.innerHTML = `
            <div class="card-info">
                <span class="location-tag">${prop.type}</span>
                <h3>${prop.tenant}</h3>
                <p>Rent: <strong>${CONFIG.CURRENCY}${prop.amount}</strong></p>
            </div>
            <div class="card-actions">
                ${!isPaid ? `<button onclick="DataStore.updateStatus('${prop.id}', 'Paid')">Mark Paid</button>` : '<span>✅ Collected</span>'}
                <button class="secondary" onclick="ReceiptService.generateAndShare('${prop.id}')">📄 Receipt</button>
            </div>
        `;
        return div;
    },
    updateStats(data) {
        const total = data.filter(p => p.status.toLowerCase() === 'paid')
                          .reduce((sum, p) => sum + parseFloat(p.amount), 0);
        document.getElementById('total-paid').innerText = `${CONFIG.CURRENCY}${total.toLocaleString()}`;
    }
};

// --- THEME & HISTORY & RECEIPT (Logic from previous phases) ---
const ThemeModule = {
    toggle() {
        const target = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', target);
        localStorage.setItem('theme', target);
        Sensory.triggerClick();
    }
};

const HistoryModule = {
    logPayment(prop) {
        let history = JSON.parse(localStorage.getItem('rent_history') || '[]');
        history.unshift({ tenant: prop.tenant, date: new Date().toLocaleString() });
        localStorage.setItem('rent_history', JSON.stringify(history.slice(0, 20)));
    }
};

const ReceiptService = {
    generateAndShare(id) {
        const prop = propertyData.find(p => p.id == id);
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        doc.text("RENTAL RECEIPT", 105, 20, { align: "center" });
        doc.text(`Tenant: ${prop.tenant}`, 20, 40);
        doc.text(`Amount: ${CONFIG.CURRENCY}${prop.amount}`, 20, 50);
        doc.save(`Receipt_${prop.tenant}.pdf`);
        window.open(`https://wa.me/?text=Hi ${prop.tenant}, your rent of ${CONFIG.CURRENCY}${prop.amount} is received!`);
    }
};

// Initialize
DataStore.fetchAll();
setInterval(() => DataStore.fetchAll(), CONFIG.REFRESH_RATE);