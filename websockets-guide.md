# WebSockets for Real-Time Client ↔ Server Updates

## 1. The Fundamentals (in plain words)

Normal web traffic (HTTP) works like sending a letter and waiting for a reply — the client asks, the server answers, then the connection is done. If the client wants new data, it has to ask again (this repeated asking is called **polling**).

A **WebSocket** is different: it's a single, long-lived connection that stays open between the client and the server. Once it's open, **either side can send a message to the other, at any time**, without asking first. Think of it like a phone call instead of exchanging letters — you just talk whenever you want, in both directions.

Key facts:

- **Handshake first, then upgrade.** A WebSocket connection always starts as a normal HTTP request. The client sends an HTTP request with special headers (`Upgrade: websocket`, `Connection: Upgrade`). If the server agrees, it responds with `HTTP 101 Switching Protocols`, and from that point on, the same TCP connection is reused to send WebSocket frames instead of HTTP requests/responses.
- **Full-duplex.** Both sides can send messages independently and simultaneously — the server doesn't have to wait for a request to push data.
- **Persistent connection.** The TCP connection stays open (unlike HTTP, which typically opens/closes per request), so there's no repeated handshake overhead for every message.
- **Lightweight framing.** After the upgrade, messages travel as small "frames" — much less overhead than a full HTTP request/response cycle.
- **Ports.** WebSockets use the same ports as HTTP/HTTPS: `ws://` on port 80, `wss://` (encrypted, TLS) on port 443.

**Why it matters for "real-time updates":** stock tickers, chat apps, live dashboards, multiplayer games, collaborative editing — anywhere the server needs to *push* data to the client immediately, instead of the client repeatedly asking "anything new?".

---

## 2. Tooling Setup (step by step)

We'll build the simplest possible example: a Node.js WebSocket server, and a plain HTML/JavaScript client (no framework needed — browsers have native WebSocket support).

**Step 1 — Install Node.js**
Download and install Node.js (LTS version) from nodejs.org, or via a package manager:
```bash
# macOS (Homebrew)
brew install node

# Ubuntu/Debian
sudo apt update && sudo apt install nodejs npm

# Windows: download the installer from nodejs.org
```
Verify installation:
```bash
node -v
npm -v
```

**Step 2 — Create a project folder**
```bash
mkdir websocket-demo
cd websocket-demo
npm init -y
```

**Step 3 — Install the `ws` library** (a minimal, widely-used WebSocket library for Node.js)
```bash
npm install ws
```

**Step 4 — Create the files**
```bash
touch server.js index.html
```

That's the entire toolchain — no build step, no bundler needed for this simple example.

---

## 3. Server-Side Code — Explained Step by Step

Create `server.js`:

```javascript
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
```

**What each part does:**

| Step | Purpose |
|---|---|
| 1–2 | Import `ws` and start a WebSocket server on port 8080. This is the "listening socket" clients connect to. |
| 3 | `wss.on('connection', ...)` fires every time a new client completes the WebSocket handshake. `ws` here represents that one client's connection. |
| 4 | As soon as a client connects, the server can immediately push data — this is the "server push" behavior that makes WebSockets different from HTTP. |
| 5 | `ws.on('message', ...)` fires whenever this specific client sends data. |
| 6 | This loop broadcasts the message to every connected client — this is how a chat app or live dashboard fans out updates to everyone. |
| 7 | Cleans up when a client disconnects (browser closed, network drop, etc.). |
| 8 | Demonstrates the server pushing data **on its own initiative**, without any client asking — the core "real-time updates" use case. |

---

## 4. Client-Side Code — Explained Step by Step

Create `index.html`:

```html
<!DOCTYPE html>
<html>
<head>
  <title>WebSocket Demo</title>
</head>
<body>
  <h2>WebSocket Real-Time Demo</h2>
  <input id="msgInput" type="text" placeholder="Type a message" />
  <button onclick="sendMessage()">Send</button>
  <ul id="messages"></ul>

  <script>
    // 1. Open a WebSocket connection to the server
    const socket = new WebSocket('ws://localhost:8080');

    // 2. Fired once the connection handshake succeeds
    socket.onopen = () => {
      console.log('Connected to server');
      addMessage('✅ Connected to server');
    };

    // 3. Fired every time the server sends data — this is where "real-time" updates arrive
    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      addMessage(`📩 [${data.type}] ${data.message}`);
    };

    // 4. Fired if the connection closes (server down, network issue, etc.)
    socket.onclose = () => {
      addMessage('❌ Disconnected from server');
    };

    // 5. Fired on any connection error
    socket.onerror = (err) => {
      console.error('WebSocket error:', err);
    };

    // 6. Send a message to the server when the button is clicked
    function sendMessage() {
      const input = document.getElementById('msgInput');
      if (input.value && socket.readyState === WebSocket.OPEN) {
        socket.send(input.value);
        input.value = '';
      }
    }

    // Helper to display messages in the page
    function addMessage(text) {
      const li = document.createElement('li');
      li.textContent = text;
      document.getElementById('messages').appendChild(li);
    }
  </script>
</body>
</html>
```

**What each part does:**

| Step | Purpose |
|---|---|
| 1 | `new WebSocket(url)` initiates the handshake with the server. The browser handles the HTTP-to-WebSocket upgrade automatically. |
| 2 | `onopen` confirms the connection is live and ready to send/receive. |
| 3 | `onmessage` is the most important part for "real-time updates" — it fires *whenever the server pushes data*, with no client request needed. |
| 4–5 | Handle disconnects and errors gracefully so the UI can reflect connection state. |
| 6 | Sends data from client to server — demonstrating the bidirectional nature of WebSockets. |

