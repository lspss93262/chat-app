// ------------------
// FIREBASE INIT
// ------------------

const firebaseConfig = {
  apiKey: "AIzaSyB1DVNJOw83Vp7apn8K5hR77bYbOIxQ9aU",
  authDomain: "portfolio-manager-b3161.firebaseapp.com",
  projectId: "portfolio-manager-b3161",
  storageBucket: "portfolio-manager-b3161.firebasestorage.app",
  messagingSenderId: "664155833582",
  appId: "1:664155833582:web:9748ae662eefb1adfe5fff",
  measurementId: "G-LNN8T4HGY8"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();

let currentUser = null;
let entries = [];

// ------------------
// AUTH
// ------------------

function register() {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  auth.createUserWithEmailAndPassword(email, password)
    .catch(err => alert(err.message));
}

function login() {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  auth.signInWithEmailAndPassword(email, password)
    .catch(err => alert(err.message));
}

function logout() {
  auth.signOut();
}

auth.onAuthStateChanged(user => {

  if (user) {
    currentUser = user;
    document.getElementById("authSection").style.display = "none";
    document.getElementById("appSection").style.display = "block";
    loadEntries();
  } else {
    document.getElementById("authSection").style.display = "block";
    document.getElementById("appSection").style.display = "none";
  }

});

// ------------------
// FIRESTORE
// ------------------

async function addEntry() {
  if (!currentUser) {
    alert("Please log in first");
    return;
  }

  const date = document.getElementById("date").value;
  const assetName = document.getElementById("assetName").value;
  const amount = parseFloat(document.getElementById("amount").value);

  if (!date || !assetName || !amount) {
    alert("Please fill all fields");
    return;
  }

  try {
    // Save to Firestore
    await db.collection("users")
      .doc(currentUser.uid)
      .collection("portfolio")
      .add({ date, assetName, amount });

    // Immediately update local entries and charts
    entries.push({ date, assetName, amount });
    updateCharts();

    // Clear inputs
    document.getElementById("date").value = "";
    document.getElementById("assetName").value = "";
    document.getElementById("amount").value = "";

  } catch (err) {
    console.error(err);
    alert("Failed to save entry: " + err.message);
  }
}

function loadEntries() {

  db.collection("users")
    .doc(currentUser.uid)
    .collection("portfolio")
    .onSnapshot(snapshot => {

      entries = [];
      snapshot.forEach(doc => {
        entries.push(doc.data());
      });

      updateCharts();
    });

}

// ------------------
// CHARTS
// ------------------

const assetColors = {};
const colorPalette = [
  "#2563eb",
  "#16a34a",
  "#dc2626",
  "#f59e0b",
  "#7c3aed",
  "#0891b2",
  "#ea580c"
];

function getAssetColor(asset) {
  if (!assetColors[asset]) {
    const index = Object.keys(assetColors).length;
    assetColors[asset] = colorPalette[index % colorPalette.length];
  }
  return assetColors[asset];
}

const barCtx = document.getElementById('barChart').getContext('2d');
const pieCtx = document.getElementById('pieChart').getContext('2d');

let barChart = new Chart(barCtx, {
  type: 'bar',
  data: { labels: [], datasets: [] },
  options: { scales: { x: { stacked: true }, y: { stacked: true } } }
});

let pieChart = new Chart(pieCtx, {
  type: 'pie',
  data: { labels: [], datasets: [{ data: [] }] }
});

function updatePieChart() {

  const selectedDate = document.getElementById("pieDateSelector").value;
  if (!selectedDate) return;

  const filtered = entries.filter(e => e.date === selectedDate);

  pieChart.data.labels = filtered.map(e => e.assetName);
  pieChart.data.datasets[0].data = filtered.map(e => e.amount);
  pieChart.data.datasets[0].backgroundColor =
    filtered.map(e => getAssetColor(e.assetName));

  pieChart.update();
}

function updateMetrics() {

  if (entries.length < 2) return;

  const dates = [...new Set(entries.map(e => e.date))].sort();

  const totals = dates.map(date => {
    return entries
      .filter(e => e.date === date)
      .reduce((sum, e) => sum + e.amount, 0);
  });

  const first = totals[0];
  const last = totals[totals.length - 1];

  const startDate = new Date(dates[0]);
  const endDate = new Date(dates[dates.length - 1]);

  const years = (endDate - startDate) / (1000 * 60 * 60 * 24 * 365);

  const cagr = Math.pow(last / first, 1 / years) - 1;

  const returns = [];
  for (let i = 1; i < totals.length; i++) {
    returns.push((totals[i] - totals[i - 1]) / totals[i - 1]);
  }

  const avg = returns.reduce((a,b)=>a+b,0) / returns.length;

  const variance = returns.reduce((sum,r)=>
    sum + Math.pow(r - avg,2),0) / returns.length;

  const vol = Math.sqrt(variance);

  const rf = 0.02; // 2% default risk free

  const sharpe = (avg - rf/returns.length) / vol;

  document.getElementById("totalValue").innerText = last.toFixed(2);
  document.getElementById("cagrValue").innerText = (cagr*100).toFixed(2) + "%";
  document.getElementById("volatilityValue").innerText = (vol*100).toFixed(2) + "%";
  document.getElementById("sharpeValue").innerText = sharpe.toFixed(2);
}

function updateCharts() {

  if (entries.length === 0) return;

  // 1️⃣ Get unique dates and sort them
  const dates = [...new Set(entries.map(e => e.date))].sort();

  // 2️⃣ Get unique assets
  const assets = [...new Set(entries.map(e => e.assetName))];

  // 3️⃣ Prepare stacked bar datasets
  const datasets = assets.map((asset, i) => {
    return {
      label: asset,
      data: dates.map(date => {
        const e = entries.find(x => x.date === date && x.assetName === asset);
        return e ? e.amount : 0;
      }),
      backgroundColor: getAssetColor(asset)
    };
  });

  // 4️⃣ Update bar chart
  barChart.data.labels = dates;
  barChart.data.datasets = datasets;
  barChart.update();

  // 5️⃣ Populate pie chart date selector **HERE**
  const dateSelector = document.getElementById("pieDateSelector");
  dateSelector.innerHTML = "";

  dates.forEach(date => {
    const option = document.createElement("option");
    option.value = date;
    option.textContent = date;
    dateSelector.appendChild(option);
  });

  // 6️⃣ Update pie chart with selected date
  updatePieChart();

  // 7️⃣ Update portfolio metrics
  updateMetrics();
}


function goHome() {
  // Adjust the path if your dashboard page is named differently
  window.location.href = "index.html"; 
}