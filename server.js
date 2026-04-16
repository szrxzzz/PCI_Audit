const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const Orchestrator = require('./src/core/Orchestrator');
const fs = require('fs-extra');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/screenshots', express.static(path.join(__dirname, 'screenshots')));
app.use(express.json());

let currentOrchestrator = null;

io.on('connection', (socket) => {
    console.log('Client connected to dashboard');
    if (currentOrchestrator) {
        socket.emit('state_update', currentOrchestrator.state.data);
    }
});

app.post('/api/scan', async (req, res) => {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'URL is required' });

    if (currentOrchestrator) {
        return res.status(400).json({ error: 'A scan is already running' });
    }

    const config = {
        targetUrl: url,
        exclusionList: []
    };

    currentOrchestrator = new Orchestrator(config);
    
    currentOrchestrator.on('state_update', (data) => {
        io.emit('state_update', data);
    });

    // Run in background
    currentOrchestrator.run().then(() => {
        currentOrchestrator = null;
        io.emit('scan_complete');
    });

    res.json({ message: 'Scan started', url });
});

server.listen(PORT, () => {
    console.log(`[Server] Dashboard available at http://localhost:${PORT}`);
});
