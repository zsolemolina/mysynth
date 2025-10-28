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
      ctx.strokeStyle = '#9c72ffff';
      ctx.lineWidth = 1;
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
      ctx.fillStyle = 'rgba(203, 48, 238, 0.2)';
      const barWidth = canvas.width / bufferLength;
      
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height * 0.8;
        ctx.fillRect(i * barWidth, canvas.height - barHeight, barWidth, barHeight);
      }

      // Draw active notes
      if (activeNotes.length > 0) {
        ctx.fillStyle = '#b167f8ff';
        ctx.font = 'bold 16px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        
        const noteText = activeNotes.join(', ');
        const textWidth = ctx.measureText(noteText).width;
        
        // Background for notes
        ctx.fillStyle = 'rgba(66, 19, 110, 0.2)';
        ctx.fillRect(10, 10, textWidth + 20, 30);
        
        // Note text
        ctx.fillStyle = '#ed76ffff';
        ctx.fillText(noteText, 20, 30);
      }

      // Draw title
      ctx.fillStyle = '#558defff';
      ctx.font = '10px JetBrains Mono, monospace';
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
      <div>
        <canvas
          ref={canvasRef}
          width={800}
          height={100}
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

// Keyboard mapping for drum pads
const DRUM_KEY_MAP = {
  'z': 0, 'x': 1, 'c': 2, 'v': 3,
  'b': 4, 'n': 5, 'm': 6, ',': 7
};

const DRUM_PAD_KEYS = ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ','];
const DRUM_NAMES = ['Kick', 'Snare', 'HiHat', 'Clap', 'Tom', 'Crash', 'Rim', 'Perc'];

