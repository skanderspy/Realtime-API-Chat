// OpenAI Realtime API Configuration
const REALTIME_API_URL = 'wss://api.openai.com/v1/realtime?model=gpt-realtime-mini-2025-10-06';
const API_KEY = 'INSERT_YOUR_API_KEY_HERE'; // ⚠️ DO NOT COMMIT YOUR ACTUAL API KEY

// Application State
let ws = null;
let audioContext = null;
let mediaStream = null;
let isRecording = false;
let audioQueue = [];
let isPlaying = false;
let conversationHistory = [];

// DOM Elements
const elements = {
    connectBtn: document.getElementById('connectBtn'),
    disconnectBtn: document.getElementById('disconnectBtn'),
    startRecordingBtn: document.getElementById('startRecordingBtn'),
    stopRecordingBtn: document.getElementById('stopRecordingBtn'),
    statusIndicator: document.getElementById('statusIndicator'),
    transcriptionContainer: document.getElementById('transcriptionContainer'),
    eventLog: document.getElementById('eventLog'),
    clearLogBtn: document.getElementById('clearLogBtn'),
    downloadTranscriptBtn: document.getElementById('downloadTranscriptBtn'),
    audioVisualizer: document.getElementById('audioVisualizer')
};

// Initialize Application
function init() {
    attachEventListeners();
    logEvent('info', 'Application initialized. Click Connect to begin.');
}

// Attach event listeners
function attachEventListeners() {
    elements.connectBtn.addEventListener('click', connect);
    elements.disconnectBtn.addEventListener('click', disconnect);
    elements.startRecordingBtn.addEventListener('click', startRecording);
    elements.stopRecordingBtn.addEventListener('click', stopRecording);
    elements.clearLogBtn.addEventListener('click', clearLog);
    elements.downloadTranscriptBtn.addEventListener('click', downloadTranscript);
}

// Connect to WebSocket
async function connect() {
    try {
        updateStatus('connecting', 'Connecting...');
        logEvent('info', 'Connecting to OpenAI Realtime API...');

        ws = new WebSocket(REALTIME_API_URL, [
            'realtime',
            `openai-insecure-api-key.${API_KEY}`,
            'openai-beta.realtime-v1'
        ]);

        ws.addEventListener('open', handleWebSocketOpen);
        ws.addEventListener('message', handleWebSocketMessage);
        ws.addEventListener('error', handleWebSocketError);
        ws.addEventListener('close', handleWebSocketClose);

    } catch (error) {
        logEvent('error', `Connection failed: ${error.message}`);
        updateStatus('error', 'Connection failed');
    }
}

// Disconnect from WebSocket
function disconnect() {
    if (ws) {
        ws.close();
        ws = null;
    }
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }
    updateStatus('disconnected', 'Disconnected');
    elements.connectBtn.disabled = false;
    elements.disconnectBtn.disabled = true;
    elements.startRecordingBtn.disabled = true;
    elements.stopRecordingBtn.disabled = true;
    logEvent('info', 'Disconnected');
}

// Handle WebSocket open
function handleWebSocketOpen(event) {
    logEvent('success', 'Connected to OpenAI Realtime API');
    updateStatus('connected', 'Connected');

    elements.connectBtn.disabled = true;
    elements.disconnectBtn.disabled = false;
    elements.startRecordingBtn.disabled = false;

    // Send initial configuration
    sendMessage({
        type: 'session.update',
        session: {
            modalities: ['text', 'audio'],
            instructions: 'You are a helpful AI assistant. Always respond with both text and audio. Respond naturally and conversationally.',
            voice: 'alloy',
            input_audio_format: 'pcm16',
            output_audio_format: 'pcm16',
            input_audio_transcription: {
                model: 'whisper-1'
            },
            turn_detection: {
                type: 'server_vad',
                threshold: 0.5,
                prefix_padding_ms: 300,
                silence_duration_ms: 500
            },
            temperature: 0.8,
            max_response_output_tokens: 4096
        }
    });
}

