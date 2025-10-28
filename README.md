# MySynth-Drums - Sols Sound Machine

A modern web-based synthesizer with a 16-pad grid interface built with React, Vite, and WebAudio API.

## 🎹 Features

- **16-Pad Grid**: Trigger sounds with mouse/touch or keyboard keys (Q/W/E/R, A/S/D/F, U/I/O/P, H/J/K/L)
- **WebAudio Synthesis**: Real-time audio synthesis with oscillators and envelope control
- **ADSR Envelope**: Full Attack, Decay, Sustain, Release parameter control
- **Waveform Selection**: Choose between different oscillator waveforms
- **VCA Master Volume**: Global volume control for all sounds
- **Dark Theme**: Modern, professional interface with custom gradients
- **Split Layout**: Organized pad groups (1-8, 9-16) with dedicated control panel

## 🎨 Design

- **Dark UI**: Professional dark theme with excellent contrast
- **Custom Gradients**: Beautiful blue-to-purple gradients for active pads (#5288FB → #592B73)
- **Modern Typography**: Inter + JetBrains Mono for clean, readable interface
- **Responsive Design**: Perfect 100x100px pads with 8px spacing
- **Smooth Animations**: Tactile feedback with scaling and glow effects

## 🚀 Getting Started

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone https://github.com/YOUR_USERNAME/mysynth-drums.git
cd mysynth-drums
```

2. Install dependencies:
```bash
npm install
```

3. Start the development server:
```bash
npm run dev
```

4. Open [http://localhost:5173](http://localhost:5173) in your browser

## 🎛️ Usage

### Pad Triggers
- **Mouse/Touch**: Click or tap any pad to trigger a sound
- **Keyboard**: Use the mapped keys to trigger pads:
  - Pads 1-4: Q, W, E, R
  - Pads 5-8: A, S, D, F
  - Pads 9-12: U, I, O, P
  - Pads 13-16: H, J, K, L

### Controls
- **Oscillator**: Select waveform type
- **Transpose**: Adjust pitch in semitones (-24 to +24)
- **ADSR Envelope**: Control attack, decay, sustain, and release
- **VCA**: Master volume control

## 🛠️ Built With

- **React 18** - UI Framework
- **Vite** - Build tool and dev server
- **Tailwind CSS** - Utility-first CSS framework
- **WebAudio API** - Real-time audio synthesis
- **Inter & JetBrains Mono** - Modern typography

## 📁 Project Structure

```
mysynth-drums/
├── src/
│   ├── App.jsx           # Main application component
│   ├── BasicSynth.jsx    # Core synthesizer logic and UI
│   ├── index.css         # Global styles and custom CSS
│   └── main.jsx          # React entry point
├── public/               # Static assets
├── package.json          # Dependencies and scripts
└── README.md            # This file
```

## 🎵 Audio Engine

The synthesizer uses the WebAudio API to create:
- **Oscillators**: Generate base waveforms (sine, sawtooth)
- **Gain Nodes**: Handle ADSR envelope shaping and master volume
- **Real-time Parameter Control**: All synthesis parameters are logged for potential hardware integration

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

## 🎯 Future Enhancements

- [ ] Additional waveforms and synthesis methods
- [ ] Pattern sequencer for rhythm programming
- [ ] Effects processing (reverb, delay, filters)
- [ ] MIDI controller support
- [ ] Sample loading and playback
- [ ] Recording and export functionality
- [ ] Preset management system

---

**MySynth-Drums** - Making music creation accessible through modern web technology! 🎶

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
