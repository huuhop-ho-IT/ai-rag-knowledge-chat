/**
 * Minimal demo client for the /chat WebSocket namespace — shows the same
 * token-by-token streaming UX you'd get from the OpenAI streaming API.
 *
 * Usage:
 *   1. Ingest a document first:  POST /documents  (see README)
 *   2. Create a conversation:    POST /conversations  { "userId": "demo-user" }
 *   3. node examples/chat-client.js <conversationId> "your question"
 */
const { io } = require('socket.io-client');

const [, , conversationId, ...questionParts] = process.argv;
const content = questionParts.join(' ') || 'What is your refund policy?';
const url = process.env.GATEWAY_URL || 'http://localhost:3002';

if (!conversationId) {
  console.error('Usage: node examples/chat-client.js <conversationId> "your question"');
  process.exit(1);
}

const socket = io(`${url}/chat`, { transports: ['websocket'] });

socket.on('connect', () => {
  console.log(`Connected (${socket.id}). Asking: "${content}"\n`);
  socket.emit('sendMessage', { conversationId, content });
});

socket.on('token', ({ token }) => process.stdout.write(token));

socket.on('done', (payload) => {
  console.log(
    `\n\n--- done (tokens=${payload.tokensUsed}, cost=$${payload.costUsd?.toFixed(6)}, latency=${payload.latencyMs}ms, cacheHit=${payload.cacheHit}) ---`,
  );
  socket.close();
  process.exit(0);
});

socket.on('error', (err) => {
  console.error('\nServer error:', err);
  socket.close();
  process.exit(1);
});

socket.on('connect_error', (err) => {
  console.error('Connection failed:', err.message);
  process.exit(1);
});
