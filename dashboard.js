// Firebase initialization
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
const assetColors = {};
const colorPalette = ["#2563eb","#16a34a","#dc2626","#f59e0b","#7c3aed","#0891b2","#ea580c"];

function getAssetColor(asset) {
  if (!assetColors[asset]) {
    assetColors[asset] = colorPalette[Object.keys(assetColors).length % colorPalette.length];
  }
  return assetColors[asset];
}

// Redirect to main page
function goHome() { window.location.href = "index.html"; }

// ------------------
// Load entries from Firestore
// ------------------
function loadDashboardEntries() {
  if (!currentUser) return;

  db.collection("users")
    .doc(currentUser.uid)
    .collection("portfolio")
    .orderBy("date", "asc")
    .onSnapshot(snapshot => {
      entries = [];
      const tbody = document.getElementById("dashboardTableBody");
      tbody.innerHTML = "";

      snapshot.forEach(doc => {
        const data = doc.data();
        entries.push({ ...data, id: doc.id });

        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td contenteditable="true" onblur="updateDashboardEntry('${doc.id}', this, 'date')">${data.date}</td>
          <td contenteditable="true" onblur="updateDashboardEntry('${doc.id}', this, 'assetName')">${data.assetName}</td>
          <td contenteditable="true" onblur="updateDashboardEntry('${doc.id}', this, 'amount')">${data.amount}</td>
          <td><button onclick="deleteDashboardEntry('${doc.id}')">Delete</button></td>
        `;
        tbody.appendChild(tr);
      });

      updateCharts(); // update main app charts and pie chart selector
    });
}

// ------------------
// Add new entry
// ------------------
function addDashboardEntry() {
  const date = document.getElementById("newDate").value;
  const assetName = document.getElementById("newAssetName").value.trim();
  const amount = parseFloat(document.getElementById("newAmount").value);

  if (!date || !assetName || isNaN(amount)) {
    alert("Fill all fields correctly");
    return;
  }

  db.collection("users")
    .doc(currentUser.uid)
    .collection("portfolio")
    .add({ date, assetName, amount })
    .then(() => {
      document.getElementById("newDate").value = "";
      document.getElementById("newAssetName").value = "";
      document.getElementById("newAmount").value = "";
    })
    .catch(err => alert("Add failed: " + err.message));
}

// ------------------
// Update entry
// ------------------
function updateDashboardEntry(entryId, cell, field) {
  let value = cell.innerText;
  if (field === "amount") value = parseFloat(value);

  db.collection("users")
    .doc(currentUser.uid)
    .collection("portfolio")
    .doc(entryId)
    .update({ [field]: value })
    .catch(err => alert("Update failed: " + err.message));
}

// ------------------
// Delete entry
// ------------------
function deleteDashboardEntry(entryId) {
  if (!confirm("Delete this entry?")) return;

  db.collection("users")
    .doc(currentUser.uid)
    .collection("portfolio")
    .doc(entryId)
    .delete()
    .catch(err => alert("Delete failed: " + err.message));
}

// ------------------
// Charts (bar + pie) update
// ------------------
const barCtx = document.getElementById('barChart').getContext('2d');
const pieCtx = document.getElementById('pieChart').getContext('2d');

let barChart = new Chart(barCtx, { type:'bar', data:{labels:[],datasets:[]}, options:{scales:{x:{stacked:true},y:{stacked:true}}} });
let pieChart = new Chart(pieCtx, { type:'pie', data:{labels:[], datasets:[{data:[], backgroundColor:[]}]} });

function updateCharts() {
  if (!entries.length) return;

  const dates = [...new Set(entries.map(e=>e.date))].sort();
  const assets = [...new Set(entries.map(e=>e.assetName))];

  const datasets = assets.map(asset => ({
    label: asset,
    data: dates.map(date => { const e = entries.find(x=>x.date===date && x.assetName===asset); return e?e.amount:0; }),
    backgroundColor: getAssetColor(asset)
  }));

  barChart.data.labels = dates;
  barChart.data.datasets = datasets;
  barChart.update();

  // Pie chart selector
  const dateSelector = document.getElementById("pieDateSelector");
  dateSelector.innerHTML = "";
  dates.forEach(date => {
    const option = document.createElement("option");
    option.value = date;
    option.textContent = date;
    dateSelector.appendChild(option);
  });
  if (dates.length>0) dateSelector.value = dates[dates.length-1];

  updatePieChart();
  updateMetrics();
}

// ------------------
// Pie chart update
// ------------------
function updatePieChart() {
  const selectedDate = document.getElementById("pieDateSelector").value;
  if (!selectedDate) return;

  const filtered = entries.filter(e=>e.date===selectedDate);
  pieChart.data.labels = filtered.map(e=>e.assetName);
  pieChart.data.datasets[0].data = filtered.map(e=>e.amount);
  pieChart.data.datasets[0].backgroundColor = filtered.map(e=>getAssetColor(e.assetName));
  pieChart.update();
}

// ------------------
// Metrics
// ------------------
function updateMetrics() {
  if (entries.length<2) return;
  const dates = [...new Set(entries.map(e=>e.date))].sort();
  const totals = dates.map(date=>entries.filter(e=>e.date===date).reduce((sum,e)=>sum+e.amount,0));

  const first = totals[0], last=totals[totals.length-1];
  const years=(new Date(dates[dates.length-1])-new Date(dates[0]))/(1000*60*60*24*365);
  const cagr=Math.pow(last/first,1/years)-1;

  const returns=[];
  for(let i=1;i<totals.length;i++) returns.push((totals[i]-totals[i-1])/totals[i-1]);
  const avg=returns.reduce((a,b)=>a+b,0)/returns.length;
  const variance=returns.reduce((s,r)=>s+Math.pow(r-avg,2),0)/returns.length;
  const vol=Math.sqrt(variance);
  const rf=0.02;
  const sharpe=(avg-rf/returns.length)/vol;

  document.getElementById("totalValue").innerText=last.toFixed(2);
  document.getElementById("cagrValue").innerText=(cagr*100).toFixed(2)+"%";
  document.getElementById("volatilityValue").innerText=(vol*100).toFixed(2)+"%";
  document.getElementById("sharpeValue").innerText=sharpe.toFixed(2);
}

// ------------------
// Auto load after login
// ------------------
auth.onAuthStateChanged(user=>{
  if(user){
    currentUser=user;
    loadDashboardEntries();
  }else{
    alert("Please login first");
    window.location.href="index.html";
  }
});