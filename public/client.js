const socket = io();
const $ = id => document.getElementById(id);
const lobby = $('lobby'), game = $('game');
let state = null;
let pendingCardIndex = null;
let mySocketId = null;

function showMessage(message, isError = false) {
  const target = state ? $('gameMessage') : $('errorMsg');
  target.textContent = message || '';
  target.style.color = isError ? '#ff9a9d' : '#9de8c5';
}
function enterGame() { lobby.classList.add('hidden'); game.classList.remove('hidden'); }
function enterLobby() { game.classList.add('hidden'); lobby.classList.remove('hidden'); $('gameOverModal').classList.add('hidden'); state = null; }
function colorClass(card) { return card.color ? ({R:'red',G:'green',B:'blue',Y:'yellow'}[card.color]) : 'wild'; }
function cardLabel(value) { return ({S:'SKIP',R:'REV',D2:'+2',W:'WILD',WD4:'+4'}[value] || value); }
function makeCard(card, index, disabled) {
  const button = document.createElement('button');
  button.className = `uno-playing-card ${colorClass(card)}`;
  button.type = 'button'; button.disabled = disabled;
  const span = document.createElement('span'); span.textContent = cardLabel(card.value); button.append(span);
  button.setAttribute('aria-label', `${card.color || 'Wild'} ${card.value}`);
  button.addEventListener('click', () => playCard(index, card));
  return button;
}
function render(s) {
  state = s; mySocketId = socket.id; enterGame();
  $('roomInfo').textContent = `ROOM ${s.roomId}`;
  $('roomCode').textContent = s.roomId;
  $('deckCount').textContent = s.deckCount;
  const myTurn = s.turnSocketId === socket.id && s.started;
  $('turnInfo').textContent = s.started ? (myTurn ? 'YOUR TURN' : 'OPPONENT’S TURN') : 'LOBBY';
  $('turnInfo').classList.toggle('active', myTurn);
  $('tableMessage').textContent = s.started ? (myTurn ? 'Your move — play a matching card or draw.' : 'Waiting for the next player…') : 'Waiting for the host to start…';

  const players = $('playersArea'); players.replaceChildren();
  s.players.forEach(p => {
    const card = document.createElement('div'); card.className = 'player-card' + (p.id === s.turnSocketId && s.started ? ' current' : '');
    const name = document.createElement('div'); name.className = 'player-name'; name.textContent = p.name + (p.id === socket.id ? ' (You)' : '');
    const meta = document.createElement('div'); meta.className = 'player-meta'; meta.textContent = `${p.cardCount} cards${p.isHost ? ' · HOST' : ''}`;
    card.append(name, meta); players.append(card);
  });

  const top = $('currentCardDisplay'); top.className = 'uno-card top-card ' + (s.topCard ? colorClass({ ...s.topCard, color: s.topCard.color || null }) : '');
  top.innerHTML = '';
  const topLabel = document.createElement('span'); topLabel.textContent = s.topCard ? cardLabel(s.topCard.value) : '?'; top.append(topLabel);
  if (s.topCard && s.topCard.color === null) top.classList.add('wild');

  const hand = $('myHand'); hand.replaceChildren();
  s.hand.forEach((c, i) => hand.append(makeCard(c, i, !myTurn)));
  $('drawBtn').disabled = !myTurn;
  $('drawBtn').style.opacity = myTurn ? '1' : '.55';
  $('unoBtn').classList.toggle('hidden', !(s.hand.length === 1 && s.started));
  const isHost = s.hostSocketId === socket.id;
  $('startGameBtn').classList.toggle('hidden', !isHost || s.started);
  $('startGameBtn').disabled = s.players.length < 2;
  $('hostHint').textContent = s.started ? '' : (isHost ? (s.players.length < 2 ? 'Share the room code; need at least 2 players.' : 'Everyone is here? Start the game!') : 'Waiting for the host to start the game.');
}
function playCard(index, card) {
  if (!state || state.turnSocketId !== socket.id) return;
  if (card.color === null) {
    pendingCardIndex = index;
    $('wildModal').classList.remove('hidden');
  } else socket.emit('playCard', { cardIndex: index });
}
$('createRoomBtn').addEventListener('click', () => socket.emit('createRoom', { playerName: $('playerName').value }));
$('showJoinBtn').addEventListener('click', () => $('joinFields').classList.toggle('hidden'));
$('joinRoomBtn').addEventListener('click', () => socket.emit('joinRoom', { roomId: $('roomIdInput').value, playerName: $('playerName').value }));
$('startGameBtn').addEventListener('click', () => socket.emit('startGame'));
$('drawBtn').addEventListener('click', () => socket.emit('drawCard'));
$('unoBtn').addEventListener('click', () => socket.emit('callUno'));
$('copyRoomBtn').addEventListener('click', async () => { if (!state) return; try { await navigator.clipboard.writeText(state.roomId); showMessage('Room code copied!'); } catch { showMessage(`Share this room code: ${state.roomId}`); } });
$('leaveBtn').addEventListener('click', () => { socket.disconnect(); socket.connect(); enterLobby(); $('gameMessage').textContent = ''; });
$('playAgainBtn').addEventListener('click', enterLobby);
document.querySelectorAll('.pick').forEach(button => button.addEventListener('click', () => {
  if (pendingCardIndex === null) return;
  socket.emit('playCard', { cardIndex: pendingCardIndex, wildColor: button.dataset.color });
  pendingCardIndex = null; $('wildModal').classList.add('hidden');
}));
socket.on('state', render);
socket.on('gameError', message => showMessage(message, true));
socket.on('notice', message => showMessage(message));
socket.on('gameOver', ({ winner }) => { $('winnerText').textContent = `${winner} wins!`; $('gameOverModal').classList.remove('hidden'); });
socket.on('connect_error', () => showMessage('Could not connect to the game server. Please refresh.', true));
socket.on('disconnect', () => { if (state) showMessage('Connection lost. Reconnecting…', true); });
