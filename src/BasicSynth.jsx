import React, { useState, useRef, useEffect } from "react";

// Sols Sound Machine 
// - Default export React component
// - Tailwind CSS classes used for layout/styling
// - Simple WebAudio implementation to demonstrate parameter flow
// - Pads: 16 pads (4x4), each triggers a note
// - Controls: Waveform selector (Sine / SquareSaw), Pitch (transpose semitones),
//   ADSR sliders, VCA (master volume)
//
// Usage: Drop this file into a Create React App / Vite React project that
// has Tailwind configured. Import and render <BasicSynth /> in your app.

// Helper: convert MIDI note number to frequency
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

const DEFAULT_ADSR = { attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.3 };

// Note names for display
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Convert MIDI note to note name
const midiToNoteName = (midi) => {
  const octave = Math.floor(midi / 12) - 1;
  const noteIndex = midi % 12;
  return NOTE_NAMES[noteIndex] + octave;
};

// Waveform Visualizer Component
function WaveformVisualizer({ audioContext, analyzerNode, activeNotes }) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);

  useEffect(() => {
    if (!audioContext || !analyzerNode || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const bufferLength = analyzerNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const timeDataArray = new Uint8Array(bufferLength);

    const draw = () => {
      // Get frequency and time domain data
      analyzerNode.getByteFrequencyData(dataArray);
      analyzerNode.getByteTimeDomainData(timeDataArray);

      // Clear canvas
      ctx.fillStyle = '#1F2937';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw waveform (time domain)
      ctx.strokeStyle = '#8B5CF6';
      ctx.lineWidth = 2;
      ctx.beginPath();

      const sliceWidth = canvas.width / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = timeDataArray[i] / 128.0;
        const y = (v * canvas.height) / 2;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }

        x += sliceWidth;
      }

      ctx.stroke();

      // Draw frequency spectrum (background)
      ctx.fillStyle = 'rgba(139, 92, 246, 0.1)';
      const barWidth = canvas.width / bufferLength;
      
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height * 0.8;
        ctx.fillRect(i * barWidth, canvas.height - barHeight, barWidth, barHeight);
      }

      // Draw active notes
      if (activeNotes.length > 0) {
        ctx.fillStyle = '#A855F7';
        ctx.font = 'bold 16px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        
        const noteText = activeNotes.join(', ');
        const textWidth = ctx.measureText(noteText).width;
        
        // Background for notes
        ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
        ctx.fillRect(10, 10, textWidth + 20, 30);
        
        // Note text
        ctx.fillStyle = '#E879F9';
        ctx.fillText(noteText, 20, 30);
      }

      // Draw title
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Waveform Visualizer', canvas.width - 10, 20);

      animationRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [audioContext, analyzerNode, activeNotes]);

  return (
    <div className="mb-6">
      <div className="bg-gray-800 rounded-lg p-2 border border-gray-600">
        <canvas
          ref={canvasRef}
          width={800}
          height={100}
          className="w-full h-24 bg-gray-900 rounded border border-gray-700"
          style={{ imageRendering: 'high-quality' }}
        />
      </div>
    </div>
  );
}

// Keyboard mapping for pads
const KEY_MAP = {
  'q': 0, 'w': 1, 'e': 2, 'r': 3,
  'a': 4, 's': 5, 'd': 6, 'f': 7,
  'u': 8, 'i': 9, 'o': 10, 'p': 11,
  'h': 12, 'j': 13, 'k': 14, 'l': 15
};

