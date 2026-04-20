const express = require('express');
const { initializeApp } = require("firebase/app");
const { getDatabase, ref, onValue } = require("firebase/database");

const app = express();
const PORT = process.env.PORT || 3000;

// ⚠️ Render Web Server (যাতে Render Error না দেয়)
app.get('/', (req, res) => {
    res.send('✅ DK WIN DUAL BOT is Live 24/7 and Running Perfectly!');
});

app.listen(PORT, () => {
    console.log(`🌐 Server is running on port ${PORT}`);
});

// ⚠️ আপনার Firebase কনফিগারেশন
const firebaseConfig = {
    apiKey: "AIzaSyByZ6BElQgRFqc8lT_th7_zVC90bd-ojTA",
    authDomain: "prido-dfae3.firebaseapp.com",
    databaseURL: "https://prido-dfae3-default-rtdb.firebaseio.com",
    projectId: "prido-dfae3",
    storageBucket: "prido-dfae3.firebasestorage.app",
    messagingSenderId: "473296982048",
    appId: "1:473296982048:web:b56e19bdbb94a5a5442c45"
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getDatabase(firebaseApp);

// API Link
const API_1M = 'https://draw.ar-lottery01.com/WinGo/WinGo_1M/GetHistoryIssuePage.json';

let tgSettings = null;
let state = {
    '1M': { currentPeriod: "", history: [] }
};

// 🌟 Admin Panel Control (Firebase থেকে রিড)
const settingsRef = ref(db, 'telegram_settings');
onValue(settingsRef, (snapshot) => {
    tgSettings = snapshot.val();
    console.log("⚙️ Admin Settings Updated");
});

// 🚀 Telegram Message Sender
async function sendTelegramMsg(msgType, period, signal = "") {
    if (!tgSettings || !tgSettings.is_active) return;
    if (!tgSettings.bot_token || !tgSettings.chat_id) return;

    let rawMsg = "";
    if (msgType === "SIGNAL") rawMsg = tgSettings.msg_signal;
    else if (msgType === "WIN") rawMsg = tgSettings.msg_win;
    else if (msgType === "LOSS") rawMsg = tgSettings.msg_loss;

    if (!rawMsg) return;

    let finalMsg = rawMsg.replace(/{period}/g, period).replace(/{signal}/g, signal);
    const url = `https://api.telegram.org/bot${tgSettings.bot_token}/sendMessage`;

    try {
        await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: tgSettings.chat_id, text: finalMsg, parse_mode: 'HTML' })
        });
        console.log(`✅ Telegram Sent [${msgType}]: Period ${period}`);
    } catch (err) {
        console.error("❌ Telegram Error:", err.message);
    }
}

// 🧮 Math Prediction Logic
function getMathPrediction(list, nextPeriodNumber) {
    if (!list || list.length < 5) return { size: 'WAIT' };
    let sumOfLast5 = 0;
    for (let i = 0; i < 5; i++) {
        sumOfLast5 += parseInt(list[i].number);
    }
    let periodLastDigit = parseInt(nextPeriodNumber.toString().slice(-1));
    let totalSum = sumOfLast5 + periodLastDigit;
    let finalDigit = totalSum.toString().split('').reduce((a, b) => parseInt(a) + parseInt(b), 0);
    return { size: finalDigit >= 5 ? 'BIG' : 'SMALL' };
}

// 🔄 Auto Sync Engine
async function syncServer() {
    try {
        const response = await fetch(API_1M + '?v=' + Date.now());
        const data = await response.json();
        if (!data?.data?.list) return;

        const list = data.data.list;
        const latestIssue = list[0].issueNumber;
        const actualNumber = parseInt(list[0].number);
        const actualSize = actualNumber >= 5 ? 'BIG' : 'SMALL';
        const nextPrd = (BigInt(latestIssue) + 1n).toString();

        let pendingPrediction = state['1M'].history.find(h => h.p === latestIssue && h.actual === null);
        if (pendingPrediction) {
            pendingPrediction.actual = actualSize;
            pendingPrediction.isWin = (pendingPrediction.s === actualSize);
            sendTelegramMsg(pendingPrediction.isWin ? 'WIN' : 'LOSS', latestIssue.slice(-4));
        }

        if (state['1M'].currentPeriod !== nextPrd) {
            state['1M'].currentPeriod = nextPrd;
            setTimeout(() => {
                const prediction = getMathPrediction(list, nextPrd);
                state['1M'].history.unshift({ p: nextPrd, s: prediction.size, actual: null, isWin: null });
                if (state['1M'].history.length > 5) state['1M'].history.pop();
                
                setTimeout(() => {
                    sendTelegramMsg('SIGNAL', nextPrd.slice(-4), prediction.size);
                }, 1000);
            }, 2000);
        }
    } catch (error) {
        // Error silent for continuous running
    }
}

// Start Engine
setInterval(syncServer, 2000);
