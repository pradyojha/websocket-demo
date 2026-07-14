// 1. Import the ws library
const WebSocket = require('ws');

// Creates and starts a WebSocket server. Broken out into a function (rather than
// running at module load time) so tests can spin up isolated instances on an
// ephemeral port with a fast tick interval.
function createServer({ port = 8080, tickIntervalMs = 5000 } = {}) {
  // 2. Create a WebSocket server listening on the given port
  const wss = new WebSocket.Server({ port });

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

  // 8. OPTIONAL: push a server-generated update on an interval to all clients,
  //    simulating something like a live dashboard feed
  const tickInterval = setInterval(() => {
    const payload = JSON.stringify({ type: 'tick', message: `Server time: ${new Date().toISOString()}` });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }, tickIntervalMs);

  // Stop the tick loop once the server itself shuts down, so nothing keeps
  // the process (or a test runner) alive after wss.close().
  wss.on('close', () => clearInterval(tickInterval));

  return wss;
}

if (require.main === module) {
  createServer();
  console.log('WebSocket server running on ws://localhost:8080');
}

module.exports = { createServer };
