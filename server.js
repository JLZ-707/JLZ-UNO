'use strict';
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 3000;
const rooms = new Map();
const COLORS = ['R', 'G', 'B', 'Y'];
const VALUES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'R', 'D2'];

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true }));

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function createDeck() {
  const deck = [];
  for (const color of COLORS) {
    deck.push({ color, value: '0' });
    for (let n = 1; n <= 9; n++) {
      deck.push({ color, value: String(n) }, { color, value: String(n) });
    }
    for (const value of ['S', 'R', 'D2']) {
      deck.push({ color, value }, { color, value });
    }
  }
  for (let i = 0; i < 4; i++) deck.push({ color: null, value: 'W' }, { color: null, value: 'WD4' });
  return shuffle(deck);
}
function roomId() {
  let id;
  do { id = String(Math.floor(100000 + Math.random() * 900000)); } while (rooms.has(id));
  return id;
}
function refillDeck(room) {
  if (room.deck.length) return;
  if (room.discard.length <= 1) return;
  const top = room.discard.pop();
  room.deck = shuffle(room.discard.splice(0));
  room.discard = [top];
}
function takeCards(room, count) {
  const result = [];
  for (let i = 0; i < count; i++) {
    refillDeck(room);
    if (!room.deck.length) break;
    result.push(room.deck.pop());
  }
  return result;
}
function nextIndex(room, steps = 1) {
  return (room.turn + room.direction * steps + room.players.length * 10) % room.players.length;
}
function publicState(room, socketId) {
  const me = room.players.find(p => p.socketId === socketId);
  return {
    roomId: room.id,
    hostSocketId: room.hostSocketId,
    started: room.started,
    players: room.players.map(p => ({ id: p.socketId, name: p.name, cardCount: p.hand.length, isHost: p.socketId === room.hostSocketId })),
    hand: me ? me.hand : [],
    topCard: room.discard[room.discard.length - 1] || null,
    activeColor: room.activeColor,
    deckCount: room.deck.length,
    turnSocketId: room.players[room.turn]?.socketId || null,
    direction: room.direction,
    unoPlayerId: room.unoPlayerId
  };
}
function sendState(room) {
  for (const player of room.players) {
    io.to(player.socketId).emit('state', publicState(room, player.socketId));
  }
}
function errorTo(socket, message) { socket.emit('gameError', message); }
function start(room) {
  room.deck = createDeck();
  room.discard = [];
  for (const player of room.players) player.hand = takeCards(room, 7);
  let first;
  do { first = room.deck.pop(); } while (first && (first.color === null || !/^\d$/.test(first.value)));
  room.discard.push(first);
  room.activeColor = first.color;
  room.turn = 0;
  room.direction = 1;
  room.started = true;
  room.unoPlayerId = null;
  sendState(room);
  io.to(room.id).emit('notice', 'Game started!');
}

