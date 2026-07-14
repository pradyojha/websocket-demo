// 1. Import the ws library
const WebSocket = require('ws');

// 2. Create a WebSocket server listening on port 8080
const wss = new WebSocket.Server({ port: 8080 });

console.log('WebSocket server running on ws://localhost:8080');

// 3. Handle new client connections
wss.on('connection', (ws) => {
  console.log('Client connected');

  // 4. Send a welcome message the moment a client connects
  ws.send(JSON.stringify({ type: 'welcome', message: 'Connected to server!' }));

  // 5. Listen for messages coming FROM this client
  ws.on('message', (data) => {
    console.log('Received from client:', data.toString());

    // 6. Broadcast the message to ALL connected clients (real-time fan-out)
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ type: 'update', message: data.toString() }));
      }
    });
  });

  // 7. Handle disconnection
  ws.on('close', () => {
    console.log('Client disconnected');
  });
});

// 8. OPTIONAL: push a server-generated update every 5 seconds to all clients,
//    simulating something like a live dashboard feed
setInterval(() => {
  const payload = JSON.stringify({ type: 'tick', message: `Server time: ${new Date().toISOString()}` });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}, 5000);