const PAD_KEYS = ['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'U', 'I', 'O', 'P', 'H', 'J', 'K', 'L'];

export default function BasicSynth() {
  // Global synth state
  const [waveform, setWaveform] = useState("sine"); // "sine" or "sawtooth" (SquareSaw)
  const [transpose, setTranspose] = useState(0); // semitones
  const [adsr, setAdsr] = useState(DEFAULT_ADSR);
  const [vca, setVca] = useState(0.8);
  const [activePads, setActivePads] = useState(new Set());
  const [activeNotes, setActiveNotes] = useState([]);

  // Audio context and active nodes
  const audioCtxRef = useRef(null);
  const masterGainRef = useRef(null);
  const analyzerRef = useRef(null);

  // Keep track of active notes (for note off / release)
  const activeNodesRef = useRef({});

  useEffect(() => {
    // lazy init AudioContext on mount
    if (!audioCtxRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtxRef.current = new AC();
      
      // Create master gain node
      masterGainRef.current = audioCtxRef.current.createGain();
      masterGainRef.current.gain.value = vca;
      
      // Create analyzer node for visualization
      analyzerRef.current = audioCtxRef.current.createAnalyser();
      analyzerRef.current.fftSize = 2048;
      analyzerRef.current.smoothingTimeConstant = 0.8;
      
      // Connect: masterGain -> analyzer -> destination
      masterGainRef.current.connect(analyzerRef.current);
      analyzerRef.current.connect(audioCtxRef.current.destination);
    }
    return () => {
      // do not close audio context automatically (let page manage it)
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (masterGainRef.current) masterGainRef.current.gain.value = vca;
  }, [vca]);

  // Keyboard event listeners
  useEffect(() => {
    const handleKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if (KEY_MAP.hasOwnProperty(key) && !e.repeat) {
        const padIndex = KEY_MAP[key];
        if (!audioCtxRef.current) return;
        if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
        setActivePads(prev => new Set(prev).add(padIndex));
        playPad(padIndex, 1);
      }
    };

    const handleKeyUp = (e) => {
      const key = e.key.toLowerCase();
      if (KEY_MAP.hasOwnProperty(key)) {
        const padIndex = KEY_MAP[key];
        setActivePads(prev => {
          const newSet = new Set(prev);
          newSet.delete(padIndex);
          return newSet;
        });
        noteOff(padIndex);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [waveform, transpose, adsr, vca]);

  // Pad layout: 4x4, map to a small range of MIDI notes starting at C4 (60)
  const padNotes = Array.from({ length: 16 }, (_, i) => 60 + i); // 60..75

  function playPad(index, velocity = 1) {
    const midi = padNotes[index] + transpose;
    const freq = midiToFreq(midi);
    const noteName = midiToNoteName(midi);
    const now = audioCtxRef.current.currentTime;

    // create oscillator
    const osc = audioCtxRef.current.createOscillator();
    // map 'squareSaw' to sawtooth for this demo
    osc.type = waveform === "sine" ? "sine" : "sawtooth";
    osc.frequency.setValueAtTime(freq, now);

    // create VCA (gain node) for ADSR
    const envGain = audioCtxRef.current.createGain();
    envGain.gain.setValueAtTime(0.0001, now);

    // connect nodes: osc -> envGain -> masterGain -> destination
    osc.connect(envGain);
    envGain.connect(masterGainRef.current);

    // Add to active notes
    setActiveNotes(prev => [...prev.filter(note => note !== noteName), noteName]);

    // Start oscillator
    osc.start(now);

    // ADSR envelope scheduling
    const a = Math.max(0, adsr.attack);
    const d = Math.max(0, adsr.decay);
    const s = Math.min(Math.max(0, adsr.sustain), 1);
    const r = Math.max(0, adsr.release);

    // Attack
    envGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, velocity), now + Math.max(0.001, a));
    // Decay -> Sustain
    envGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, velocity * s), now + Math.max(0.001, a + d));

    // store nodes so we can trigger release on noteOff
    activeNodesRef.current[index] = { osc, envGain, startTime: now, releaseTime: r, noteName };

    // Log parameters being sent to the hypothetical synthesis engine
    console.log("TRIGGER PAD", {
      index,
      midi,
      freq: Number(freq.toFixed(3)),
      waveform,
      velocity,
      adsr: { attack: a, decay: d, sustain: s, release: r },
      vca,
    });

    // For pads that act like one-shot samples, optionally schedule auto-release (not necessary)
    // We'll leave release to occur on pointer up / pad release (simulate gate). For simplicity,
    // schedule a default note length if user doesn't release within 1.5s.
    const defaultHold = 1.5;
    setTimeout(() => {
      if (activeNodesRef.current[index]) noteOff(index);
    }, (defaultHold + a + d) * 1000);
  }

  function noteOff(index) {
    const nodes = activeNodesRef.current[index];
    if (!nodes) return;
    const { osc, envGain, releaseTime, noteName } = nodes;
    const now = audioCtxRef.current.currentTime;
    
    // Remove from active notes
    setActiveNotes(prev => prev.filter(note => note !== noteName));
    
    // schedule exponential ramp to near-zero over release
    envGain.gain.cancelScheduledValues(now);
    envGain.gain.setValueAtTime(envGain.gain.value, now);
    envGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.01, releaseTime));
    // stop oscillator after release has finished
    osc.stop(now + Math.max(0.01, releaseTime) + 0.05);
    // clean up
    setTimeout(() => {
      try {
        osc.disconnect();
        envGain.disconnect();
      } catch (e) {}
    }, (releaseTime + 0.2) * 1000);
    delete activeNodesRef.current[index];
  }

  // UI components
  function Pad({ index }) {
    const isActive = activePads.has(index);

    return (
      <button
        onMouseDown={() => {
          // resume audio context if suspended (gesture requirement on some browsers)
          if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
          setActivePads(prev => new Set(prev).add(index));
          playPad(index, 1);
        }}
        onMouseUp={() => {
          setActivePads(prev => {
            const newSet = new Set(prev);
            newSet.delete(index);
            return newSet;
          });
          noteOff(index);
        }}
        onMouseLeave={() => {
          if (activePads.has(index)) {
            setActivePads(prev => {
              const newSet = new Set(prev);
              newSet.delete(index);
              return newSet;
            });
            noteOff(index);
          }
        }}
        onTouchStart={(e) => {
          e.preventDefault();
          if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
          setActivePads(prev => new Set(prev).add(index));
          playPad(index, 1);
        }}
        onTouchEnd={() => {
          setActivePads(prev => {
            const newSet = new Set(prev);
            newSet.delete(index);
            return newSet;
          });
          noteOff(index);
        }}
        className="flex flex-col items-center justify-center select-none transition-all duration-200 font-mono text-white"
        style={{ 
          height: 100, 
          width: 100,
          borderRadius: '4px',
          background: isActive 
            ? 'linear-gradient(140deg, #5288FB 0%, #592B73 100%)'
            : '#3B4B6B',
          border: isActive ? '1px solid #5288FB' : '1px solid #4A5568',
          transform: isActive ? 'scale(0.95)' : 'scale(1)',
          boxShadow: isActive ? '0 4px 12px rgba(82, 136, 251, 0.3)' : '0 2px 4px rgba(0, 0, 0, 0.1)'
        }}
      >
        <div className="text-lg font-semibold mb-1 text-white">
          {index + 1}
        </div>
        <div className="text-xs text-white opacity-90">
          {PAD_KEYS[index]}
        </div>
      </button>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white font-sans">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700 p-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-white mb-2 font-mono">Sols Sound Machine</h1>
        </div>
      </div>

      {/* Waveform Visualizer */}
      <div className="border-b border-gray-700">
        <WaveformVisualizer 
          audioContext={audioCtxRef.current} 
          analyzerNode={analyzerRef.current} 
          activeNotes={activeNotes}
        />
      </div>

      {/* Split Screen Layout */}
      <div className="flex min-h-[calc(100vh-120px)]">
        {/* Left Side - Pad Groups */}
        <div className="w-1/2 border-r border-gray-700">
          {/* Pads 1-8 */}
          <div className="p-8 border-b border-gray-700">
            <h2 className="text-xl font-semibold text-white mb-6 text-center font-mono">Pads 1-8</h2>
            <div className="flex justify-center">
              <div className="grid grid-cols-4" style={{ gap: '8px' }}>
                {Array.from({ length: 8 }, (_, i) => (
                  <Pad key={i} index={i} />
                ))}
              </div>
            </div>
          </div>

          {/* Pads 9-16 */}
          <div className="p-8">
            <h2 className="text-xl font-semibold text-white mb-6 text-center font-mono">Pads 9-16</h2>
            <div className="flex justify-center">
              <div className="grid grid-cols-4" style={{ gap: '8px' }}>
                {Array.from({ length: 8 }, (_, i) => (
                  <Pad key={i + 8} index={i + 8} />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Side - Synthesis Control Panel */}
        <div className="w-1/2 p-8 bg-gray-800">
          <h2 className="text-2xl font-semibold text-white mb-8 text-center font-mono">Synthesis Control Panel</h2>
          
          {/* Oscillator (VCO) Waveform */}
          <div className="mb-8">
            <h3 className="text-lg font-medium text-white mb-4 font-mono">Oscillator (VCO) Waveform</h3>
            <select
              value={waveform}
              onChange={(e) => setWaveform(e.target.value)}
              className="w-full p-3 rounded-lg bg-gray-800 border border-gray-600 text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              style={{ color: 'white', backgroundColor: '#1f2937' }}
            >
              <option value="sine" style={{ color: 'white', backgroundColor: '#1f2937' }}>Square/Saw VCO (mapped to sawtooth)</option>
              <option value="sawtooth" style={{ color: 'white', backgroundColor: '#1f2937' }}>Sawtooth</option>
            </select>
          </div>

          {/* Transpose */}
          <div className="mb-8">
            <div className="flex justify-between items-center mb-3">
              <label className="text-white font-medium font-mono">Transpose (semitones)</label>
              <span className="text-purple-400 font-mono font-bold">{transpose} semitones</span>
            </div>
            <input
              type="range"
              min={-24}
              max={24}
              value={transpose}
              onChange={(e) => setTranspose(Number(e.target.value))}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
            />
          </div>

          {/* Envelope (ADSR) */}
          <div className="mb-8">
            <h3 className="text-lg font-medium text-white mb-6 font-mono">Envelope (ADSR)</h3>
            
            <div className="mb-6">
              <div className="flex justify-between items-center mb-3">
                <label className="text-white font-mono">Attack</label>
                <span className="text-purple-400 font-mono font-bold">{adsr.attack.toFixed(2)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.01}
                value={adsr.attack}
                onChange={(e) => setAdsr((s) => ({ ...s, attack: Number(e.target.value) }))}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>

            <div className="mb-6">
              <div className="flex justify-between items-center mb-3">
                <label className="text-white font-mono">Decay</label>
                <span className="text-purple-400 font-mono font-bold">{adsr.decay.toFixed(2)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.01}
                value={adsr.decay}
                onChange={(e) => setAdsr((s) => ({ ...s, decay: Number(e.target.value) }))}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>

            <div className="mb-6">
              <div className="flex justify-between items-center mb-3">
                <label className="text-white font-mono">Sustain</label>
                <span className="text-purple-400 font-mono font-bold">{adsr.sustain.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={adsr.sustain}
                onChange={(e) => setAdsr((s) => ({ ...s, sustain: Number(e.target.value) }))}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>

            <div className="mb-6">
              <div className="flex justify-between items-center mb-3">
                <label className="text-white font-mono">Release</label>
                <span className="text-purple-400 font-mono font-bold">{adsr.release.toFixed(2)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={0.01}
                value={adsr.release}
                onChange={(e) => setAdsr((s) => ({ ...s, release: Number(e.target.value) }))}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>
          </div>

          {/* VCA / Master Volume */}
          <div className="mb-8">
            <div className="flex justify-between items-center mb-3">
              <label className="text-white font-medium font-mono">VCA / Master Volume</label>
              <span className="text-purple-400 font-mono font-bold">{vca.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={vca}
              onChange={(e) => setVca(Number(e.target.value))}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
            />
          </div>

          {/* Note */}
          <div className="text-sm text-white bg-gray-800 p-4 rounded-lg font-mono border border-gray-700">
            <p className="mb-3 text-white">
              <strong className="text-white">Note:</strong> This demo uses WebAudio to play simple oscillator tones and schedules an ADSR envelope.
            </p>
            <p className="mb-3 text-white">
              Click the pads or use keyboard keys <span className="text-purple-400 font-bold">(Q W E R A S D F U I O P H J K L)</span> to trigger notes.
            </p>
            <p className="text-white">
              When a pad is triggered it logs the synthesis parameters to the console — this models how parameters would be passed to a deeper synthesis engine (e.g., hardware).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