io.on('connection', socket => {
  socket.on('createRoom', ({ playerName } = {}) => {
    playerName = String(playerName || '').trim().slice(0, 12);
    if (!playerName) return errorTo(socket, 'Enter your name first.');
    const id = roomId();
    const room = { id, hostSocketId: socket.id, players: [{ socketId: socket.id, name: playerName, hand: [] }], deck: [], discard: [], turn: 0, direction: 1, activeColor: null, started: false, unoPlayerId: null };
    rooms.set(id, room);
    socket.join(id);
    socket.data.roomId = id;
    sendState(room);
    socket.emit('notice', `Room ${id} created. Share this code with a friend.`);
  });

  socket.on('joinRoom', ({ roomId: id, playerName } = {}) => {
    id = String(id || '').trim();
    playerName = String(playerName || '').trim().slice(0, 12);
    const room = rooms.get(id);
    if (!playerName) return errorTo(socket, 'Enter your name first.');
    if (!room) return errorTo(socket, 'Room not found. Check the room code.');
    if (room.started) return errorTo(socket, 'This game has already started.');
    if (room.players.length >= 4) return errorTo(socket, 'Room is full (maximum 4 players).');
    if (room.players.some(p => p.name.toLowerCase() === playerName.toLowerCase())) return errorTo(socket, 'That name is already taken in this room.');
    room.players.push({ socketId: socket.id, name: playerName, hand: [] });
    socket.join(id);
    socket.data.roomId = id;
    sendState(room);
    io.to(id).emit('notice', `${playerName} joined the room.`);
  });

  socket.on('startGame', () => {
    const room = rooms.get(socket.data.roomId);
    if (!room || socket.id !== room.hostSocketId) return errorTo(socket, 'Only the host can start the game.');
    if (room.started) return;
    if (room.players.length < 2) return errorTo(socket, 'At least 2 players are needed.');
    start(room);
  });

  socket.on('playCard', ({ cardIndex, wildColor } = {}) => {
    const room = rooms.get(socket.data.roomId);
    if (!room || !room.started) return;
    const player = room.players[room.turn];
    if (!player || player.socketId !== socket.id) return errorTo(socket, 'It is not your turn.');
    if (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= player.hand.length) return errorTo(socket, 'Invalid card.');
    const card = player.hand[cardIndex];
    const top = room.discard[room.discard.length - 1];
    const playable = card.color === null || card.color === room.activeColor || card.value === top.value;
    if (!playable) return errorTo(socket, 'You can only match the color, number, or play a Wild card.');
    if (card.value === 'WD4' && player.hand.some(c => c.color === room.activeColor)) return errorTo(socket, 'You can play Wild Draw Four only when you have no card matching the active color.');

    player.hand.splice(cardIndex, 1);
    room.discard.push(card);
    if (card.color === null) {
      const chosen = COLORS.includes(wildColor) ? wildColor : 'R';
      room.activeColor = chosen;
    } else room.activeColor = card.color;

    if (player.hand.length === 1) room.unoPlayerId = player.socketId;
    else if (room.unoPlayerId === player.socketId) room.unoPlayerId = null;

    if (player.hand.length === 0) {
      sendState(room);
      io.to(room.id).emit('gameOver', { winner: player.name });
      rooms.delete(room.id);
      return;
    }

    let steps = 1;
    if (card.value === 'R') {
      room.direction *= -1;
      if (room.players.length === 2) steps = 2;
    } else if (card.value === 'S') steps = 2;
    else if (card.value === 'D2') {
      const target = room.players[nextIndex(room, 1)];
      target.hand.push(...takeCards(room, 2));
      steps = 2;
    } else if (card.value === 'WD4') {
      const target = room.players[nextIndex(room, 1)];
      target.hand.push(...takeCards(room, 4));
      steps = 2;
    }
    room.turn = nextIndex(room, steps);
    sendState(room);
    io.to(room.id).emit('notice', `${player.name} played ${card.value === 'S' ? 'Skip' : card.value === 'R' ? 'Reverse' : card.value === 'D2' ? 'Draw Two' : card.value === 'WD4' ? 'Wild Draw Four' : card.value === 'W' ? 'Wild' : card.value}.`);
  });

  socket.on('drawCard', () => {
    const room = rooms.get(socket.data.roomId);
    if (!room || !room.started) return;
    const player = room.players[room.turn];
    if (!player || player.socketId !== socket.id) return errorTo(socket, 'It is not your turn.');
    const cards = takeCards(room, 1);
    if (!cards.length) return errorTo(socket, 'No cards left to draw.');
    player.hand.push(...cards);
    room.turn = nextIndex(room, 1);
    room.unoPlayerId = null;
    sendState(room);
    io.to(room.id).emit('notice', `${player.name} drew a card.`);
  });

  socket.on('callUno', () => {
    const room = rooms.get(socket.data.roomId);
    if (!room || !room.started) return;
    const player = room.players.find(p => p.socketId === socket.id);
    if (!player || player.hand.length !== 1) return errorTo(socket, 'Call UNO when you have exactly one card.');
    room.unoPlayerId = socket.id;
    io.to(room.id).emit('notice', `${player.name} called UNO!`);
    sendState(room);
  });

  socket.on('disconnect', () => {
    const id = socket.data.roomId;
    const room = rooms.get(id);
    if (!room) return;
    const idx = room.players.findIndex(p => p.socketId === socket.id);
    if (idx < 0) return;
    const [left] = room.players.splice(idx, 1);
    if (!room.players.length) { rooms.delete(id); return; }
    if (room.hostSocketId === socket.id) room.hostSocketId = room.players[0].socketId;
    if (room.turn >= room.players.length) room.turn = 0;
    else if (idx < room.turn) room.turn--;
    if (room.started && room.players.length < 2) {
      io.to(id).emit('notice', 'Not enough players remain.');
      room.started = false;
      room.players.forEach(p => p.hand = []);
    }
    io.to(id).emit('notice', `${left.name} left the room.`);
    sendState(room);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`UNO Online running on port ${PORT}`));
