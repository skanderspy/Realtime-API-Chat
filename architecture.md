# OpenAI Realtime API Tester - Architecture Documentation

This document provides a detailed overview of the system architecture, component design, data flows, and technical implementation details.

## 📋 Table of Contents

1. [System Overview](#system-overview)
2. [Architecture Diagram](#architecture-diagram)
3. [Component Architecture](#component-architecture)
4. [Data Flow](#data-flow)
5. [Audio Processing Pipeline](#audio-processing-pipeline)
6. [Event System](#event-system)
7. [State Management](#state-management)
8. [Implementation Details](#implementation-details)

---

## 🏗️ System Overview

The OpenAI Realtime API Tester is a full-duplex, event-driven application that enables real-time voice conversations with OpenAI's GPT models. It consists of two implementations:

1. **Web Client** (browser-based) - JavaScript/HTML/CSS
2. **Python Client** (CLI) - Python with PyAudio

Both implementations communicate with OpenAI's Realtime API via WebSocket for low-latency, bidirectional streaming.

### Key Characteristics

- **Event-Driven**: All operations are triggered by WebSocket events
- **Asynchronous**: Non-blocking audio processing and network I/O
- **Streaming**: Real-time audio chunk processing
- **Stateful**: Maintains conversation context and audio buffers

---

## 🎨 Architecture Diagram

\`\`\`mermaid
graph TB
    subgraph "Client Layer"
        UI["Web UI / CLI"]
        EventLog["Event Logger"]
        Visualizer["Audio Visualizer"]
    end
    
    subgraph "Application Layer"
        WS["WebSocket Manager"]
        AudioCapture["Audio Capture"]
        AudioPlayback["Audio Playback"]
        EventHandler["Event Handler"]
        StateManager["State Manager"]
    end
    
    subgraph "Processing Layer"
        Encoder["Audio Encoder<br/>(PCM16 → Base64)"]
        Decoder["Audio Decoder<br/>(Base64 → PCM16)"]
        Buffer["Audio Buffer Queue"]
        Worklet["AudioWorklet<br/>(Background Processing)"]
    end
    
    subgraph "External Services"
        RealtimeAPI["OpenAI Realtime API<br/>(WebSocket)"]
    end
    
    UI --> WS
    UI --> AudioCapture
    UI --> AudioPlayback
    
    AudioCapture --> Worklet
    Worklet --> Encoder
    Encoder --> WS
    
    WS --> RealtimeAPI
    RealtimeAPI --> WS
    
    WS --> EventHandler
    EventHandler --> Decoder
    Decoder --> Buffer
    Buffer --> AudioPlayback
    
    EventHandler --> EventLog
    EventHandler --> StateManager
    AudioCapture --> Visualizer
    
    StateManager --> UI
\`\`\`

---

## 🧩 Component Architecture

### 1. Web Client Components

#### **WebSocket Manager** (`connect()`, `disconnect()`, `sendMessage()`)

**Responsibilities:**
- Establish and maintain WebSocket connection
- Handle connection lifecycle (open, close, error)
- Send/receive JSON messages
- Automatic reconnection (future enhancement)

**Key Methods:**
\`\`\`javascript
async function connect() {
    ws = new WebSocket(REALTIME_API_URL, [
        'realtime',
        `openai-insecure-api-key.${API_KEY}`,
        'openai-beta.realtime-v1'
    ]);
    
    ws.addEventListener('open', handleWebSocketOpen);
    ws.addEventListener('message', handleWebSocketMessage);
    ws.addEventListener('error', handleWebSocketError);
    ws.addEventListener('close', handleWebSocketClose);
}
\`\`\`

#### **Audio Capture System**

**Components:**
- `navigator.mediaDevices.getUserMedia()` - Access microphone
- `AudioContext` - Web Audio API context
- `AudioWorkletNode` - Background audio processing
- Custom `AudioProcessor` worklet

**Flow:**
\`\`\`
Microphone → MediaStream → AudioContext → AudioWorklet → PCM16 → Base64 → WebSocket
\`\`\`

**AudioWorklet Implementation:**
\`\`\`javascript
class AudioProcessor extends AudioWorkletProcessor {
    process(inputs) {
        // Collect 4800 samples (200ms at 24kHz)
        // Convert Float32 → Int16 (PCM16)
        // Post message to main thread
    }
}
\`\`\`

#### **Audio Playback System**

**Components:**
- Base64 decoder
- PCM16 to Float32 converter
- AudioBuffer creation
- AudioBufferSource for playback

**Flow:**
\`\`\`
WebSocket → Base64 → ArrayBuffer → PCM16 → Float32 → AudioBuffer → Speaker
\`\`\`

**Implementation:**
\`\`\`javascript
async function playAllAudio() {
    // 1. Concatenate all buffered chunks
    const combined = concatenateChunks(audioQueue);
    
    // 2. Convert PCM16 to Float32
    const float32 = convertToFloat32(pcm16);
    
    // 3. Create AudioBuffer
    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    
    // 4. Play
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
}
\`\`\`

#### **Event Handler**

Centralized event processing for all server events:

\`\`\`javascript
function handleWebSocketMessage(event) {
    const data = JSON.parse(event.data);
    
    switch (data.type) {
        case 'response.output_audio.delta':
            handleAudioDelta(data);
            break;
        case 'response.output_audio.done':
            handleAudioDone(data);
            break;
        case 'conversation.item.input_audio_transcription.completed':
            displayUserTranscript(data.transcript);
            break;
        // ... more event handlers
    }
}
\`\`\`

#### **State Manager**

Global application state:

\`\`\`javascript
let ws = null;                      // WebSocket connection
let audioContext = null;            // Audio API context
let mediaStream = null;             // Microphone stream
let isRecording = false;            // Recording state
let audioQueue = [];                // Buffered audio chunks
let isPlaying = false;              // Playback state
let conversationHistory = [];       // Conversation transcript
\`\`\`

### 2. Python Client Components

#### **RealtimeClient Class**

Main orchestrator for Python implementation:

\`\`\`python
class RealtimeClient:
    def __init__(self, instructions, voice="alloy"):
        self.url = "wss://api.openai.com/v1/realtime"
        self.model = "gpt-realtime-mini-2025-10-06"
        self.ws = None
        self.audio_handler = AudioHandler()
        self.audio_buffer = b''
\`\`\`

**Key Methods:**
- `connect()` - Establish WebSocket connection
- `receive_events()` - Async event listener
- `handle_event()` - Event dispatcher
- `send_audio()` - Capture and stream audio
- `send_text()` - Send text messages

#### **AudioHandler Class**

PyAudio wrapper for audio I/O:

\`\`\`python
class AudioHandler:
    def __init__(self):
        self.p = pyaudio.PyAudio()
        self.chunk_size = 1024
        self.format = pyaudio.paInt16
        self.channels = 1
        self.rate = 24000
\`\`\`

**Key Methods:**
- `start_audio_stream()` - Open microphone
- `record_chunk()` - Capture audio chunk
- `play_audio()` - Play audio response

---

## 🔄 Data Flow

### Request Flow (User Speech → API)

\`\`\`mermaid
sequenceDiagram
    participant User
    participant Mic as Microphone
    participant Worklet as AudioWorklet
    participant Encoder as Base64 Encoder
    participant WS as WebSocket
    participant API as OpenAI API

    User->>Mic: Start Recording
    loop Every 200ms
        Mic->>Worklet: Float32 Audio Data
        Worklet->>Encoder: PCM16 Audio Data
        Encoder->>WS: Base64 String
        WS->>API: input_audio_buffer.append
    end
    
    API-->>WS: input_audio_buffer.speech_started
    API-->>WS: input_audio_buffer.speech_stopped
    API-->>WS: input_audio_buffer.committed
    API-->>WS: conversation.item.input_audio_transcription.completed
\`\`\`

### Response Flow (API → Audio Output)

\`\`\`mermaid
sequenceDiagram
    participant API as OpenAI API
    participant WS as WebSocket
    participant Handler as Event Handler
    participant Queue as Audio Queue
    participant Decoder as Base64 Decoder
    participant Player as Audio Playback

    API->>WS: response.created
    API->>WS: response.output_item.added
    
    loop Audio Chunks
        API->>WS: response.output_audio.delta
        WS->>Handler: Event
        Handler->>Decoder: Base64 String
        Decoder->>Queue: ArrayBuffer
    end
    
    API->>WS: response.output_audio.done
    WS->>Handler: Event
    Handler->>Queue: Get All Chunks
    Queue->>Player: Concatenated Audio
    Player->>User: Audio Output
\`\`\`

### Complete Conversation Flow

\`\`\`mermaid
sequenceDiagram
    participant User
    participant UI
    participant WS as WebSocket
    participant API as OpenAI API

    User->>UI: Click "Connect"
    UI->>WS: new WebSocket()
    WS->>API: Connect
    API-->>WS: session.created
    UI->>API: session.update
    API-->>UI: session.updated
    
    User->>UI: Click "Start Recording"
    UI->>API: Stream audio chunks
    
    Note over API: Server VAD Detection
    API-->>UI: speech_started
    User->>UI: Speaks...
    API-->>UI: speech_stopped
    API-->>UI: audio_buffer.committed
    API-->>UI: transcription.completed
    
    Note over API: Generate Response
    API-->>UI: response.created
    
    loop Audio Response
        API-->>UI: output_audio.delta
    end
    
    API-->>UI: output_audio.done
    UI->>User: Play Audio
    
    API-->>UI: audio_transcript.done
    UI->>User: Display Text
    
    API-->>UI: response.done
\`\`\`

---

## 🎵 Audio Processing Pipeline

### Input Processing (Capture)

\`\`\`
┌─────────────┐
│ Microphone  │
│  (Analog)   │
└──────┬──────┘
       │
       ▼
┌─────────────────────────┐
│  getUserMedia()         │
│  Sample Rate: 24kHz     │
│  Format: Float32        │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  AudioWorklet           │
│  Buffer: 4800 samples   │
│  Duration: 200ms        │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  Float32 → PCM16        │
│  Scale: ±1.0 → ±32768   │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  Base64 Encode          │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  WebSocket Transmission │
└─────────────────────────┘
\`\`\`

### Output Processing (Playback)

\`\`\`
┌─────────────────────────┐
│  WebSocket Receive      │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  Base64 Decode          │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  Queue in Buffer        │
│  (Multiple chunks)      │
└──────────┬──────────────┘
           │
           ▼ (on audio.done)
┌─────────────────────────┐
│  Concatenate Chunks     │
│  Total bytes: N         │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  PCM16 → Float32        │
│  Normalize: ±32768→±1.0 │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  Create AudioBuffer     │
│  Channels: 1 (mono)     │
│  Sample Rate: 24kHz     │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  AudioBufferSource      │
│  Connect to destination │
└──────────┬──────────────┘
           │
           ▼
┌─────────────┐
│  Speakers   │
│  (Analog)   │
└─────────────┘
\`\`\`

### Audio Format Specifications

| Property | Value | Description |
|----------|-------|-------------|
| **Format** | PCM16 | 16-bit Linear PCM |
| **Sample Rate** | 24,000 Hz | Samples per second |
| **Channels** | 1 (Mono) | Single channel audio |
| **Bit Depth** | 16 bits | 2 bytes per sample |
| **Encoding** | Little Endian | Byte order |
| **Transmission** | Base64 | Over WebSocket |
| **Chunk Size** | 4800 samples | 200ms at 24kHz |
| **Chunk Bytes** | 9600 bytes | 4800 × 2 bytes |

---

## 📡 Event System

### Event Categories

#### 1. Session Events
- `session.created` - Initial session established
- `session.updated` - Configuration updated

#### 2. Input Audio Events
- `input_audio_buffer.append` - Client sends audio chunk
- `input_audio_buffer.committed` - Audio input finalized
- `input_audio_buffer.speech_started` - VAD detected speech
- `input_audio_buffer.speech_stopped` - VAD detected silence

#### 3. Transcription Events
- `conversation.item.input_audio_transcription.delta` - Partial transcription
- `conversation.item.input_audio_transcription.completed` - Full user transcription

#### 4. Response Events
- `response.created` - Response generation started
- `response.output_item.added` - Output item created
- `response.content_part.added` - Content part added
- `response.output_audio.delta` - Audio chunk received
- `response.output_audio.done` - Audio complete
- `response.audio_transcript.done` - AI transcription complete
- `response.done` - Full response complete

#### 5. Error Events
- `error` - API or request errors
- `rate_limits.updated` - Rate limit information

### Event Flow State Machine

\`\`\`mermaid
stateDiagram-v2
    [*] --> Disconnected
    Disconnected --> Connecting: Click Connect
    Connecting --> Connected: session.created
    Connecting --> Error: Connection Failed
    Error --> Disconnected: Retry
    
    Connected --> Recording: Start Recording
    Recording --> ProcessingSpeech: speech_started
    ProcessingSpeech --> Recording: Continue
    ProcessingSpeech --> WaitingResponse: speech_stopped
    WaitingResponse --> ReceivingAudio: response.created
    ReceivingAudio --> PlayingAudio: output_audio.done
    PlayingAudio --> Connected: Playback Complete
    
    Connected --> Disconnected: Click Disconnect
\`\`\`

---

## 🗂️ State Management

### Application States

\`\`\`javascript
const ApplicationState = {
    // Connection states
    DISCONNECTED: 'disconnected',
    CONNECTING: 'connecting',
    CONNECTED: 'connected',
    ERROR: 'error',
    
    // Recording states
    IDLE: 'idle',
    RECORDING: 'recording',
    PROCESSING: 'processing',
    
    // Playback states
    BUFFERING: 'buffering',
    PLAYING: 'playing'
};
\`\`\`

### State Transitions

| From State | Event | To State | Side Effects |
|------------|-------|----------|--------------|
| DISCONNECTED | Click Connect | CONNECTING | Initialize WebSocket |
| CONNECTING | session.created | CONNECTED | Enable recording button |
| CONNECTED | Click Record | RECORDING | Start audio capture |
| RECORDING | speech_stopped | PROCESSING | Commit audio buffer |
| PROCESSING | response.created | BUFFERING | Initialize audio queue |
| BUFFERING | output_audio.delta | BUFFERING | Add to queue |
| BUFFERING | output_audio.done | PLAYING | Play concatenated audio |
| PLAYING | playback end | CONNECTED | Ready for next input |

---

## 💻 Implementation Details

### WebSocket Configuration

\`\`\`javascript
const ws = new WebSocket(
    'wss://api.openai.com/v1/realtime?model=gpt-realtime-mini-2025-10-06',
    [
        'realtime',
        'openai-insecure-api-key.<API_KEY>',
        'openai-beta.realtime-v1'
    ]
);
\`\`\`

### Session Configuration

\`\`\`javascript
{
    type: 'session.update',
    session: {
        modalities: ['text', 'audio'],
        instructions: 'System instructions...',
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
}
\`\`\`

### Audio Encoding/Decoding

**Encoding (Client):**
\`\`\`javascript
function arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
}
\`\`\`

**Decoding (Client):**
\`\`\`javascript
function base64ToArrayBuffer(base64) {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}
\`\`\`

### PCM16 ↔ Float32 Conversion

**PCM16 to Float32:**
\`\`\`javascript
for (let i = 0; i < pcm16.length; i++) {
    float32[i] = pcm16[i] / (pcm16[i] < 0 ? 0x8000 : 0x7FFF);
}
\`\`\`

**Float32 to PCM16:**
\`\`\`javascript
for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
}
\`\`\`

### Error Handling Strategy

\`\`\`javascript
// Connection errors
ws.addEventListener('error', (error) => {
    logEvent('error', 'WebSocket error');
    updateStatus('error', 'Connection failed');
    // Retry logic here
});

// API errors
if (data.type === 'error') {
    console.error('API Error:', data.error);
    logEvent('error', data.error.message);
}

// Response failures
if (data.response?.status === 'failed') {
    console.error('Response failed:', data.response.status_details);
    // Handle specific error types
}
\`\`\`

---

## 🎯 Performance Considerations

### Optimization Strategies

1. **Audio Buffering**
   - Queue chunks during streaming
   - Concatenate only when complete
   - Avoid multiple small playbacks

2. **Memory Management**
   - Clear audio queue after playback
   - Close AudioContext when done
   - Release MediaStream tracks

3. **Network Efficiency**
   - Send audio in 200ms chunks (optimal latency)
   - Use binary WebSocket frames
   - Base64 encoding (slight overhead vs. binary)

4. **UI Responsiveness**
   - AudioWorklet runs on separate thread
   - Non-blocking async operations
   - Throttled UI updates

### Resource Cleanup

\`\`\`javascript
function disconnect() {
    // Close WebSocket
    if (ws) {
        ws.close();
        ws = null;
    }
    
    // Stop audio capture
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }
    
    // Close audio context
    if (audioContext) {
        audioContext.close();
        audioContext = null;
    }
    
    // Clear buffers
    audioQueue = [];
    conversationHistory = [];
}
\`\`\`

---

## 🔮 Future Enhancements

1. **Error Recovery**
   - Automatic reconnection
   - Audio buffer persistence
   - Resume conversation state

2. **Advanced Features**
   - Function calling support
   - Multi-turn conversations
   - Voice activity visualization
   - Audio file upload

3. **Performance**
   - WebCodecs API for encoding
   - Opus codec support
   - Streaming text-to-speech

4. **User Experience**
   - Dark mode toggle
   - Custom themes
   - Keyboard shortcuts
   - Mobile responsive design

---

## 📚 References

- [OpenAI Realtime API Docs](https://platform.openai.com/docs/guides/realtime)
- [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- [WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)
- [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)
- [PCM Audio Format](https://en.wikipedia.org/wiki/Pulse-code_modulation)
