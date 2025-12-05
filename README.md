# OpenAI Realtime API Tester

A modern, interactive web application for testing OpenAI's Realtime API with real-time voice interactions. This project provides both a web-based interface and a Python implementation for bi-directional audio conversations with GPT-4 models.

![OpenAI Realtime API](https://img.shields.io/badge/OpenAI-Realtime%20API-00A67E?style=flat-square&logo=openai)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)

## ✨ Features

### Web Interface
- 🎙️ **Real-time Voice Interaction** - Live audio conversations with AI
- 🔊 **Audio Playback** - Hear AI responses in real-time
- 📝 **Live Transcription** - See conversation transcripts as you speak
- 📊 **Event Logging** - Monitor all WebSocket events in real-time
- 🎨 **Modern UI** - Clean, responsive design with visual feedback
- 💾 **Download Transcripts** - Export conversation history
- 🎚️ **Audio Visualizer** - Visual feedback during recording

### Python Client
- 🐍 **Python Implementation** - Async WebSocket client using `websockets`
- 🎤 **PyAudio Integration** - Direct audio capture and playback
- 🔄 **Server VAD** - Automatic speech detection
- 📜 **Transcription** - Automatic Whisper transcription of user input
- ⚙️ **Configurable** - Customizable voice, temperature, and VAD settings

## 🚀 Quick Start

### Prerequisites

- Modern web browser (Chrome, Firefox, Edge, Safari)
- Python 3.8+ (for Python implementation)
- OpenAI API key with Realtime API access
- Microphone access

### Web Application Setup

1. **Clone or download this repository**
   ```bash
   cd RealtimeAPI
   ```

2. **Configure your API key**
   
   Open `script.js` and update the API key:
   ```javascript
   const API_KEY = 'your-api-key-here';
   ```

3. **Start a local server**
   ```bash
   # Using Python
   python -m http.server 3000
   
   # Or using Node.js
   npx http-server -p 3000
   ```

4. **Open in browser**
   
   Navigate to `http://localhost:3000` in your web browser

5. **Start Using**
   - Click **Connect** to establish WebSocket connection
   - Click **Start Recording** to begin speaking
   - The AI will respond with audio when you finish speaking
   - View transcripts in the **Conversation** panel

### Python Client Setup

1. **Install dependencies**
   ```bash
   pip install websockets pyaudio python-dotenv
   ```

2. **Set up environment**
   
   Create a `.env` file:
   ```env
   OPENAI_API_KEY=your-api-key-here
   ```

3. **Run the client**
   ```bash
   python example.py
   ```

4. **Commands**
   - `a` - Record and send audio
   - `t` - Send text message
   - `q` - Quit application

## 📁 Project Structure

```
RealtimeAPI/
├── index.html          # Main web interface
├── script.js           # WebSocket client & audio handling
├── style.css           # Modern UI styling
├── audio-test.html     # Audio testing utility
├── example.py          # Python implementation
└── README.md           # This file
```

## 🔧 Configuration

### Web Client Configuration

In `script.js`, you can customize:

```javascript
// Model Selection
const REALTIME_API_URL = 'wss://api.openai.com/v1/realtime?model=gpt-realtime-mini-2025-10-06';

// Session Configuration
session: {
    modalities: ['text', 'audio'],
    voice: 'alloy',                    // alloy, echo, shimmer, ash, ballad, coral, sage, verse
    input_audio_format: 'pcm16',
    output_audio_format: 'pcm16',
    temperature: 0.8,
    max_response_output_tokens: 4096,
    turn_detection: {
        type: 'server_vad',
        threshold: 0.5,                // 0.0-1.0
        prefix_padding_ms: 300,
        silence_duration_ms: 500
    }
}
```

### Python Client Configuration

In `example.py`, customize:

```python
client = RealtimeClient(
    instructions="Your custom instructions",
    voice="ash"  # alloy, echo, shimmer, ash, ballad, coral, sage, verse
)

# VAD Configuration
VAD_config = {
    "type": "server_vad",
    "threshold": 0.5,
    "prefix_padding_ms": 300,
    "silence_duration_ms": 600
}
```

## 🎯 Available Voices

- **alloy** - Neutral, balanced
- **echo** - Warm, expressive
- **shimmer** - Clear, articulate  
- **ash** - Relaxed, natural
- **ballad** - Smooth, theatrical
- **coral** - Friendly, upbeat
- **sage** - Wise, calm
- **verse** - Poetic, expressive

## 🛠️ Technical Details

### Audio Specifications

- **Format**: PCM16 (16-bit Linear PCM)
- **Sample Rate**: 24,000 Hz
- **Channels**: Mono (1 channel)
- **Encoding**: Base64 for WebSocket transmission

### WebSocket Events Handled

**Client → Server:**
- `session.update` - Configure session settings
- `input_audio_buffer.append` - Send audio chunks
- `input_audio_buffer.commit` - Finalize audio input (manual VAD)
- `response.create` - Request AI response
- `conversation.item.create` - Send text messages

**Server → Client:**
- `session.created` / `session.updated` - Session status
- `input_audio_buffer.speech_started` / `speech_stopped` - VAD events
- `conversation.item.input_audio_transcription.completed` - User speech transcription
- `response.output_audio.delta` - Audio response chunks
- `response.output_audio.done` - Audio response complete
- `response.audio_transcript.done` - AI response transcription
- `response.done` - Response complete
- `error` - Error events

## 🔍 Troubleshooting

### No Audio Output

1. **Check model access**: Ensure your API key has access to the Realtime API
2. **Verify model name**: Use `gpt-realtime-mini-2025-10-06` or latest available model
3. **Check console**: Look for error messages in browser DevTools (F12)
4. **Audio permissions**: Ensure browser has microphone permissions
5. **Speaker volume**: Check system audio settings

### Connection Issues

1. **API Key**: Verify your API key is valid and has Realtime API access
2. **CORS**: Use a local server (not `file://` protocol)
3. **Network**: Check for firewall or proxy blocking WebSocket connections
4. **Browser**: Try a different browser (Chrome recommended)

### Response Failed Errors

- **Model not found**: Update `REALTIME_API_URL` to use the latest model
- **Rate limits**: Check your OpenAI account usage limits
- **Invalid request**: Review session configuration parameters

### Python Client Issues

1. **PyAudio installation**: 
   ```bash
   # Windows
   pip install pipwin
   pipwin install pyaudio
   
   # macOS
   brew install portaudio
   pip install pyaudio
   
   # Linux
   sudo apt-get install portaudio19-dev python3-pyaudio
   ```

2. **Websockets version**: Use `websockets<14.0`
   ```bash
   pip install 'websockets<14.0'
   ```

## 📊 Browser Console Debugging

Open DevTools (F12) to see detailed logs:

```javascript
// Event logs show:
📨 Event: response.output_audio.delta
🎵 OUTPUT Audio delta received!
Buffer now has 5 chunks (12800 bytes)
🎵 OUTPUT Audio done!
▶️ Playing...
```

## 🔐 Security Notes

- **Never commit API keys** to version control
- **Use environment variables** for API keys in production
- **Rotate keys regularly** following security best practices
- **Monitor usage** in your OpenAI dashboard

## 📚 Resources

- [OpenAI Realtime API Documentation](https://platform.openai.com/docs/guides/realtime)
- [API Reference](https://platform.openai.com/docs/api-reference/realtime)
- [WebSocket API Events](https://platform.openai.com/docs/api-reference/realtime-client-events)

## 🤝 Contributing

Contributions are welcome! Feel free to:

- Report bugs
- Suggest features
- Submit pull requests
- Improve documentation

## 📄 License

This project is open source and available under the MIT License.

## 🙏 Acknowledgments

Built with:
- [OpenAI Realtime API](https://platform.openai.com/docs/guides/realtime)
- Web Audio API
- WebSocket API
- Modern CSS & JavaScript

---

**Note**: This is a testing and development tool. For production applications, implement proper error handling, authentication, and security measures.
