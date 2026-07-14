const WebSocket = require('ws');
const { createServer } = require('./server');

function startServer(options) {
  return new Promise((resolve) => {
    const server = createServer(options);
    server.on('listening', () => resolve(server));
  });
}

function waitForMessage(ws) {
  return new Promise((resolve) => ws.once('message', (data) => resolve(JSON.parse(data.toString()))));
}

describe('WebSocket server', () => {
  let wss;
  let clients;

  beforeEach(() => {
    clients = [];
  });

  afterEach(async () => {
    clients.forEach((client) => client.terminate());
    // Give the server-side socket 'close' handlers (and their console.log
    // calls) a moment to run before tearing down the server, so nothing
    // logs after the test has finished.
    await new Promise((resolve) => setTimeout(resolve, 20));
    if (wss) {
      await new Promise((resolve) => wss.close(resolve));
      wss = undefined;
    }
  });

  function openClient(port) {
    const client = new WebSocket(`ws://localhost:${port}`);
    clients.push(client);
    return client;
  }

  test('sends a welcome message when a client connects', async () => {
    // Tick interval is set far out so it can't interfere with this assertion.
    wss = await startServer({ port: 0, tickIntervalMs: 100000 });
    const client = openClient(wss.address().port);

    const payload = await waitForMessage(client);
    expect(payload).toEqual({ type: 'welcome', message: 'Connected to server!' });
  });

  test('broadcasts a client message back to the sender', async () => {
    wss = await startServer({ port: 0, tickIntervalMs: 100000 });
    const client = openClient(wss.address().port);

    await waitForMessage(client); // welcome
    const updatePromise = waitForMessage(client);
    client.send('hello everyone');

    expect(await updatePromise).toEqual({ type: 'update', message: 'hello everyone' });
  });

  test('fans out a message from one client to another connected client', async () => {
    wss = await startServer({ port: 0, tickIntervalMs: 100000 });
    const port = wss.address().port;
    const sender = openClient(port);
    const receiver = openClient(port);

    await Promise.all([waitForMessage(sender), waitForMessage(receiver)]); // welcomes
    const receiverUpdate = waitForMessage(receiver);
    sender.send('hi from sender');

    expect(await receiverUpdate).toEqual({ type: 'update', message: 'hi from sender' });
  });

  test('pushes a periodic tick update to clients without any client message', async () => {
    wss = await startServer({ port: 0, tickIntervalMs: 20 });
    const client = openClient(wss.address().port);

    await waitForMessage(client); // welcome
    const payload = await waitForMessage(client); // tick

    expect(payload.type).toBe('tick');
    expect(typeof payload.message).toBe('string');
  });

  test('does not deliver messages to a client that has disconnected', async () => {
    wss = await startServer({ port: 0, tickIntervalMs: 100000 });
    const port = wss.address().port;
    const leaver = openClient(port);
    const stayer = openClient(port);

    await Promise.all([waitForMessage(leaver), waitForMessage(stayer)]); // welcomes

    await new Promise((resolve) => {
      leaver.on('close', resolve);
      leaver.close();
    });

    const stayerUpdate = waitForMessage(stayer);
    stayer.send('still here');

    expect(await stayerUpdate).toEqual({ type: 'update', message: 'still here' });
  });
});