---

## 5. Running the Example

1. **Start the server** (from inside the `websocket-demo` folder):
   ```bash
   node server.js
   ```
   You should see: `WebSocket server running on ws://localhost:8080`

2. **Open the client**: just open `index.html` directly in a browser (double-click it, or use `open index.html` on macOS / `start index.html` on Windows). No web server is required for this simple example since it's a static file — but if your browser blocks local file access, serve it with:
   ```bash
   npx serve .
   ```
   and visit the printed `http://localhost:...` URL.

3. **Test it**: open `index.html` in two separate browser tabs. Type a message in one tab and click Send — you'll see it appear in **both** tabs instantly (because the server broadcasts to all clients). You'll also see a "Server time" message appear every 5 seconds in every tab, without anyone clicking anything — that's the server pushing data on its own.

---

## 6. Azure Load Balancer & Application Gateway Support for WebSockets (Microservices Architecture)

When you move this pattern into production on Azure with a microservices setup (e.g., AKS, VM scale sets, or App Services behind a gateway), here's what each layer needs to support:

### Azure Load Balancer (Layer 4 — TCP/UDP)
- Azure Load Balancer operates at the transport layer, so it simply forwards TCP connections — it has **no awareness of HTTP or the WebSocket upgrade handshake at all**. This means **no special configuration is needed**; it just passes the TCP stream through.
- The main thing to configure correctly is **idle timeout**. Azure Load Balancer's default idle timeout is 4 minutes; WebSocket connections can sit idle between messages, so you should increase this (up to 30 minutes) or ensure your app implements a ping/pong keep-alive so the connection doesn't get silently dropped.
- If you need session affinity so a client keeps talking to the *same backend instance* for the life of a WebSocket connection (important in microservices where in-memory state like chat rooms lives on one instance), configure the load balancing rule with **session persistence** (e.g., "Client IP" or "Client IP and Protocol" affinity), or better, offload that concern to a shared backend (Redis pub/sub, Azure SignalR Service) so any instance can serve any client.

### Azure Application Gateway (Layer 7 — HTTP-aware)
- Application Gateway has <cite index="1-1,8-1">native support for WebSocket across all gateway sizes and there is no user-configurable setting to enable or disable it — it's on by default</cite>.
- <cite index="1-1">Once a connection is upgraded to WebSocket, Application Gateway acts purely as a pass-through — it forwards data between frontend and backend without inspecting or modifying it</cite>. That has real consequences:
  - <cite index="1-1">The Web Application Firewall (WAF) cannot inspect WebSocket traffic once it's upgraded</cite>.
  - <cite index="1-1">Header rewrites, URL rewrites, and hostname overrides configured on the gateway don't apply after the WebSocket upgrade happens</cite>.
- <cite index="1-1">You can reuse a regular HTTP/HTTPS listener for WebSocket traffic — you don't need a dedicated listener type; you just need both HTTP and HTTPS listeners if you want both `ws://` and `wss://`</cite>.
- **Health probes matter a lot.** <cite index="1-1">Application Gateway's health probes are HTTP/HTTPS only, so your backend must respond to a normal HTTP GET on the configured port for the gateway to consider it healthy and route WebSocket traffic to it</cite> — <cite index="9-1">in containerized/AKS setups this often needs an explicit `/health` HTTP endpoint or a TCP-based health check policy, since the gateway's default HTTP handshake attempt can otherwise mislabel a WebSocket-only backend as unhealthy</cite>.
- **Timeout tuning:** <cite index="5-1">your idle timeout should be set greater than your WebSocket ping/pong interval — e.g., if your app pings every 20 seconds, set the gateway timeout to 40+ seconds, or clients can see connection-closed errors before a legitimate ping goes out</cite>.
- <cite index="1-1">Application Gateway supports up to 30,000 concurrent WS connections and 13,500 WSS (encrypted) connections per instance</cite> — for high-scale microservices, factor this into your capacity planning and instance count/sizing.
- If you're running microservices on **AKS behind the Application Gateway Ingress Controller (AGIC)**, <cite index="7-1">WebSocket support again requires no special enabling — you just deploy the WebSocket-serving pods and expose them through a normal Service/Ingress</cite>, keeping the health-probe caveat above in mind.

### Practical checklist for a WebSocket-based microservices deployment on Azure
1. Put Application Gateway (L7) in front if you need WAF, TLS termination, path-based routing to different microservices, or host-based routing — it handles WebSocket natively.
2. If you only need simple L4 load balancing without HTTP-level routing, Azure Load Balancer works too, but bump the idle timeout and think about session affinity.
3. Implement a lightweight `/health` HTTP endpoint on every WebSocket backend so gateway health probes succeed.
4. Implement application-level ping/pong (most WebSocket libraries support this) and set gateway/LB idle timeouts comfortably above your ping interval.
5. For multi-instance microservices where clients need consistent state (e.g., "which pod is this user's chat room on"), use a shared backplane — **Azure SignalR Service** or **Azure Cache for Redis pub/sub** — instead of relying purely on sticky sessions, since sticky sessions become fragile during pod restarts/scaling events.
6. Terminate TLS at the gateway (`wss://` to the client) and decide whether you re-encrypt to the backend or use plain `ws://` inside your trusted virtual network.