// Handle WebSocket message
function handleWebSocketMessage(event) {
    try {
        const data = JSON.parse(event.data);
        logEvent('info', `Received: ${data.type}`);
        console.log('📨 Event:', data.type, data);

        switch (data.type) {
            case 'session.created':
            case 'session.updated':
                logEvent('success', 'Session ready');
                console.log('Session config:', data.session);
                break;

            case 'conversation.item.created':
                logEvent('info', 'Conversation item created');
                console.log('Item:', data.item);
                break;

            case 'response.created':
                logEvent('info', 'Response created');
                console.log('📋 Response created - Full data:', JSON.stringify(data, null, 2));
                console.log('Response modalities:', data.response?.modalities);
                console.log('Response output:', data.response?.output);
                break;

            case 'response.output_item.added':
                const contentType = data.item?.content?.[0]?.type || data.item?.type || 'unknown';
                logEvent('info', `Output item added: ${contentType}`);
                console.log('📋 Output item - Full data:', JSON.stringify(data, null, 2));
                console.log('Content type:', contentType);
                if (data.item?.content) {
                    console.log('Content parts:', data.item.content.map(c => c.type));
                }
                break;

            case 'response.content_part.added':
                logEvent('info', 'Content part added');
                console.log('📋 Content part - Full data:', JSON.stringify(data, null, 2));
                break;

            case 'response.audio.delta':
                console.log('🎵 Audio delta received!');
                handleAudioDelta(data);
                break;

            case 'response.audio.done':
                console.log('🎵 Audio done!');
                handleAudioDone(data);
                break;

            case 'response.output_audio.delta':
                console.log('🎵 OUTPUT Audio delta received!');
                console.log('Audio delta data:', data);
                handleAudioDelta(data);
                break;

            case 'response.output_audio.done':
                console.log('🎵 OUTPUT Audio done!');
                handleAudioDone(data);
                break;

            case 'response.audio_transcript.delta':
                logEvent('info', '📝 Transcript delta');
                console.log('Transcript delta:', data.delta);
                break;

            case 'response.audio_transcript.done':
                if (data.transcript) {
                    logEvent('success', '📝 Transcript complete');
                    addMessage('assistant', data.transcript);
                }
                break;

            case 'conversation.item.input_audio_transcription.delta':
                logEvent('info', '📝 User speech delta');
                console.log('🎤 Input transcription delta - Full data:', JSON.stringify(data, null, 2));
                break;

            case 'conversation.item.input_audio_transcription.completed':
                console.log('🎤 Input transcription completed - Full data:', JSON.stringify(data, null, 2));
                if (data.transcript) {
                    logEvent('success', '📝 User said: ' + data.transcript);
                    addMessage('user', data.transcript);
                }
                break;

            case 'response.text.delta':
                logEvent('info', '📝 Text delta');
                console.log('Text delta:', data.delta);
                break;

            case 'response.text.done':
                if (data.text) {
                    logEvent('success', '📝 Text complete');
                    addMessage('assistant', data.text);
                }
                break;

            case 'response.content_part.done':
                logEvent('info', 'Content part done');
                console.log('Content part done:', data.part);
                break;

            case 'response.output_item.done':
                logEvent('info', 'Output item done');
                console.log('Output item done:', data.item);
                break;

            case 'response.done':
                logEvent('success', 'Response complete');
                console.log('📋 Response done - Full data:', JSON.stringify(data, null, 2));

                // Check if response failed
                if (data.response?.status === 'failed') {
                    logEvent('error', '❌ Response FAILED!');
                    console.error('❌ RESPONSE FAILED!');
                    console.error('Error details:', data.response.status_details);
                    if (data.response.status_details?.error) {
                        console.error('Error message:', data.response.status_details.error.message);
                        console.error('Error type:', data.response.status_details.error.type);
                        console.error('Error code:', data.response.status_details.error.code);
                        logEvent('error', `API Error: ${data.response.status_details.error.message || data.response.status_details.error.type}`);
                    }
                }
                break;

            case 'input_audio_buffer.committed':
                logEvent('success', 'Audio buffer committed');
                sendMessage({
                    type: 'response.create',
                    response: {
                        modalities: ['text', 'audio'],
                        instructions: 'Please respond with audio.'
                    }
                });
                break;

            case 'input_audio_buffer.speech_started':
                logEvent('info', '🎤 Speech detected');
                break;

            case 'input_audio_buffer.speech_stopped':
                logEvent('info', '🎤 Speech ended');
                break;

            case 'rate_limits.updated':
                console.log('Rate limits:', data.rate_limits);
                break;

            case 'error':
                logEvent('error', `API Error: ${JSON.stringify(data.error)}`);
                console.error('API Error:', data.error);
                break;

            default:
                console.log('⚠️ Unhandled event:', data.type, data);
                break;
        }
    } catch (error) {
        logEvent('error', `Error parsing message: ${error.message}`);
        console.error('Parse error:', error);
    }
}