export default function BasicSynth() {
  // Global synth state
  const [waveform, setWaveform] = useState("sine"); // "sine" or "sawtooth" (SquareSaw)
  const [transpose, setTranspose] = useState(0); // semitones
  const [adsr, setAdsr] = useState(DEFAULT_ADSR);
  const [vca, setVca] = useState(0.8);
  const [activePads, setActivePads] = useState(new Set());
  const [activeNotes, setActiveNotes] = useState([]);
  const [activeDrumPads, setActiveDrumPads] = useState(new Set());

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recordedStems, setRecordedStems] = useState({});
  const [mutedStems, setMutedStems] = useState(new Set());
  const [loopLength, setLoopLength] = useState(4); // bars
  const [currentBeat, setCurrentBeat] = useState(0);
  
  // Persistent storage state
  const [savedRecordings, setSavedRecordings] = useState([]);
  const [recordingName, setRecordingName] = useState('');
  const [showSavedRecordings, setShowSavedRecordings] = useState(false);

  // Audio context and active nodes
  const audioCtxRef = useRef(null);
  const masterGainRef = useRef(null);
  const analyzerRef = useRef(null);

  // Keep track of active notes (for note off / release)
  const activeNodesRef = useRef({});

  // Recording refs
  const recordingStartTimeRef = useRef(null);
  const recordingDataRef = useRef({});
  const playbackIntervalRef = useRef(null);
  const playbackStartTimeRef = useRef(null);
  const isPlayingRef = useRef(false);
  const isRecordingRef = useRef(false); // Immediate reference for recording state
  const recordingTimeoutRef = useRef(null);

  // LocalStorage utility functions
  const STORAGE_KEY = 'mysynth-drums-recordings';
  
  const saveRecordingToStorage = (recording, name) => {
    try {
      // Validate recording data before saving
      if (!recording || typeof recording !== 'object') {
        console.error('Invalid recording data:', recording);
        return false;
      }
      if (!recording.duration || recording.duration <= 0) {
        console.error('Invalid recording duration:', recording.duration);
        return false;
      }
      if (!recording.pads && !recording.drums) {
        console.error('Recording has no pad or drum data');
        return false;
      }

      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      
      // Count total events for validation
      const padEvents = Object.values(recording.pads || {}).reduce((sum, events) => sum + events.length, 0);
      const drumEvents = Object.values(recording.drums || {}).reduce((sum, events) => sum + events.length, 0);
      const totalEvents = padEvents + drumEvents;

      const newRecording = {
        id: Date.now().toString(),
        name: name || `Recording ${saved.length + 1}`,
        timestamp: new Date().toISOString(),
        data: {
          ...recording,
          // Ensure we have the metadata
          metadata: {
            ...recording.metadata,
            totalEvents,
            padEvents,
            drumEvents,
            version: '1.0'
          }
        }
      };

      saved.push(newRecording);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      setSavedRecordings(saved);
      
      console.log('Recording saved to localStorage:', {
        name: newRecording.name,
        duration: recording.duration.toFixed(2),
        padStems: Object.keys(recording.pads || {}).length,
        drumStems: Object.keys(recording.drums || {}).length,
        totalEvents,
        size: (JSON.stringify(newRecording).length / 1024).toFixed(2) + ' KB'
      });
      
      return true;
    } catch (error) {
      console.error('Failed to save recording:', error);
      return false;
    }
  };

  const loadRecordingsFromStorage = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      
      // Validate and clean up saved recordings
      const validRecordings = saved.filter(recording => {
        try {
          // Check if recording has required structure
          if (!recording.id || !recording.data || !recording.timestamp) {
            console.warn('Removing invalid recording (missing required fields):', recording);
            return false;
          }
          
          // Check if recording data has proper structure
          const data = recording.data;
          if (typeof data.duration !== 'number' || data.duration <= 0) {
            console.warn('Removing recording with invalid duration:', recording.name);
            return false;
          }
          
          // Ensure pads and drums are objects
          if (data.pads && typeof data.pads !== 'object') {
            console.warn('Removing recording with invalid pads data:', recording.name);
            return false;
          }
          if (data.drums && typeof data.drums !== 'object') {
            console.warn('Removing recording with invalid drums data:', recording.name);
            return false;
          }
          
          return true;
        } catch (validationError) {
          console.warn('Removing corrupted recording:', recording.name, validationError);
          return false;
        }
      });
      
      // If we filtered out any recordings, update localStorage
      if (validRecordings.length !== saved.length) {
        console.log(`Cleaned up ${saved.length - validRecordings.length} corrupted recordings`);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(validRecordings));
      }
      
      setSavedRecordings(validRecordings);
      console.log(`Loaded ${validRecordings.length} valid recordings from storage`);
      
      return validRecordings;
    } catch (error) {
      console.error('Failed to load recordings, clearing storage:', error);
      localStorage.removeItem(STORAGE_KEY);
      setSavedRecordings([]);
      return [];
    }
  };

  const deleteRecordingFromStorage = (id) => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      const filtered = saved.filter(recording => recording.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      setSavedRecordings(filtered);
      console.log('Recording deleted from localStorage');
      return true;
    } catch (error) {
      console.error('Failed to delete recording:', error);
      return false;
    }
  };

  const loadRecording = (recordingData) => {
    try {
      // Validate recording data before loading
      if (!recordingData || typeof recordingData !== 'object') {
        console.error('Invalid recording data to load:', recordingData);
        return false;
      }

      // Ensure required fields exist
      const validatedData = {
        duration: recordingData.duration || 0,
        pads: recordingData.pads || {},
        drums: recordingData.drums || {},
        metadata: recordingData.metadata || {}
      };

      // Count events for logging
      const padStems = Object.keys(validatedData.pads);
      const drumStems = Object.keys(validatedData.drums);
      const totalPadEvents = padStems.reduce((sum, key) => sum + (validatedData.pads[key]?.length || 0), 0);
      const totalDrumEvents = drumStems.reduce((sum, key) => sum + (validatedData.drums[key]?.length || 0), 0);

      setRecordedStems(validatedData);
      setMutedStems(new Set());
      
      console.log('Recording loaded successfully:', {
        duration: validatedData.duration.toFixed(2),
        padStems: padStems.length,
        drumStems: drumStems.length,
        totalPadEvents,
        totalDrumEvents,
        totalEvents: totalPadEvents + totalDrumEvents,
        padDetails: padStems.map(key => `${key}: ${validatedData.pads[key]?.length || 0} events`),
        drumDetails: drumStems.map(key => `${key}: ${validatedData.drums[key]?.length || 0} events`)
      });

      if (totalPadEvents === 0 && totalDrumEvents === 0) {
        console.warn('Loaded recording has no events - this may be an empty recording');
      }

      return true;
    } catch (error) {
      console.error('Failed to load recording:', error);
      return false;
    }
  };

  const exportRecordingAsJSON = (recording, name) => {
    try {
      const dataStr = JSON.stringify(recording, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${name || 'recording'}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      console.log('Recording exported as JSON');
    } catch (error) {
      console.error('Failed to export recording:', error);
    }
  };

  const importRecordingFromJSON = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importedData = JSON.parse(e.target.result);
        if (importedData.duration && (importedData.pads || importedData.drums)) {
          setRecordedStems(importedData);
          setMutedStems(new Set());
          console.log('Recording imported successfully');
        } else {
          console.error('Invalid recording format');
        }
      } catch (error) {
        console.error('Failed to import recording:', error);
      }
    };
    reader.readAsText(file);
    event.target.value = ''; // Reset file input
  };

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
    
    // Load saved recordings from localStorage
    loadRecordingsFromStorage();
    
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
      
      // Don't trigger music when user is typing in input fields
      const isTypingInInput = e.target && (
        e.target.tagName === 'INPUT' || 
        e.target.tagName === 'TEXTAREA' || 
        e.target.contentEditable === 'true'
      );
      
      // Check for Shift + R combination to start recording (allow even when typing)
      if (e.shiftKey && key === 'r' && !e.repeat) {
        e.preventDefault(); // Prevent any default browser behavior
        if (!audioCtxRef.current) return;
        if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
        startRecording();
        console.log('🎹 Recording started via keyboard shortcut (Shift + R)');
        return;
      }
      
      // Skip music triggers if user is typing in an input field
      if (isTypingInInput) return;
      
      if (KEY_MAP.hasOwnProperty(key) && !e.repeat) {
        const padIndex = KEY_MAP[key];
        if (!audioCtxRef.current) return;
        if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
        setActivePads(prev => new Set(prev).add(padIndex));
        playPad(padIndex, 1);
      }

      // Drum pad triggers
      if (DRUM_KEY_MAP.hasOwnProperty(key) && !e.repeat) {
        const drumIndex = DRUM_KEY_MAP[key];
        if (!audioCtxRef.current) return;
        if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
        setActiveDrumPads(prev => new Set(prev).add(drumIndex));
        playDrum(drumIndex);
        // Clear active state after a short delay
        setTimeout(() => {
          setActiveDrumPads(prev => {
            const newSet = new Set(prev);
            newSet.delete(drumIndex);
            return newSet;
          });
        }, 100);
      }
    };

    const handleKeyUp = (e) => {
      const key = e.key.toLowerCase();
      
      // Don't trigger music when user is typing in input fields
      const isTypingInInput = e.target && (
        e.target.tagName === 'INPUT' || 
        e.target.tagName === 'TEXTAREA' || 
        e.target.contentEditable === 'true'
      );
      
      // Skip music triggers if user is typing in an input field
      if (isTypingInInput) return;
      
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

  // Recording functions
  function startRecording() {
    if (!audioCtxRef.current) {
      console.error('Cannot start recording: AudioContext not initialized');
      return;
    }

    const bpm = 120;
    const beatsPerBar = 4;
    const totalBeats = loopLength * beatsPerBar;
    const loopDuration = (60 / bpm) * totalBeats; // in seconds

    // Clear any existing timeout
    if (recordingTimeoutRef.current) {
      clearTimeout(recordingTimeoutRef.current);
    }

    recordingStartTimeRef.current = audioCtxRef.current.currentTime;
    recordingDataRef.current = {
      pads: {},    // synth pads
      drums: {}    // drum pads
    };
    setIsRecording(true);
    isRecordingRef.current = true; // Set immediate reference
    setRecordedStems({});

    // Auto-stop recording after loop length
    recordingTimeoutRef.current = setTimeout(() => {
      stopRecording();
    }, loopDuration * 1000);

    console.log(`🔴 Recording started at ${recordingStartTimeRef.current.toFixed(3)}s - Loop length: ${loopLength} bars (${loopDuration.toFixed(2)}s)`);
    console.log('🔴 Recording data structure initialized:', recordingDataRef.current);
    console.log('🔴 isRecording state and ref set to:', true);
  }

  function stopRecording() {
    if (recordingTimeoutRef.current) {
      clearTimeout(recordingTimeoutRef.current);
      recordingTimeoutRef.current = null;
    }

    console.log('🛑 stopRecording called, current isRecording state:', isRecording, 'ref:', isRecordingRef.current);
    setIsRecording(false);
    isRecordingRef.current = false; // Set immediate reference
    
    if (!recordingStartTimeRef.current || !audioCtxRef.current) {
      console.error('🛑 Recording stop failed: missing recording context');
      return;
    }

    const recordingEndTime = audioCtxRef.current.currentTime;
    const recordingDuration = recordingEndTime - recordingStartTimeRef.current;

    // Ensure data structure exists
    if (!recordingDataRef.current) {
      recordingDataRef.current = { pads: {}, drums: {} };
    }
    if (!recordingDataRef.current.pads) {
      recordingDataRef.current.pads = {};
    }
    if (!recordingDataRef.current.drums) {
      recordingDataRef.current.drums = {};
    }

    // Count events for detailed logging
    const padStems = Object.keys(recordingDataRef.current.pads);
    const drumStems = Object.keys(recordingDataRef.current.drums);
    const totalPadEvents = padStems.reduce((sum, key) => sum + recordingDataRef.current.pads[key].length, 0);
    const totalDrumEvents = drumStems.reduce((sum, key) => sum + recordingDataRef.current.drums[key].length, 0);

    // Save recorded data to stems
    const newRecording = {
      duration: recordingDuration,
      pads: { ...recordingDataRef.current.pads }, // Deep copy to prevent reference issues
      drums: { ...recordingDataRef.current.drums },
      metadata: {
        recordedAt: new Date().toISOString(),
        totalEvents: totalPadEvents + totalDrumEvents,
        padStems: padStems.length,
        drumStems: drumStems.length
      }
    };
    
    setRecordedStems(newRecording);

    // Auto-save to localStorage
    const name = recordingName.trim() || `Recording ${new Date().toLocaleTimeString()}`;
    const saveSuccess = saveRecordingToStorage(newRecording, name);
    setRecordingName(''); // Clear the name input

    console.log('Recording stopped', {
      duration: recordingDuration.toFixed(2),
      padStems: padStems.length,
      drumStems: drumStems.length,
      totalPadEvents,
      totalDrumEvents,
      saveSuccess,
      padDetails: padStems.map(key => `${key}: ${recordingDataRef.current.pads[key].length} events`),
      drumDetails: drumStems.map(key => `${key}: ${recordingDataRef.current.drums[key].length} events`)
    });

    // Validate that we have some recorded data
    if (totalPadEvents === 0 && totalDrumEvents === 0) {
      console.warn('Recording completed but no events were captured!');
    }
  }

  function recordPadEvent(padIndex, velocity) {
    console.log(`📝 recordPadEvent called: padIndex=${padIndex}, velocity=${velocity}, isRecording=${isRecording}, isRecordingRef=${isRecordingRef.current}`);
    if (!isRecordingRef.current) {
      console.log('❌ Recording not active (ref check), skipping pad event');
      return;
    }
    if (!recordingStartTimeRef.current || !audioCtxRef.current) {
      console.warn('❌ Recording not properly initialized');
      return;
    }

    const relativeTime = audioCtxRef.current.currentTime - recordingStartTimeRef.current;
    const stemKey = `pad_${padIndex}`;

    // Ensure pads object exists
    if (!recordingDataRef.current.pads) {
      recordingDataRef.current.pads = {};
    }
    if (!recordingDataRef.current.pads[stemKey]) {
      recordingDataRef.current.pads[stemKey] = [];
    }

    const event = {
      time: relativeTime,
      velocity: Math.max(0, Math.min(1, velocity)), // Clamp velocity between 0-1
      padIndex
    };

    recordingDataRef.current.pads[stemKey].push(event);
    console.log(`Recorded pad event: ${stemKey} at ${relativeTime.toFixed(3)}s, velocity: ${velocity.toFixed(3)}`);
  }

  function recordDrumEvent(drumIndex) {
    console.log(`📝 recordDrumEvent called: drumIndex=${drumIndex}, isRecording=${isRecording}, isRecordingRef=${isRecordingRef.current}`);
    if (!isRecordingRef.current) {
      console.log('❌ Recording not active (ref check), skipping drum event');
      return;
    }
    if (!recordingStartTimeRef.current || !audioCtxRef.current) {
      console.warn('❌ Recording not properly initialized');
      return;
    }

    const relativeTime = audioCtxRef.current.currentTime - recordingStartTimeRef.current;
    const stemKey = `drum_${drumIndex}`;
    const drumName = DRUM_NAMES[drumIndex] || `Drum${drumIndex}`;

    // Ensure drums object exists
    if (!recordingDataRef.current.drums) {
      recordingDataRef.current.drums = {};
    }
    if (!recordingDataRef.current.drums[stemKey]) {
      recordingDataRef.current.drums[stemKey] = [];
    }

    const event = {
      time: relativeTime,
      drumIndex,
      drumName
    };

    recordingDataRef.current.drums[stemKey].push(event);
    console.log(`Recorded drum event: ${drumName} (${stemKey}) at ${relativeTime.toFixed(3)}s`);
  }

  function startPlayback() {
    if (!recordedStems || !recordedStems.duration) {
      console.warn('Cannot start playback: no recorded stems or duration');
      return;
    }

    if (!audioCtxRef.current) {
      console.error('Cannot start playback: AudioContext not initialized');
      return;
    }

    setIsPlaying(true);
    isPlayingRef.current = true;
    playbackStartTimeRef.current = audioCtxRef.current.currentTime;

    const loopDuration = recordedStems.duration;

    // Count events for validation
    const padStems = Object.keys(recordedStems.pads || {});
    const drumStems = Object.keys(recordedStems.drums || {});
    const totalPadEvents = padStems.reduce((sum, key) => sum + (recordedStems.pads[key]?.length || 0), 0);
    const totalDrumEvents = drumStems.reduce((sum, key) => sum + (recordedStems.drums[key]?.length || 0), 0);

    function scheduleLoop() {
      if (!isPlayingRef.current) return;

      const now = audioCtxRef.current.currentTime;
      const loopStartTime = now;
      let scheduledPadEvents = 0;
      let scheduledDrumEvents = 0;

      // Schedule pad events
      Object.entries(recordedStems.pads || {}).forEach(([stemKey, events]) => {
        if (mutedStems.has(stemKey)) return;
        if (!Array.isArray(events)) {
          console.warn(`Invalid pad events for ${stemKey}:`, events);
          return;
        }

        events.forEach(event => {
          if (!event || typeof event.time !== 'number' || typeof event.padIndex !== 'number') {
            console.warn(`Invalid pad event in ${stemKey}:`, event);
            return;
          }
          const scheduleTime = loopStartTime + event.time;
          schedulePlayPad(event.padIndex, event.velocity || 1, scheduleTime);
          scheduledPadEvents++;
        });
      });

      // Schedule drum events
      Object.entries(recordedStems.drums || {}).forEach(([stemKey, events]) => {
        if (mutedStems.has(stemKey)) return;
        if (!Array.isArray(events)) {
          console.warn(`Invalid drum events for ${stemKey}:`, events);
          return;
        }

        events.forEach(event => {
          if (!event || typeof event.time !== 'number' || typeof event.drumIndex !== 'number') {
            console.warn(`Invalid drum event in ${stemKey}:`, event);
            return;
          }
          const scheduleTime = loopStartTime + event.time;
          schedulePlayDrum(event.drumIndex, scheduleTime);
          scheduledDrumEvents++;
        });
      });

      console.log(`Loop scheduled: ${scheduledPadEvents} pad events, ${scheduledDrumEvents} drum events`);

      // Schedule next loop
      playbackIntervalRef.current = setTimeout(scheduleLoop, loopDuration * 1000);
    }

    scheduleLoop();
    console.log('Playback started:', {
      duration: loopDuration.toFixed(2),
      padStems: padStems.length,
      drumStems: drumStems.length,
      totalPadEvents,
      totalDrumEvents,
      mutedStems: Array.from(mutedStems)
    });
  }

  function stopPlayback() {
    setIsPlaying(false);
    isPlayingRef.current = false;
    if (playbackIntervalRef.current) {
      clearTimeout(playbackIntervalRef.current);
      playbackIntervalRef.current = null;
    }
    console.log('Playback stopped');
  }

  function clearRecording() {
    stopPlayback();
    setRecordedStems({});
    recordingDataRef.current = { pads: {}, drums: {} };
    setMutedStems(new Set());
    isRecordingRef.current = false; // Ensure recording ref is also cleared
    console.log('Recording cleared');
  }

  function toggleStemMute(stemKey) {
    setMutedStems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(stemKey)) {
        newSet.delete(stemKey);
      } else {
        newSet.add(stemKey);
      }
      return newSet;
    });
  }

  function schedulePlayPad(index, velocity, time) {
    const midi = padNotes[index] + transpose;
    const freq = midiToFreq(midi);

    const osc = audioCtxRef.current.createOscillator();
    osc.type = waveform === "sine" ? "sine" : "sawtooth";
    osc.frequency.setValueAtTime(freq, time);

    const envGain = audioCtxRef.current.createGain();
    envGain.gain.setValueAtTime(0.0001, time);

    osc.connect(envGain);
    envGain.connect(masterGainRef.current);

    osc.start(time);

    const a = Math.max(0, adsr.attack);
    const d = Math.max(0, adsr.decay);
    const s = Math.min(Math.max(0, adsr.sustain), 1);
    const r = Math.max(0, adsr.release);

    envGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, velocity), time + Math.max(0.001, a));
    envGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, velocity * s), time + Math.max(0.001, a + d));

    const noteLength = 0.3;
    envGain.gain.setValueAtTime(envGain.gain.value, time + noteLength);
    envGain.gain.exponentialRampToValueAtTime(0.0001, time + noteLength + Math.max(0.01, r));

    osc.stop(time + noteLength + r + 0.05);
  }

  function schedulePlayDrum(drumIndex, time) {
    switch(drumIndex) {
      case 0: playKickScheduled(time); break;
      case 1: playSnareScheduled(time); break;
      case 2: playHiHatScheduled(time); break;
      case 3: playClapScheduled(time); break;
      case 4: playTomScheduled(time); break;
      case 5: playCrashScheduled(time); break;
      case 6: playRimScheduled(time); break;
      case 7: playPercScheduled(time); break;
    }
  }

  function playPad(index, velocity = 1) {
    console.log(`🎹 playPad called: index=${index}, velocity=${velocity}, isRecording=${isRecording}`);
    recordPadEvent(index, velocity);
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

  // Drum synthesis functions
  function playDrum(drumIndex) {
    console.log(`🥁 playDrum called: drumIndex=${drumIndex}, drumName=${DRUM_NAMES[drumIndex]}, isRecording=${isRecording}`);
    recordDrumEvent(drumIndex);
    const now = audioCtxRef.current.currentTime;
    const drumName = DRUM_NAMES[drumIndex];

    switch(drumIndex) {
      case 0: // Kick
        playKick(now);
        break;
      case 1: // Snare
        playSnare(now);
        break;
      case 2: // HiHat
        playHiHat(now);
        break;
      case 3: // Clap
        playClap(now);
        break;
      case 4: // Tom
        playTom(now);
        break;
      case 5: // Crash
        playCrash(now);
        break;
      case 6: // Rim
        playRim(now);
        break;
      case 7: // Perc
        playPerc(now);
        break;
    }

    console.log("TRIGGER DRUM", { drumIndex, drumName });
  }

  // Scheduled drum functions for playback
  function playKickScheduled(time) {
    const osc = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.5);
    gain.gain.setValueAtTime(1, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);
    osc.connect(gain);
    gain.connect(masterGainRef.current);
    osc.start(time);
    osc.stop(time + 0.5);
  }

  function playSnareScheduled(time) {
    const noiseBuffer = audioCtxRef.current.createBuffer(1, audioCtxRef.current.sampleRate * 0.2, audioCtxRef.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtxRef.current.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseFilter = audioCtxRef.current.createBiquadFilter();
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = 1000;
    const noiseGain = audioCtxRef.current.createGain();
    noiseGain.gain.setValueAtTime(1, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGainRef.current);
    const osc = audioCtxRef.current.createOscillator();
    const oscGain = audioCtxRef.current.createGain();
    osc.frequency.value = 180;
    oscGain.gain.setValueAtTime(0.7, time);
    oscGain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
    osc.connect(oscGain);
    oscGain.connect(masterGainRef.current);
    noise.start(time);
    osc.start(time);
    noise.stop(time + 0.2);
    osc.stop(time + 0.1);
  }

  function playHiHatScheduled(time) {
    const noiseBuffer = audioCtxRef.current.createBuffer(1, audioCtxRef.current.sampleRate * 0.1, audioCtxRef.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtxRef.current.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = audioCtxRef.current.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    const gain = audioCtxRef.current.createGain();
    gain.gain.setValueAtTime(0.3, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.05);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGainRef.current);
    noise.start(time);
    noise.stop(time + 0.1);
  }

  function playClapScheduled(time) {
    const noiseBuffer = audioCtxRef.current.createBuffer(1, audioCtxRef.current.sampleRate * 0.15, audioCtxRef.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtxRef.current.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = audioCtxRef.current.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1500;
    const gain = audioCtxRef.current.createGain();
    gain.gain.setValueAtTime(0.8, time);
    gain.gain.setValueAtTime(0.8, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.15);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGainRef.current);
    noise.start(time);
    noise.stop(time + 0.15);
  }

  function playTomScheduled(time) {
    const osc = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.exponentialRampToValueAtTime(50, time + 0.3);
    gain.gain.setValueAtTime(0.8, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.3);
    osc.connect(gain);
    gain.connect(masterGainRef.current);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  function playCrashScheduled(time) {
    const noiseBuffer = audioCtxRef.current.createBuffer(1, audioCtxRef.current.sampleRate * 1.5, audioCtxRef.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtxRef.current.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = audioCtxRef.current.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4000;
    const gain = audioCtxRef.current.createGain();
    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 1.5);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGainRef.current);
    noise.start(time);
    noise.stop(time + 1.5);
  }

  function playRimScheduled(time) {
    const osc1 = audioCtxRef.current.createOscillator();
    const osc2 = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();
    osc1.frequency.value = 400;
    osc2.frequency.value = 1200;
    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.05);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(masterGainRef.current);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.05);
    osc2.stop(time + 0.05);
  }

  function playPercScheduled(time) {
    const osc = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();
    osc.frequency.setValueAtTime(800, time);
    osc.frequency.exponentialRampToValueAtTime(400, time + 0.1);
    gain.gain.setValueAtTime(0.6, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
    osc.connect(gain);
    gain.connect(masterGainRef.current);
    osc.start(time);
    osc.stop(time + 0.1);
  }

  function playKick(time) {
    const osc = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();

    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.5);

    gain.gain.setValueAtTime(1, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);

    osc.connect(gain);
    gain.connect(masterGainRef.current);

    osc.start(time);
    osc.stop(time + 0.5);
  }

  function playSnare(time) {
    const noiseBuffer = audioCtxRef.current.createBuffer(1, audioCtxRef.current.sampleRate * 0.2, audioCtxRef.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtxRef.current.createBufferSource();
    noise.buffer = noiseBuffer;

    const noiseFilter = audioCtxRef.current.createBiquadFilter();
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = 1000;

    const noiseGain = audioCtxRef.current.createGain();
    noiseGain.gain.setValueAtTime(1, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGainRef.current);

    const osc = audioCtxRef.current.createOscillator();
    const oscGain = audioCtxRef.current.createGain();
    osc.frequency.value = 180;
    oscGain.gain.setValueAtTime(0.7, time);
    oscGain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);

    osc.connect(oscGain);
    oscGain.connect(masterGainRef.current);

    noise.start(time);
    osc.start(time);
    noise.stop(time + 0.2);
    osc.stop(time + 0.1);
  }

  function playHiHat(time) {
    const noiseBuffer = audioCtxRef.current.createBuffer(1, audioCtxRef.current.sampleRate * 0.1, audioCtxRef.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtxRef.current.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = audioCtxRef.current.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;

    const gain = audioCtxRef.current.createGain();
    gain.gain.setValueAtTime(0.3, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.05);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGainRef.current);

    noise.start(time);
    noise.stop(time + 0.1);
  }

  function playClap(time) {
    const noiseBuffer = audioCtxRef.current.createBuffer(1, audioCtxRef.current.sampleRate * 0.15, audioCtxRef.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtxRef.current.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = audioCtxRef.current.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1500;

    const gain = audioCtxRef.current.createGain();
    gain.gain.setValueAtTime(0.8, time);
    gain.gain.setValueAtTime(0.8, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.15);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGainRef.current);

    noise.start(time);
    noise.stop(time + 0.15);
  }

  function playTom(time) {
    const osc = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();

    osc.frequency.setValueAtTime(220, time);
    osc.frequency.exponentialRampToValueAtTime(50, time + 0.3);

    gain.gain.setValueAtTime(0.8, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.3);

    osc.connect(gain);
    gain.connect(masterGainRef.current);

    osc.start(time);
    osc.stop(time + 0.3);
  }

  function playCrash(time) {
    const noiseBuffer = audioCtxRef.current.createBuffer(1, audioCtxRef.current.sampleRate * 1.5, audioCtxRef.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtxRef.current.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = audioCtxRef.current.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4000;

    const gain = audioCtxRef.current.createGain();
    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 1.5);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGainRef.current);

    noise.start(time);
    noise.stop(time + 1.5);
  }

  function playRim(time) {
    const osc1 = audioCtxRef.current.createOscillator();
    const osc2 = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();

    osc1.frequency.value = 400;
    osc2.frequency.value = 1200;

    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.05);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(masterGainRef.current);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.05);
    osc2.stop(time + 0.05);
  }

  function playPerc(time) {
    const osc = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();

    osc.frequency.setValueAtTime(800, time);
    osc.frequency.exponentialRampToValueAtTime(400, time + 0.1);

    gain.gain.setValueAtTime(0.6, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);

    osc.connect(gain);
    gain.connect(masterGainRef.current);

    osc.start(time);
    osc.stop(time + 0.1);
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

  function DrumPad({ index }) {
    const isActive = activeDrumPads.has(index);

    return (
      <button
        onMouseDown={() => {
          if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
          setActiveDrumPads(prev => new Set(prev).add(index));
          playDrum(index);
          setTimeout(() => {
            setActiveDrumPads(prev => {
              const newSet = new Set(prev);
              newSet.delete(index);
              return newSet;
            });
          }, 100);
        }}
        onTouchStart={(e) => {
          e.preventDefault();
          if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
          setActiveDrumPads(prev => new Set(prev).add(index));
          playDrum(index);
          setTimeout(() => {
            setActiveDrumPads(prev => {
              const newSet = new Set(prev);
              newSet.delete(index);
              return newSet;
            });
          }, 100);
        }}
        className="flex flex-col items-center justify-center select-none transition-all duration-200 font-mono text-white"
        style={{
          height: 100,
          width: 100,
          borderRadius: '4px',
          background: isActive
            ? 'linear-gradient(140deg, #FB8C52 0%, #F59E0B 100%)'
            : '#6B4B3B',
          border: isActive ? '1px solid #FB8C52' : '1px solid #78350F',
          transform: isActive ? 'scale(0.95)' : 'scale(1)',
          boxShadow: isActive ? '0 4px 12px rgba(251, 140, 82, 0.3)' : '0 2px 4px rgba(0, 0, 0, 0.1)'
        }}
      >
        <div className="text-sm font-semibold mb-1 text-white">
          {DRUM_NAMES[index]}
        </div>
        <div className="text-xs text-white opacity-90">
          {DRUM_PAD_KEYS[index]}
        </div>
      </button>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white font-sans">
      {/* Header */}
      <div className="">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-white mb-2 font-mono">Sols Sound Machine</h1>
        </div>
      </div>

      {/* Waveform Visualizer */}
      <div className="border-b">
        <WaveformVisualizer 
          audioContext={audioCtxRef.current} 
          analyzerNode={analyzerRef.current} 
          activeNotes={activeNotes}
        />
      </div>

      {/* Split Screen Layout */}
      <div className="flex min-h-[calc(100vh-120px)]">
        {/* Left Side - Pad Groups */}
        <div className="w-1/2 border-r">
          {/* Pads 1-8 */}
          <div className="p-8 border-b">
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
          <div className="p-8 border-b">
            <h2 className="text-xl font-semibold text-white mb-6 text-center font-mono">Pads 9-16</h2>
            <div className="flex justify-center">
              <div className="grid grid-cols-4" style={{ gap: '8px' }}>
                {Array.from({ length: 8 }, (_, i) => (
                  <Pad key={i + 8} index={i + 8} />
                ))}
              </div>
            </div>
          </div>

          {/* Drum Pads */}
          <div className="p-8">
            <h2 className="text-xl font-semibold text-white mb-6 text-center font-mono">Drum Pads</h2>
            <div className="flex justify-center">
              <div className="grid grid-cols-4" style={{ gap: '8px' }}>
                {Array.from({ length: 8 }, (_, i) => (
                  <DrumPad key={i} index={i} />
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
              className="w-full p-3 rounded-lg bg-gray-800 border text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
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

          {/* Loop Recorder */}
          <div className="mb-8 border-t pt-8">
            <h3 className="text-lg font-medium text-white mb-6 font-mono">Loop Recorder</h3>

            {/* Loop Length */}
            <div className="mb-4">
              <div className="flex justify-between items-center mb-3">
                <label className="text-white font-mono">Loop Length</label>
                <span className="text-green-400 font-mono font-bold">{loopLength} bars</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={loopLength}
                onChange={(e) => setLoopLength(Number(e.target.value))}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>

            {/* Recording Name Input */}
            <div className="mb-4">
              <label className="block text-sm font-semibold text-white mb-2 font-mono">Recording Name:</label>
              <input
                type="text"
                placeholder="Enter recording name (optional)"
                value={recordingName}
                onChange={(e) => setRecordingName(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-black font-mono text-sm focus:border-purple-500 focus:outline-none placeholder-gray-400"
              />
            </div>

            {/* Recording Controls */}
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => {
                  if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
                  startRecording();
                }}
                className="flex-1 px-4 py-3 rounded-lg font-mono font-semibold transition-all"
                style={{
                  backgroundColor: isRecording ? '#DC2626' : '#EF4444',
                  color: 'white'
                }}
              >
                {isRecording ? '● REC' : 'Record'}
              </button>
              <button
                onClick={clearRecording}
                className="px-4 py-3 rounded-lg font-mono font-semibold transition-all"
                style={{
                  backgroundColor: '#111827',
                  color: 'white'
                }}
              >
                Clear
              </button>
            </div>

            {/* Playback Controls */}
            {recordedStems.duration && (
              <div className="mb-4">
                <button
                  onClick={() => {
                    if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume();
                    if (isPlaying) {
                      stopPlayback();
                    } else {
                      startPlayback();
                    }
                  }}
                  className="w-full px-4 py-3 rounded-lg font-mono font-semibold transition-all"
                  style={{
                    backgroundColor: isPlaying ? '#DC2626' : '#10B981',
                    color: 'white'
                  }}
                >
                  {isPlaying ? '■ Stop' : '▶ Play Loop'}
                </button>
              </div>
            )}

            {/* Stems List */}
            {recordedStems.duration && (
              <div className="mt-4 p-4 bg-gray-900 rounded-lg border">
                <h4 className="text-sm font-semibold text-white mb-3 font-mono">Stems</h4>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {Object.entries(recordedStems.pads || {}).map(([stemKey, events]) => {
                    const padIndex = parseInt(stemKey.split('_')[1]);
                    const isMuted = mutedStems.has(stemKey);
                    return (
                      <div key={stemKey} className="flex items-center justify-between p-2 bg-gray-800 rounded">
                        <span className="text-xs font-mono text-white">
                          Pad {padIndex + 1} ({events.length} notes)
                        </span>
                        <button
                          onClick={() => toggleStemMute(stemKey)}
                          className="px-3 py-1 rounded text-xs font-mono font-semibold"
                          style={{
                            backgroundColor: isMuted ? '#6B7280' : '#8B5CF6',
                            color: 'white'
                          }}
                        >
                          {isMuted ? 'Muted' : 'Active'}
                        </button>
                      </div>
                    );
                  })}
                  {Object.entries(recordedStems.drums || {}).map(([stemKey, events]) => {
                    const drumIndex = parseInt(stemKey.split('_')[1]);
                    const isMuted = mutedStems.has(stemKey);
                    return (
                      <div key={stemKey} className="flex items-center justify-between p-2 bg-gray-800 rounded">
                        <span className="text-xs font-mono text-white">
                          {DRUM_NAMES[drumIndex]} ({events.length} hits)
                        </span>
                        <button
                          onClick={() => toggleStemMute(stemKey)}
                          className="px-3 py-1 rounded text-xs font-mono font-semibold"
                          style={{
                            backgroundColor: isMuted ? '#6B7280' : '#FB8C52',
                            color: 'white'
                          }}
                        >
                          {isMuted ? 'Muted' : 'Active'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Export/Import Controls */}
            {recordedStems.duration && (
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => exportRecordingAsJSON(recordedStems, recordingName || 'current-recording')}
                  className="flex-1 px-4 py-2 bg-pink-600 hover:bg-pink-700 text-white rounded-lg font-mono text-sm font-semibold transition-all"
                >
                  Export JSON
                </button>
                <input
                  type="file"
                  accept=".json"
                  onChange={importRecordingFromJSON}
                  className="hidden"
                  id="import-file"
                />
                <label
                  htmlFor="import-file"
                  className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-mono text-sm font-semibold transition-all cursor-pointer text-center"
                >
                  Import JSON
                </label>
              </div>
            )}

            {/* Saved Recordings */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-white font-mono">Saved Recordings ({savedRecordings.length})</h4>
                <button
                  onClick={() => setShowSavedRecordings(!showSavedRecordings)}
                  className="px-3 py-1 bg-gray-900 hover:bg-gray-800 text-white rounded font-mono text-xs transition-all"
                >
                  {showSavedRecordings ? 'Hide' : 'Show'}
                </button>
              </div>
              
              {showSavedRecordings && (
                <div className="p-4 bg-gray-900 rounded-lg border border-gray-700">
                  {savedRecordings.length === 0 ? (
                    <p className="text-gray-400 text-sm font-mono text-center py-4">No saved recordings yet</p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {savedRecordings.map((recording) => (
                        <div key={recording.id} className="flex items-center justify-between p-3 bg-gray-800 rounded border border-gray-600">
                          <div className="flex-1 min-w-0">
                            <h5 className="text-sm font-semibold text-white font-mono truncate">{recording.name}</h5>
                            <div className="flex items-center gap-4 mt-1">
                              <span className="text-xs text-gray-400 font-mono">
                                {new Date(recording.timestamp).toLocaleDateString()} {new Date(recording.timestamp).toLocaleTimeString()}
                              </span>
                              <span className="text-xs text-gray-400 font-mono">
                                {recording.data.duration?.toFixed(1)}s
                              </span>
                              <span className="text-xs text-gray-400 font-mono">
                                {Object.keys(recording.data.pads || {}).length + Object.keys(recording.data.drums || {}).length} stems
                              </span>
                            </div>
                          </div>
                          <div className="flex gap-2 ml-3">
                            <button
                              onClick={() => loadRecording(recording.data)}
                              className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded text-xs font-mono font-semibold transition-all"
                            >
                              Load
                            </button>
                            <button
                              onClick={() => exportRecordingAsJSON(recording.data, recording.name)}
                              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-mono font-semibold transition-all"
                            >
                              Export
                            </button>
                            <button
                              onClick={() => {
                                if (window.confirm(`Delete "${recording.name}"?`)) {
                                  deleteRecordingFromStorage(recording.id);
                                }
                              }}
                              className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-mono font-semibold transition-all"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {savedRecordings.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-gray-600 flex justify-between items-center">
                      <span className="text-xs text-gray-400 font-mono">
                        Storage: {((JSON.stringify(savedRecordings).length / 1024) / 1024).toFixed(2)} MB
                      </span>
                      <button
                        onClick={() => {
                          if (window.confirm('Clear all saved recordings? This cannot be undone.')) {
                            localStorage.removeItem(STORAGE_KEY);
                            setSavedRecordings([]);
                          }
                        }}
                        className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-mono font-semibold transition-all"
                      >
                        Clear All
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Note */}
          <div className="text-sm text-white bg-gray-800 p-4 rounded-lg font-mono border border-gray-700">
            <p className="mb-3 text-white">
              <strong className="text-white">Note:</strong> This demo uses WebAudio to play simple oscillator tones and schedules an ADSR envelope for synth pads.
            </p>
            <p className="mb-3 text-white">
              <strong className="text-white">Synth Pads:</strong> Click the pads or use keyboard keys <span className="text-purple-400 font-bold">(Q W E R A S D F U I O P H J K L)</span> to trigger notes.
            </p>
            <p className="mb-3 text-white">
              <strong className="text-white">Drum Pads:</strong> Click the drum pads or use keyboard keys <span className="text-orange-400 font-bold">(Z X C V B N M ,)</span> to trigger drum sounds.
            </p>
            <p className="mb-3 text-white">
              <strong className="text-white">Loop Recorder:</strong> Record loops with separate stems for each pad. Each stem can be muted/unmuted independently during playback. Recording automatically stops after the selected loop length (1-8 bars at 120 BPM). Recordings are automatically saved to browser storage and persist across sessions.
            </p>
            <p className="mb-3 text-white">
              <strong className="text-white">Persistent Storage:</strong> All recordings are automatically saved to your browser's localStorage. You can load, export, and delete saved recordings. Export recordings as JSON files to share or backup your work.
            </p>
            <p className="mb-3 text-white">
              <strong className="text-white">Keyboard Shortcuts:</strong> Press <span className="text-green-400 font-bold">Shift + R</span> to start recording a new loop quickly.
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