// Handle WebSocket error
function handleWebSocketError(error) {
    logEvent('error', `WebSocket error`);
    updateStatus('error', 'Connection error');
}

// Handle WebSocket close
function handleWebSocketClose(event) {
    logEvent('info', `WebSocket closed`);
    updateStatus('disconnected', 'Disconnected');
    elements.connectBtn.disabled = false;
    elements.disconnectBtn.disabled = true;
    elements.startRecordingBtn.disabled = true;
    elements.stopRecordingBtn.disabled = true;
}

// Send message over WebSocket
function sendMessage(message) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(message));
        console.log('📤 Sent:', message.type);
    }
}

// Handle audio delta - BUFFER ONLY
function handleAudioDelta(data) {
    console.log('🎵 Audio delta received', data);

    // The audio data might be in data.delta or data.audio
    const audioData = data.delta || data.audio;

    if (!audioData) {
        console.warn('No audio data in delta:', data);
        return;
    }

    try {
        const audioBuffer = base64ToArrayBuffer(audioData);
        audioQueue.push(audioBuffer);
        logEvent('success', `✓ Buffered ${audioQueue.length} chunks`);
        console.log(`Buffer now has ${audioQueue.length} chunks (${audioBuffer.byteLength} bytes)`);
    } catch (error) {
        logEvent('error', `Audio error: ${error.message}`);
        console.error('Audio error:', error);
    }
}

// Handle audio done - PLAY NOW
function handleAudioDone(data) {
    console.log(`🔊 Audio done! Playing ${audioQueue.length} chunks`);
    logEvent('success', '🎵  Audio complete - playing...');

    if (audioQueue.length > 0) {
        playAllAudio();
    }
}

// Play all buffered audio
async function playAllAudio() {
    if (isPlaying) return;

    isPlaying = true;
    console.log(`🔊 Concatenating ${audioQueue.length} chunks`);

    try {
        // Concatenate all chunks
        const totalSize = audioQueue.reduce((sum, chunk) => sum + chunk.byteLength, 0);
        const combined = new Uint8Array(totalSize);
        let offset = 0;

        while (audioQueue.length > 0) {
            const chunk = audioQueue.shift();
            combined.set(new Uint8Array(chunk), offset);
            offset += chunk.byteLength;
        }

        console.log(`Total audio: ${totalSize} bytes`);

        // Play
        const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
        const pcm16 = new Int16Array(combined.buffer);
        const float32 = new Float32Array(pcm16.length);

        // Convert to float
        for (let i = 0; i < pcm16.length; i++) {
            float32[i] = pcm16[i] / (pcm16[i] < 0 ? 0x8000 : 0x7FFF);
        }

        const buffer = ctx.createBuffer(1, float32.length, 24000);
        buffer.getChannelData(0).set(float32);

        console.log(`Duration: ${buffer.duration.toFixed(2)}s`);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => {
            console.log('✅ Playback done');
            ctx.close();
            isPlaying = false;
        };
        source.start();

        console.log('▶️ Playing...');
        logEvent('info', '🔊 Audio playing');

    } catch (error) {
        logEvent('error', `Playback error: ${error.message}`);
        console.error('Playback error:', error);
        isPlaying = false;
    }
}

// Start recording
async function startRecording() {
    try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
            audio: { sampleRate: 24000, channelCount: 1 }
        });

        audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
        const source = audioContext.createMediaStreamSource(mediaStream);

        await audioContext.audioWorklet.addModule(createWorkletURL());

        const worklet = new AudioWorkletNode(audioContext, 'audio-processor');

        worklet.port.onmessage = (e) => {
            if (ws && ws.readyState === WebSocket.OPEN) {
                sendMessage({
                    type: 'input_audio_buffer.append',
                    audio: arrayBufferToBase64(e.data)
                });
            }
        };

        source.connect(worklet);
        worklet.connect(audioContext.destination);

        isRecording = true;
        elements.startRecordingBtn.disabled = true;
        elements.stopRecordingBtn.disabled = false;
        elements.audioVisualizer.classList.add('active');

        logEvent('success', 'Recording started');
    } catch (error) {
        logEvent('error', `Recording failed: ${error.message}`);
    }
}

// Stop recording
function stopRecording() {
    if (audioContext) {
        audioContext.close();
        audioContext = null;
    }
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }

    elements.startRecordingBtn.disabled = false;
    elements.stopRecordingBtn.disabled = true;
    elements.audioVisualizer.classList.remove('active');

    logEvent('info', 'Recording stopped');
}

// Create worklet
function createWorkletURL() {
    const code = `
        class AudioProcessor extends AudioWorkletProcessor {
            constructor() {
                super();
                this.buffer = new Float32Array(4800);
                this.index = 0;
            }
            
            process(inputs) {
                const input = inputs[0];
                if (input.length > 0) {
                    const channel = input[0];
                    for (let i = 0; i < channel.length; i++) {
                        this.buffer[this.index++] = channel[i];
                        if (this.index >= 4800) {
                            const pcm16 = new Int16Array(4800);
                            for (let j = 0; j < 4800; j++) {
                                const s = Math.max(-1, Math.min(1, this.buffer[j]));
                                pcm16[j] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                            }
                            this.port.postMessage(pcm16.buffer);
                            this.index = 0;
                        }
                    }
                }
                return true;
            }
        }
        registerProcessor('audio-processor', AudioProcessor);
    `;
    return URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
}

// Convert base64 to ArrayBuffer
function base64ToArrayBuffer(base64) {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

// Convert ArrayBuffer to base64
function arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
}

// Add message
function addMessage(role, text) {
    const empty = elements.transcriptionContainer.querySelector('.empty-state');
    if (empty) empty.remove();

    conversationHistory.push({ role, text, timestamp: new Date().toISOString() });

    const msg = document.createElement('div');
    msg.className = `message ${role}`;

    const label = document.createElement('div');
    label.className = 'message-label';
    label.textContent = role === 'user' ? 'You' : 'Assistant';

    const content = document.createElement('div');
    content.className = 'message-text';
    content.textContent = text;

    msg.appendChild(label);
    msg.appendChild(content);
    elements.transcriptionContainer.appendChild(msg);
    elements.transcriptionContainer.scrollTop = elements.transcriptionContainer.scrollHeight;
}

// Download transcript
function downloadTranscript() {
    if (conversationHistory.length === 0) {
        logEvent('warning', 'No conversation to download');
        return;
    }

    const text = conversationHistory.map(m =>
        `[${new Date(m.timestamp).toLocaleString()}] ${m.role === 'user' ? 'You' : 'Assistant'}: ${m.text}`
    ).join('\n\n');

    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `conversation-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);

    logEvent('success', 'Downloaded transcript');
}

// Update status
function updateStatus(status, text) {
    elements.statusIndicator.className = `status-indicator ${status}`;
    elements.statusIndicator.querySelector('.status-text').textContent = text;
}

// Log event
function logEvent(type, message) {
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;

    const time = document.createElement('span');
    time.className = 'log-time';
    time.textContent = new Date().toLocaleTimeString();

    const msg = document.createElement('span');
    msg.className = 'log-message';
    msg.textContent = message;

    entry.appendChild(time);
    entry.appendChild(msg);
    elements.eventLog.appendChild(entry);
    elements.eventLog.scrollTop = elements.eventLog.scrollHeight;
}

// Clear log
function clearLog() {
    elements.eventLog.innerHTML = '';
    logEvent('info', 'Log cleared');
}

// Initialize
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
